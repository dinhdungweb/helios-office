import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  NotFoundException,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
import { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import {
  IsBoolean,
  ValidateNested,
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { CurrentUser } from "../auth/current-user.decorator";
import type { AuthenticatedUser } from "../auth/auth.types";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { PermissionGuard } from "../auth/permission.guard";
import { RequireAnyPermission, RequirePermissions } from "../auth/permissions.decorator";
import { readOvertimePolicy } from "../attendance-requests/overtime-compensation.service";
import { compensationPeriod, loadCompensation } from "../attendance/attendance-template-compensation";
import { localDate } from "../attendance/engine/zoned-time";
import { parseCalendarDate } from "../shifts/assignment-date";
import { BALANCE_VIEW_PERMISSIONS, LEAVE_MANAGE_PERMISSION, LeaveBalancesService } from "./leave-balances.service";

class CompensationQuery {
  @Type(() => Number) @IsInt() @Min(2000) @Max(2100) year!: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) month?: number;
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  @IsOptional() @IsString() @MaxLength(100) employeeId?: string;
}
class ImportLine {
  @IsString() @MaxLength(100) code!: string;
  @Matches(/^20\d\d-\d\d-\d\d$/) date!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(-9999) @Max(9999) hours!: number;
}
class ImportRows {
  @IsUUID() operationId!: string;
  @IsBoolean() opening!: boolean;
  @IsInt() @Min(2000) @Max(2099) year!: number;
  @IsString() @MaxLength(255) file!: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ImportLine)
  rows!: ImportLine[];
}
class ChangeCompensation {
  @IsIn(["add", "use", "close", "reopen"]) action!: "add" | "use" | "close" | "reopen";
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @ArrayUnique() @IsString({ each: true }) employeeIds!: string[];
  @Matches(/^20\d\d-\d\d-\d\d$/) date!: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(9999) hours?: number;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
  @IsUUID() operationId!: string;
}
const zone = "Asia/Ho_Chi_Minh";
type Movement = { date: string; field: string; minutes: number };
export function reportSpan(year: number, month?: number) {
  const from = String(year) + "-" + String(month ?? 1).padStart(2, "0") + "-01";
  const to = new Date(Date.UTC(year, month ?? 12, 0)).toISOString().slice(0, 10);
  return { from, to };
}
export function compensationTotals(rows: Movement[], year: number, month: number | undefined, today: string) {
  const { from, to } = reportSpan(year, month);
  const period = compensationPeriod(rows, from, to, today);
  const expired = rows.reduce(
    (n, row) => (row.field === "expired" && row.date >= from && row.date <= to ? n + row.minutes : n),
    0,
  );
  const actual = period.COMPENSATORY_REST ?? 0;
  // The current compensation policy has no advance entitlement.
  return {
    total: actual,
    actual,
    opening: period.COMPENSATORY_BEGIN ?? 0,
    used: -(period.COMPENSATORY_USE ?? 0) || 0,
    added: period.COMPENSATORY_ADD ?? 0,
    expired: from.slice(0, 7) > today.slice(0, 7) ? 0 : expired / 60,
    advance: 0,
  };
}
type Totals = ReturnType<typeof compensationTotals>;
const employeeFields = {
  id: true,
  code: true,
  fullName: true,
  department: { select: { name: true } },
  position: { select: { name: true } },
  jobTitle: { select: { name: true } },
  status: true,
} as const;

