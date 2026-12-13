import { BadRequestException, Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min, ValidateNested } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { ATTENDANCE_SETUP_PERMISSION } from "../shifts/shifts.controller";
import { reasonWindows } from "./overtime-reasons";

class BreakDto {
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) fromTime!: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) toTime!: string;
}

class OvertimeReasonDto {
  @IsString() @MaxLength(300) name!: string;
  @IsBoolean() active!: boolean;
  @IsOptional() @IsInt() @Min(1) maximum?: number;
  @IsIn(["week", "month"]) period!: string;
  @IsBoolean() requiredPunches!: boolean;
  @IsArray() @ArrayUnique() @IsString({ each: true }) departmentIds!: string[];
  @IsArray() @ArrayUnique() @IsString({ each: true }) positionIds!: string[];
  @IsArray() @ArrayUnique() @IsString({ each: true }) accountIds!: string[];
  @IsString() @MaxLength(5000) description!: string;
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => BreakDto) breaks!: BreakDto[];
}

@Controller("attendance-requests/overtime-reasons")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
export class OvertimeReasonsController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get("targets")
  async targets() {
    const [departments, positions, accounts] = await Promise.all([
      this.prisma.department.findMany({ where: { status: "active" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      this.prisma.jobPosition.findMany({ where: { status: "active" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      this.prisma.userAccount.findMany({ where: { accountStatus: "active" }, select: { id: true, displayName: true }, orderBy: { displayName: "asc" } })
    ]);
    return { departments, positions, accounts: accounts.map(({ id, displayName }) => ({ id, name: displayName })) };
  }

  @Post()
  async create(@CurrentUser() user: AuthenticatedUser, @Body() dto: OvertimeReasonDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException("Hãy nhập lý do làm thêm.");
    const breaks = dto.breaks.map(({ fromTime, toTime }) => ({ fromTime, toTime }));
    reasonWindows({ start: 0, end: 1440 }, breaks);
    return this.prisma.$transaction(async tx => {
      const { departmentIds, positionIds, accountIds, requiredPunches, period, active, maximum } = dto;
      const [departments, positions, accounts] = await Promise.all([
        tx.department.count({ where: { id: { in: departmentIds }, status: "active" } }),
        tx.jobPosition.count({ where: { id: { in: positionIds }, status: "active" } }),
        tx.userAccount.count({ where: { id: { in: accountIds }, accountStatus: "active" } })
      ]);
      if (departments !== departmentIds.length || positions !== positionIds.length || accounts !== accountIds.length) {
        throw new BadRequestException("Đối tượng áp dụng không còn hoạt động.");
      }
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"overtime-reason:" + name.toLocaleLowerCase("vi")}, 0))`;
      if (await tx.overtimeReason.findFirst({ where: { name: { equals: name, mode: "insensitive" } } })) {
        throw new BadRequestException("Lý do làm thêm đã tồn tại.");
      }
      const data = { name, departmentIds, positionIds, accountIds, requiredPunches, period, active, maximum: maximum ?? null, description: dto.description.trim(), breaks };
      const saved = await tx.overtimeReason.create({ data });
      await tx.auditLog.create({ data: { ...this.audit.contextFields(), actorId: user.account?.employeeId ?? undefined,
        action: "attendance.overtime_reason.create", entityType: "OvertimeReason", entityId: saved.id, afterValue: data } });
      return { id: saved.id, name, active, requiredPunches };
    });
  }
}
