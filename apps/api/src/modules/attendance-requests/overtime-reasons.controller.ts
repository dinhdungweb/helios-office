import { BadRequestException, Body, ConflictException, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayUnique, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateNested } from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CurrentUser } from "../auth/current-user.decorator";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequirePermissions } from "../auth/permissions.decorator";
import { cleanTemplateNote } from "../attendance/attendance-template-note";
import { employmentReasonHistoryWhere, REASON_HISTORY_ACTIONS, type ReasonHistoryQuery } from "../employees/employment-reason-history";
import { ATTENDANCE_SETUP_PERMISSION } from "../shifts/shifts.controller";
import { reasonWindows, type ReasonBreak } from "./overtime-reasons";

class BreakDto {
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) fromTime!: string;
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/) toTime!: string;
}

class OvertimeReasonDto {
  @IsString() @MaxLength(300) name!: string;
  @IsBoolean() active!: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(999999) maximum?: number | null;
  @IsIn(["week", "month"]) period!: string;
  @IsBoolean() requiredPunches!: boolean;
  @IsArray() @ArrayUnique() @IsString({ each: true }) departmentIds!: string[];
  @IsArray() @ArrayUnique() @IsString({ each: true }) positionIds!: string[];
  @IsArray() @ArrayUnique() @IsString({ each: true }) accountIds!: string[];
  @IsString() @MaxLength(20000) description!: string;
  @IsArray() @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => BreakDto) breaks!: BreakDto[];
}

class OvertimeReasonUpdate extends OvertimeReasonDto { @IsInt() @Min(1) version!: number; }
class OvertimeReasonDelete { @IsInt() @Min(1) version!: number; }
class OvertimeReasonHistory {
  @IsOptional() @IsString() from?: string;
  @IsOptional() @IsString() to?: string;
  @IsOptional() @IsIn(REASON_HISTORY_ACTIONS) action?: ReasonHistoryQuery["action"];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10000) page?: number;
}

const labels = { name: "Lý do làm thêm", active: "Trạng thái", maximum: "Tối đa", period: "Đơn vị", requiredPunches: "Yêu cầu chốt",
  departmentIds: "Phòng ban áp dụng", positionIds: "Vị trí áp dụng", accountIds: "Người áp dụng", description: "Mô tả", breaks: "Thời gian nghỉ" };
const prefix = "attendance.overtime_reason.";
// JSONB does not keep key order, so saved breaks are compared and returned field by field.
const breaksOf = (value: unknown) => (value as ReasonBreak[]).map(({ fromTime, toTime }) => ({ fromTime, toTime }));