@Injectable()
export class CompensationReports {
  constructor(
    private readonly db: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly ledger: LeaveBalancesService,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthenticatedUser, query: CompensationQuery) {
    const { year, month, employeeId } = query;
    const today = localDate(Date.now(), zone);
    const { from, to } = reportSpan(year, month);
    const scope = await this.scopes.resolve(user, BALANCE_VIEW_PERMISSIONS);
    const admin = user.account?.adminRole === "system_admin";
    const edit =
      admin || user.account?.effectivePermissionKeys?.includes(LEAVE_MANAGE_PERMISSION)
        ? await this.scopes.resolve(user, [LEAVE_MANAGE_PERMISSION])
        : null;
    const config = await readOvertimePolicy(this.db);
    const base = { year, month, today, configured: Boolean(config), admin, canClose: edit?.level === "company" };
    if (!config) return { ...base, items: [], months: [], history: [] };
    const q = query.q?.trim();
    const staff = await this.db.employee.findMany({
      where: {
        AND: [
          this.scopes.employeeWhere(scope),
          employeeId ? { id: employeeId } : { startDate: { lte: new Date(to + "T23:59:59Z") } },
          q
            ? {
                OR: [
                  { code: { contains: q, mode: "insensitive" } },
                  { fullName: { contains: q, mode: "insensitive" } },
                ],
              }
            : {},
        ],
      },
      select: { ...employeeFields, departmentId: true },
      orderBy: [{ fullName: "asc" }, { code: "asc" }],
    });
    if (employeeId && !staff.length) throw new NotFoundException("Không tìm thấy nhân sự trong phạm vi được xem.");
    const ids = staff.map((p) => p.id);
    const [movements, closed] = await Promise.all([
      loadCompensation(this.db, ids, config, year + "-01-01", year + "-12-31", zone),
      this.db.compensationMonthClose.findMany({
        where: {
          employeeId: { in: ids },
          leaveTypeId: config.leaveTypeId,
          month: month && !employeeId ? from.slice(0, 7) : { startsWith: year + "-" },
        },
      }),
    ]);
    const snapshots = new Map(closed.map((row) => [row.employeeId + ":" + row.month, row.totals as Totals]));
    function numbers(id: string, m?: number) {
      const snapshot = m && snapshots.get(id + ":" + year + "-" + String(m).padStart(2, "0"));
      return {
        month: m,
        closed: !!snapshot,
        ...(snapshot || compensationTotals(movements.get(id) ?? [], year, m, today)),
      };
    }
    const items = staff.map((p) => ({
      employee: p,
      ...numbers(p.id, month),
      editable:
        !!edit &&
        (edit.level === "company" || edit.employeeIds.includes(p.id) || edit.departmentIds.includes(p.departmentId)),
    }));
    const endMonth =
      year === Number(today.slice(0, 4)) ? Number(today.slice(5, 7)) : year < Number(today.slice(0, 4)) ? 12 : 0;
    const months = employeeId ? Array.from({ length: endMonth }, (_, i) => numbers(employeeId, endMonth - i)) : [];
    const history = employeeId
      ? [...(movements.get(employeeId) ?? [])].sort((a, b) => b.date.localeCompare(a.date))
      : [];
    return { ...base, items, months, history };
  }

