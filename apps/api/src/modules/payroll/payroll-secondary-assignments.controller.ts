import { Type } from "class-transformer";
import type { Prisma } from "@prisma/client";
import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Header, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, IsArray, ValidateNested, IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { SkipAudit } from "../../common/audit/skip-audit.decorator";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { RequireTwoFactorStepUp } from "../auth/two-factor.decorators";

const iso = /^\d{4}-\d{2}-\d{2}$/;
const record = { profileDetails: true, id: true, startsOn: true, endsOn: true,
  employee: { select: { id: true, code: true, fullName: true } }, department: { select: { id: true, name: true } } } as const;

class AssignmentDto {
  @IsOptional() @IsString() @Matches(/\S/) @MaxLength(100) positionId?: string;
  @IsOptional() @IsString() @Matches(/\S/) @MaxLength(100) jobTitleId?: string;
  @IsOptional() @IsIn(["main", "company", "branch", "department"]) managementScope?: string;
  @IsString() @Matches(/\S/) @MaxLength(100) employeeId!: string;
  @IsString() @Matches(/\S/) @MaxLength(100) departmentId!: string;
  @IsString() @Matches(iso) startsOn!: string;
  @IsOptional() @IsString() @Matches(iso) endsOn?: string;
}

class AssignmentBatch {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(25)
  @ValidateNested({ each: true }) @Type(() => AssignmentDto)
  rows!: AssignmentDto[];
}

function day(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new BadRequestException("Ngày hiệu lực không hợp lệ.");
  return date;
}

@ApiTags("payroll")
@ApiBearerAuth()
@Controller("payroll-settings/secondary-assignments")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions("permission.payroll.manage")
@RequireTwoFactorStepUp("payroll")
export class PayrollSecondaryAssignmentsController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get()
  @Header("Cache-Control", "private, no-store")
  @SkipAudit()
  async list(@CurrentUser() user: AuthenticatedUser) {
    this.admin(user);
    const [items, people, departments] = await Promise.all([
      this.prisma.payrollSecondaryAssignment.findMany({ select: record, orderBy: [{ startsOn: "desc" }, { id: "asc" }] }),
      this.prisma.employee.findMany({ where: { status: { not: "resigned" } }, select: record.employee.select, orderBy: { fullName: "asc" } }),
      this.prisma.department.findMany({ where: { status: "active" }, select: record.department.select, orderBy: { name: "asc" } })
    ]);
    return { items, people, departments };
  }

  @Post()
  @SkipAudit()
  async create(@CurrentUser() user: AuthenticatedUser, @Body() input: AssignmentDto) {
    const account = this.admin(user);
    return this.prisma.$transaction(tx => this.saveAssignment(tx, account, input));
  }

  @Post("batch")
  @SkipAudit()
  async batch(@CurrentUser() user: AuthenticatedUser, @Body() input: AssignmentBatch) {
    const account = this.admin(user);
    if (input.rows.some(row => row.employeeId !== input.rows[0].employeeId || !row.positionId || !row.jobTitleId)) {
      throw new BadRequestException("Kiểm tra nhân sự, vị trí và chức vụ kiêm nhiệm.");
    }
    // Acquire department locks in the same order for concurrent submissions.
    return this.prisma.$transaction(async tx => {
      const result = [];
      for (const row of [...input.rows].sort((a,b) => a.departmentId.localeCompare(b.departmentId))) {
        result.push(await this.saveAssignment(tx, account, row));
      }
      return result;
    });
  }

  private async saveAssignment(tx: Prisma.TransactionClient, account: NonNullable<AuthenticatedUser["account"]>, input: AssignmentDto) {
    const { employeeId, departmentId } = input;
    const startsOn = day(input.startsOn);
    const endsOn = input.endsOn ? day(input.endsOn) : null;
    if (endsOn && endsOn < startsOn) throw new BadRequestException("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
    const lock = `payroll.secondary.${employeeId}.${departmentId}`;
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${lock}))::text`;
    const employee = await tx.employee.findFirst({ where: { id: employeeId, status: { not: "resigned" } }, select: { departmentId: true } });
    const department = await tx.department.findFirst({ where: { id: departmentId, status: "active" }, select: { id: true } });
    if (!employee || !department || employee.departmentId === departmentId) throw new BadRequestException("Chọn nhân viên và một phòng ban khác phòng ban chính.");
    const previous = await tx.payrollSecondaryAssignment.findFirst({ where: { employeeId, departmentId,
      ...(endsOn && { startsOn: { lte: endsOn } }), OR: [{ endsOn: null }, { endsOn: { gte: startsOn } }] }, select: { id: true } });
    if (previous) throw new ConflictException("Nhân viên đã có phân công kiêm nhiệm trùng trong thời gian này.");
    let profileDetails;
    if (input.positionId || input.jobTitleId || input.managementScope) {
      if (!input.positionId || !input.jobTitleId) throw new BadRequestException("Chọn vị trí và chức vụ kiêm nhiệm.");
      const position = await tx.jobPosition.findFirst({ where: { id: input.positionId, status: "active" }, select: { id: true, name: true } });
      const title = await tx.jobTitle.findFirst({ where: { id: input.jobTitleId, status: "active" }, select: { id: true, name: true } });
      if (!position || !title) throw new BadRequestException("Vị trí hoặc chức vụ không còn hoạt động.");
      // The assignment describes the role. Account grants still require the access management flow.
      profileDetails = { position, title, managementScope: input.managementScope ?? "main" };
    }
    const item = await tx.payrollSecondaryAssignment.create({ data: { employeeId, departmentId, startsOn, endsOn, ...(profileDetails && {profileDetails}) }, select: record });
    await tx.auditLog.create({ data: { ...this.audit.contextFields(), actorAccountId: account.id, actorId: account.employeeId,
      entityType: "PayrollSecondaryAssignment", entityId: item.id, action: "payroll_secondary_assignment.create", afterValue: { employeeId, departmentId } } });
    return item;
  }

  @Delete(":id")
  @SkipAudit()
  async remove(@CurrentUser() user: AuthenticatedUser, @Param("id", ParseUUIDPipe) id: string) {
    const account = this.admin(user);
    return this.prisma.$transaction(async (tx) => {
      if (!(await tx.payrollSecondaryAssignment.deleteMany({ where: { id } })).count) throw new NotFoundException("Không tìm thấy phân công.");
      await tx.auditLog.create({ data: { ...this.audit.contextFields(), actorAccountId: account.id, actorId: account.employeeId,
        entityType: "PayrollSecondaryAssignment", entityId: id, action: "payroll_secondary_assignment.delete" } });
      return { id };
    });
  }

  private admin(user: AuthenticatedUser) {
    if (user.account?.adminRole !== "system_admin") throw new ForbiddenException();
    return user.account;
  }
}