@Controller("attendance-requests/overtime-reasons")
@UseGuards(JwtAuthGuard, PermissionGuard)
@RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
export class OvertimeReasonsController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Get()
  async catalog() {
    const [items, catalogs, people] = await Promise.all([
      this.prisma.overtimeReason.findMany({ where: { archived: false }, orderBy: [{ createdAt: "desc" }, { id: "asc" }] }),
      this.targets(),
      this.prisma.userAccount.findMany({ select: { id: true, displayName: true } })
    ]);
    const names = new Map(people.map(({ id, displayName }) => [id, displayName]));
    return {
      items: items.map(row => ({ ...row, breaks: breaksOf(row.breaks), description: cleanTemplateNote(row.description),
        creatorName: names.get(row.createdById ?? "") ?? null, updaterName: names.get(row.updatedById ?? "") ?? null })),
      canManage: true, catalogs
    };
  }

  @Get("targets")
  async targets() {
    const [departments, positions, accounts] = await Promise.all([
      this.prisma.department.findMany({ where: { status: "active" }, select: { id: true, name: true, parentId: true }, orderBy: { name: "asc" } }),
      this.prisma.jobPosition.findMany({ where: { status: "active" }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      this.prisma.userAccount.findMany({ where: { accountStatus: "active" }, select: { id: true, displayName: true }, orderBy: { displayName: "asc" } })
    ]);
    return { departments, positions, accounts: accounts.map(({ id, displayName }) => ({ id, name: displayName })) };
  }

  @Get(":id/history")
  async history(@Param("id") id: string, @Query() query: OvertimeReasonHistory) {
    const { createdAt } = employmentReasonHistoryWhere(id, query);
    const page = query.page ?? 1;
    const rows = await this.prisma.auditLog.findMany({
      where: { entityId: id, entityType: "OvertimeReason", createdAt,
        action: { in: (query.action ? [query.action] : REASON_HISTORY_ACTIONS).map(action => prefix + action) } },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * 50, take: 51,
      select: { id: true, action: true, createdAt: true, afterValue: true, actorAccount: { select: { displayName: true } }, employee: { select: { fullName: true } } }
    });
    return {
      entries: rows.slice(0, 50).map(row => ({ id: row.id, action: row.action.slice(prefix.length), createdAt: row.createdAt,
        actor: row.actorAccount?.displayName ?? row.employee?.fullName ?? null,
        changedFields: (row.afterValue as { changedFields?: string[] } | null)?.changedFields ?? [] })),
      nextPage: rows.length > 50 ? page + 1 : null
    };
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: OvertimeReasonDto) { return this.save(user, dto); }

  @Patch(":id")
  update(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: OvertimeReasonUpdate) { return this.save(user, dto, id, dto.version); }

  @Delete(":id")
  remove(@CurrentUser() user: AuthenticatedUser, @Param("id") id: string, @Body() dto: OvertimeReasonDelete) { return this.save(user, null, id, dto.version); }

  private save(user: AuthenticatedUser, dto: OvertimeReasonDto | null, id?: string, version?: number) {
    return this.prisma.$transaction(async tx => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('attendance.overtime_reasons', 0))`;
      const old = id ? await tx.overtimeReason.findFirst({ where: { id, archived: false } }) : null;
      if (id && !old) throw new NotFoundException("Không tìm thấy lý do làm thêm.");
      if (old && old.version !== version) throw new ConflictException("Lý do đã thay đổi. Vui lòng tải lại.");
      const data = dto && {
        name: dto.name.trim(), active: dto.active, maximum: dto.maximum ?? null, period: dto.period, requiredPunches: dto.requiredPunches,
        departmentIds: dto.departmentIds, positionIds: dto.positionIds, accountIds: dto.accountIds,
        description: cleanTemplateNote(dto.description), breaks: breaksOf(dto.breaks)
      };
      if (data) {
        if (!data.name) throw new BadRequestException("Hãy nhập lý do làm thêm.");
        reasonWindows({ start: 0, end: 1440 }, data.breaks);
        if (await tx.overtimeReason.findFirst({ where: { name: { equals: data.name, mode: "insensitive" }, ...(id ? { id: { not: id } } : {}) } })) {
          throw new BadRequestException("Lý do làm thêm đã tồn tại.");
        }
        // Someone who has left may stay on a saved reason; only newly picked targets must be active.
        const added = (key: "departmentIds" | "positionIds" | "accountIds") => data[key].filter(item => !old?.[key].includes(item));
        const [departmentIds, positionIds, accountIds] = [added("departmentIds"), added("positionIds"), added("accountIds")];
        const [departments, positions, accounts] = await Promise.all([
          tx.department.count({ where: { id: { in: departmentIds }, status: "active" } }),
          tx.jobPosition.count({ where: { id: { in: positionIds }, status: "active" } }),
          tx.userAccount.count({ where: { id: { in: accountIds }, accountStatus: "active" } })
        ]);
        if (departments !== departmentIds.length || positions !== positionIds.length || accounts !== accountIds.length) {
          throw new BadRequestException("Đối tượng áp dụng không còn hoạt động.");
        }
      }
      const account = user.account?.id ?? null;
      const saved = old
        // The name is unique, so a deleted reason gives its name back.
        ? await tx.overtimeReason.update({ where: { id: old.id, version }, data: {
            ...(data ?? { active: false, archived: true, name: `${old.name} (đã xóa ${old.id})` }), updatedById: account, version: { increment: 1 } } })
        : await tx.overtimeReason.create({ data: { ...data!, createdById: account } });
      const before = old && { ...old, breaks: breaksOf(old.breaks) };
      const after = { ...saved, breaks: breaksOf(saved.breaks) };
      const changedFields = data ? (Object.keys(labels) as (keyof typeof labels)[])
        .filter(key => JSON.stringify(before?.[key]) !== JSON.stringify(after[key])).map(key => labels[key]) : [];
      await tx.auditLog.create({ data: { ...this.audit.contextFields(), actorId: user.account?.employeeId ?? undefined, actorAccountId: account ?? undefined,
        action: prefix + (!data ? "delete" : old ? "update" : "create"), entityType: "OvertimeReason", entityId: saved.id,
        ...(before ? { beforeValue: JSON.parse(JSON.stringify(before)) } : {}),
        afterValue: JSON.parse(JSON.stringify({ ...after, changedFields })) } });
      return { id: saved.id, version: saved.version, name: saved.name, active: saved.active, requiredPunches: saved.requiredPunches };
    });
  }
}
