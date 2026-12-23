import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsDateString, IsObject, ValidateNested, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EMPLOYEE_DIRECTORY_KEYS, EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import { writeWorkHistory } from "./work-history";

// HR-18: a manual line ("Cập nhật hồ sơ thủ công" in 1Office) for what happened outside the system.
export class ManualWorkDetails {
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(100) status!: string;
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(250) department!: string;
  @ApiProperty() @IsString() @Matches(/\S/) @MaxLength(250) position!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(250) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(250) level?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(250) mode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(250) reason?: string;
}

export class CreateWorkHistoryDto {
  @ApiPropertyOptional({ type: ManualWorkDetails }) @IsOptional() @IsObject() @ValidateNested()
  @Type(() => ManualWorkDetails) details?: ManualWorkDetails;
  @ApiProperty({ example: "2025-06-19" }) @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Ngày không hợp lệ." }) effectiveDate!: string;
  @ApiProperty({ example: "Điều động sang dự án X" }) @IsString() @MinLength(2) @MaxLength(200) title!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

const iso = (value: Date) => value.toISOString().slice(0, 10);

@Injectable()
export class WorkHistoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService
  ) {}

  async list(user: AuthenticatedUser, employeeId: string) {
    const employee = await this.employee(employeeId);
    const isSelf = user.account?.employeeId === employeeId;
    if (!isSelf && !(await this.inScope(user, EMPLOYEE_DIRECTORY_KEYS, employee))) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
    const rows = await this.prisma.employeeWorkHistory.findMany({ where: { employeeId }, orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }] });
    return {
      permissions: { canAdd: await this.inScope(user, EMPLOYEE_MANAGE_KEYS, employee) },
      entries: rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        effectiveDate: iso(row.effectiveDate),
        title: row.title,
        before: row.before,
        after: row.after,
        sourceType: row.sourceType,
        sourceId: row.sourceId,
        note: row.note,
        createdAt: row.createdAt
      }))
    };
  }

  async create(user: AuthenticatedUser, employeeId: string, dto: CreateWorkHistoryDto) {
    const employee = await this.employee(employeeId);
    if (!(await this.inScope(user, EMPLOYEE_MANAGE_KEYS, employee))) throw new ForbiddenException("Cần quyền quản lý hồ sơ trong phạm vi.");
    const row = await this.prisma.$transaction(async (tx) => {
      // Keep manually recorded facts separate from actual profile changes.
      const created = await writeWorkHistory(tx, {
        employeeId, kind: "manual", effectiveDate: dto.effectiveDate,
        after: dto.details ? { manualWork: dto.details } : undefined,
        title: dto.title.trim(), note: dto.note?.trim() || null,
        sourceType: "manual", createdById: user.account?.employeeId ?? null
      });
      await tx.auditLog.create({ data: { actorId: user.account?.employeeId ?? null, action: "work_history.create", entityType: "Employee", entityId: employeeId, afterValue: { id: created.id, effectiveDate: dto.effectiveDate, title: created.title } } });
      return created;
    });
    return { id: row.id };
  }

  private async employee(id: string) {
    const employee = await this.prisma.employee.findUnique({ where: { id }, select: { id: true, departmentId: true } });
    if (!employee) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
    return employee;
  }

  private async inScope(user: AuthenticatedUser, keys: readonly string[], employee: { id: string; departmentId: string }) {
    const account = user.account;
    if (!account) return false;
    if (account.adminRole !== "system_admin" && (await this.dataScope.grantsFor(account.id, keys)).length === 0) return false;
    const scope = await this.dataScope.resolve(user, keys);
    if (scope.level === "company") return true;
    return scope.employeeIds.includes(employee.id) || scope.departmentIds.includes(employee.departmentId);
  }
}