  async importRows(user: AuthenticatedUser, input: ImportRows) {
    const scope = await this.scopes.resolve(user, [LEAVE_MANAGE_PERMISSION]);
    if (scope.level !== "company") throw new ForbiddenException("Cần quyền quản lý toàn công ty để nhập nghỉ bù.");
    const today = localDate(Date.now(), zone);
    const rows = input.rows.map((row) => ({ ...row, at: parseCalendarDate(row.date), code: row.code.trim() }));
    const keys = rows.map((r) => r.code + ":" + r.date);
    if (
      new Set(keys).size !== rows.length ||
      rows.some((row) => row.date > today || !row.code || !row.date.startsWith(input.year + "-"))
    )
      throw new BadRequestException("Kiểm tra ngày tính, năm và các dòng trùng mã nhân sự, ngày.");
    if (input.opening && new Set(rows.map((row) => row.code)).size !== rows.length)
      throw new BadRequestException("Mỗi nhân sự chỉ có một mốc tồn đầu kỳ trong tệp.");
    return this.db.$transaction(
      async (tx) => {
        const config = await readOvertimePolicy(tx);
        if (!config) throw new BadRequestException("Chưa cấu hình quỹ nghỉ bù.");
        const { leaveTypeId, minutesPerDay } = config;
        const leave = await tx.leaveType.findUnique({ where: { id: leaveTypeId } });
        if (!leave?.deductsBalance || leave.status !== "active")
          throw new BadRequestException("Quỹ nghỉ bù không còn khả dụng.");
        const previous = await tx.auditLog.findFirst({
          where: { action: "compensation.import", entityId: input.operationId },
        });
        if (previous) return { changed: 0 };
        const staff = await tx.employee.findMany({
          where: { code: { in: rows.map((r) => r.code) } },
          select: { id: true, code: true },
        });
        const ids = new Map(staff.map((e) => [e.code, e.id]));
        const missing = rows.find((r) => !ids.has(r.code));
        if (missing) throw new BadRequestException("Không tìm thấy mã nhân sự " + missing.code);
        const closed = await tx.compensationMonthClose.findMany({
          where: { employeeId: { in: [...ids.values()] }, leaveTypeId, month: { startsWith: input.year + "-" } },
        });
        const movements = input.opening
          ? await loadCompensation(tx, [...ids.values()], config, input.year + "-01-01", input.year + "-12-31", zone)
          : null;
        let changed = 0;
        for (const row of rows) {
          const employeeId = ids.get(row.code)!;
          if (closed.some((c) => c.employeeId === employeeId && c.month === row.date.slice(0, 7)))
            throw new ConflictException("Tháng đã chốt của " + row.code + ". Không nhập tệp.");
          const prior = movements
            ? (compensationPeriod(movements.get(employeeId) ?? [], row.date, row.date, today).COMPENSATORY_BEGIN ?? 0)
            : 0;
          const minutes = Math.round((row.hours - prior) * 6000) / 100;
          if (!minutes) continue;
          const amount = Math.round((minutes * 100) / minutesPerDay) / 100;
          if (!amount || Math.abs(amount) > 9999.99)
            throw new BadRequestException("Kiểm tra độ chính xác số giờ của " + row.code);
          const sourceKey = "compensation-import:" + input.operationId + ":" + row.date;
          const saved = await this.ledger.post(tx, {
            employeeId,
            year: input.year,
            leaveTypeId,
            sourceKey,
            field: "adjusted",
            kind: input.opening ? "compensation_opening" : "compensation_import",
            amount,
            reason: input.opening ? "Tồn đầu kỳ" : "Import nghỉ bù",
            actorId: user.account?.employeeId,
          });
          if (saved) {
            await tx.leaveBalanceTransaction.updateMany({
              where: { balance: { employeeId, year: input.year, leaveTypeId }, sourceKey },
              data: { effectiveDate: row.at, compensatoryMinutes: minutes },
            });
            changed++;
          }
        }
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            actorId: user.account?.employeeId ?? undefined,
            action: "compensation.import",
            entityType: "LeaveBalance",
            entityId: input.operationId,
            afterValue: {
              year: input.year,
              opening: input.opening,
              file: input.file,
              count: rows.length,
              changed,
              leaveTypeId,
            },
          },
        });
        return { changed };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 20000 },
    );
  }

  async imports(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user, [LEAVE_MANAGE_PERMISSION]);
    if (scope.level !== "company") throw new ForbiddenException();
    return this.db.auditLog.findMany({
      where: { action: "compensation.import" },
      select: { id: true, createdAt: true, actorAccount: { select: { displayName: true } }, afterValue: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }

  async change(user: AuthenticatedUser, input: ChangeCompensation) {
    const { date, employeeIds, action, hours } = input;
    const at = parseCalendarDate(date);
    const month = date.slice(0, 7),
      year = at.getUTCFullYear(),
      today = localDate(Date.now(), zone);
    const adjustment = action === "add" || action === "use";
    if (date > today || !employeeIds.every((id) => id.trim()))
      throw new BadRequestException("Kiểm tra nhân sự và ngày tính.");
    if (adjustment && (!hours || employeeIds.length !== 1))
      throw new BadRequestException("Chọn một nhân sự và nhập số giờ.");
    const scope = await this.scopes.resolve(user, [LEAVE_MANAGE_PERMISSION]);
    if (!adjustment && scope.level !== "company")
      throw new ForbiddenException("Chỉ quản lý toàn công ty được chốt quỹ.");
    const people = await this.db.employee.count({
      where: { AND: [this.scopes.employeeWhere(scope), { id: { in: employeeIds } }] },
    });
    if (people !== employeeIds.length) throw new ForbiddenException("Nhân sự nằm ngoài phạm vi được quản lý.");
    return this.db.$transaction(
      async (tx) => {
        const config = await readOvertimePolicy(tx);
        if (!config) throw new BadRequestException("Chưa cấu hình quỹ nghỉ bù.");
        const { leaveTypeId, minutesPerDay } = config;
        const leave = await tx.leaveType.findUnique({ where: { id: leaveTypeId } });
        if (!leave?.deductsBalance || leave.status !== "active")
          throw new BadRequestException("Quỹ nghỉ bù không còn khả dụng.");
        const where = { leaveTypeId, month, employeeId: { in: employeeIds } };
        const existing = await tx.compensationMonthClose.findMany({
          where,
          select: { employeeId: true, totals: true },
        });
        if (action === "reopen") {
          if (!existing.length) throw new ConflictException("Kỳ đã mở.");
          await tx.compensationMonthClose.deleteMany({ where });
        } else if (action === "close") {
          const open = employeeIds.filter((id) => !existing.some((row) => row.employeeId === id));
          if (!open.length) throw new ConflictException("Kỳ đã chốt.");
          const data = await loadCompensation(
            tx,
            open,
            config,
            year + "-01-01",
            reportSpan(year, Number(month.slice(5))).to,
            zone,
          );
          await tx.compensationMonthClose.createMany({
            data: open.map((employeeId) => ({
              employeeId,
              leaveTypeId,
              month,
              closedBy: user.account!.id,
              totals: compensationTotals(data.get(employeeId) ?? [], year, Number(month.slice(5)), today),
            })),
          });
        } else {
          if (existing.length) throw new ConflictException("Quỹ tháng này đã chốt. Hoàn chốt trước khi chỉnh.");
          const employeeId = employeeIds[0],
            sourceKey = "compensation-manual:" + input.operationId;
          const minutes = Math.round(hours! * 6000) / 100;
          const units = Math.round((minutes * 100) / minutesPerDay) / 100;
          if (!units || units > 9999.99)
            throw new BadRequestException("Số giờ nằm ngoài độ chính xác của quỹ ngày công.");
          const saved = await this.ledger.post(tx, {
            employeeId,
            leaveTypeId,
            year,
            sourceKey,
            field: action === "add" ? "adjusted" : "used",
            kind: "compensation_manual",
            amount: units,
            reason: input.note?.trim() || null,
            actorId: user.account?.employeeId,
          });
          if (!saved) return { changed: 0 };
          await tx.leaveBalanceTransaction.updateMany({
            where: { balance: { employeeId, year, leaveTypeId }, sourceKey },
            data: { effectiveDate: at, compensatoryMinutes: minutes },
          });
        }
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            actorId: user.account?.employeeId ?? undefined,
            action: "compensation." + action,
            entityType: "LeaveBalance",
            entityId: leaveTypeId,
            beforeValue: action === "reopen" ? JSON.parse(JSON.stringify(existing)) : undefined,
            afterValue: {
              employeeIds,
              date,
              action,
              operationId: input.operationId,
              ...(adjustment ? { hours: hours!, note: input.note ?? "" } : {}),
            },
          },
        });
        return { changed: action === "reopen" ? existing.length : employeeIds.length - existing.length };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
}

@ApiTags("leave")
@ApiBearerAuth()
@Controller("leave-reports/compensatory")
@UseGuards(JwtAuthGuard, PermissionGuard)
export class CompensationReportController {
  constructor(private readonly service: CompensationReports) {}
  @Get("imports")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  imports(@CurrentUser() user: AuthenticatedUser) {
    return this.service.imports(user);
  }
  @Post("imports")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  importRows(@CurrentUser() user: AuthenticatedUser, @Body() input: ImportRows) {
    return this.service.importRows(user, input);
  }

  @Get()
  @RequireAnyPermission(...BALANCE_VIEW_PERMISSIONS)
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: CompensationQuery) {
    return this.service.list(user, query);
  }
  @Post()
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  change(@CurrentUser() user: AuthenticatedUser, @Body() input: ChangeCompensation) {
    return this.service.change(user, input);
  }
}
