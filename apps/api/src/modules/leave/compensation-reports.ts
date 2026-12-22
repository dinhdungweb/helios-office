import { compensationBalance } from "./compensation-balance";
import {
  CompensationSettingsDto,
  canCloseCompensation,
  checkPlan,
  dueMonth,
  expiration,
  matchedRule,
  personSelect,
  rulesFor,
  type Plan,
  type CompensationRule,
} from "./compensation-rules";
import { overtimePolicyKey } from "../attendance-requests/overtime-compensation.service";
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  NotFoundException,
  Put,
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
import { compensationPeriod, loadCompensation, type CompensationHistoryEntry } from "../attendance/attendance-template-compensation";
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
  @IsOptional() @IsString() @MaxLength(500) note?: string;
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
  @IsOptional()
  @IsIn(["manual", "attendance", "compensatory", "absence", "overtime", "shift_extension", "other"])
  reasonCode?: string;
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
export function compensationTotals(
  rows: Movement[],
  year: number,
  month: number | undefined,
  today: string,
  rule?: CompensationRule,
) {
  const { from, to } = reportSpan(year, month);
  const period = compensationPeriod(rows, from, to < today ? to : today, today);
  const expired = rows.reduce(
    (n, row) =>
      row.field === "expired" && row.date >= from && row.date <= to && row.date <= today ? n + row.minutes : n,
    0,
  );
  const actual = period.COMPENSATORY_REST ?? 0;
  const advance = rule?.advance && from <= today ? rule.maxHours : 0;
  return {
    total: actual + advance,
    actual,
    opening: period.COMPENSATORY_BEGIN ?? 0,
    used: -(period.COMPENSATORY_USE ?? 0) || 0,
    added: period.COMPENSATORY_ADD ?? 0,
    expired: from.slice(0, 7) > today.slice(0, 7) ? 0 : expired / 60,
    advance,
  };
}
type Totals = ReturnType<typeof compensationTotals>;
const employeeFields = {
  ...personSelect,
  endDate: true,
  code: true,
  fullName: true,
  department: { select: { name: true } },
  position: { select: { name: true } },
  jobTitle: { select: { name: true, levelId: true } },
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

  async settings(user: AuthenticatedUser) {
    const admin = user.account?.adminRole === "system_admin";
    if (!admin && !user.account?.effectivePermissionKeys.includes(LEAVE_MANAGE_PERMISSION))
      throw new ForbiddenException();
    const query = { select: { id: true, name: true }, orderBy: { name: "asc" } } as const;
    const [stored, departments, positions, titles, levels, types] = await Promise.all([
      this.db.adminSetting.findUnique({ where: { key: overtimePolicyKey } }),
      this.db.department.findMany(query),
      this.db.jobPosition.findMany(query),
      this.db.jobTitle.findMany(query),
      this.db.jobLevel.findMany(query),
      this.db.leaveType.findMany({ ...query, where: { deductsBalance: true, status: "active" } }),
    ]);
    const raw = stored?.payload as {
      enabled?: boolean;
      leaveTypeId: string;
      minutesPerDay: number;
      plan?: Plan;
    } | null;
    return {
      admin,
      departments,
      positions,
      titles,
      levels,
      types,
      settings: {
        enabled: !!raw?.leaveTypeId && raw.enabled !== false,
        leaveTypeId: raw?.leaveTypeId ?? "",
        minutesPerDay: raw?.minutesPerDay ?? 480,
        minimum: raw?.plan?.minimum ?? "all",
        automatic: raw?.plan?.automatic ?? false,
        delay: raw?.plan?.delay ?? 0,
        rules: raw?.plan?.rules ?? [
          {
            departmentIds: [],
            positionIds: [],
            jobTitleIds: [],
            levelIds: [],
            ratio: 1,
            expiry: "never",
            advance: false,
            maxHours: 0,
          },
        ],
      },
    };
  }

  async saveSettings(user: AuthenticatedUser, body: CompensationSettingsDto) {
    if (user.account?.adminRole !== "system_admin")
      throw new ForbiddenException("Chỉ quản trị hệ thống được thay đổi cấu hình.");
    checkPlan(body);
    const { enabled, leaveTypeId, minutesPerDay, ...plan } = body;
    const options = await this.settings(user);
    if (enabled && !options.types.some((t) => t.id === leaveTypeId))
      throw new BadRequestException("Quỹ nghỉ bù không còn hoạt động.");
    for (const rule of plan.rules)
      for (const [ids, values] of [
        [rule.departmentIds, options.departments],
        [rule.positionIds, options.positions],
        [rule.jobTitleIds, options.titles],
        [rule.levelIds, options.levels],
      ] as const)
        if (ids.some((id) => !values.some((item) => item.id === id)))
          throw new BadRequestException("Đối tượng áp dụng không hợp lệ.");
    const payload = JSON.parse(JSON.stringify({ enabled, leaveTypeId, minutesPerDay, plan }));
    return this.db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('requests.general_rules', 0))`;
      const key = overtimePolicyKey;
      const before = await tx.adminSetting.findUnique({ where: { key } });
      await tx.adminSetting.upsert({
        where: { key },
        update: { payload },
        create: {
          key,
          payload,
          tier: "module",
          module: "attendance",
          category: "attendance",
          title: "Quy đổi làm thêm sang nghỉ bù",
          summary: "Quỹ nghỉ bù, chốt và đối tượng áp dụng",
          owner: "Quản trị hệ thống",
          status: "configured",
          controls: [],
        },
      });
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorId: user.account?.employeeId,
          actorAccountId: user.account?.id,
          action: "request.overtime_policy.update",
          entityType: "AdminSetting",
          entityId: key,
          beforeValue: before?.payload ?? undefined,
          afterValue: payload,
        },
      });
      return { saved: true };
    });
  }

  async autoClose(today = localDate(Date.now(), zone)) {
    const config = await readOvertimePolicy(this.db);
    if (!config?.plan?.automatic) return 0;
    const month = dueMonth(today, config.plan.delay);
    const marker = config.leaveTypeId + ":" + month;
    const year = +month.slice(0, 4),
      m = +month.slice(5),
      { from, to } = reportSpan(year, m);
    return this.db.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"compensation:" + marker},0))`;
        if (await tx.auditLog.findFirst({ where: { action: "compensation.auto_close", entityId: marker } })) return 0;
        const current = await readOvertimePolicy(tx);
        if (
          !current?.plan?.automatic ||
          current.leaveTypeId !== config.leaveTypeId ||
          dueMonth(today, current.plan.delay) !== month
        )
          return 0;
        const staff = await tx.employee.findMany({
          where: {
            startDate: { lte: new Date(to + "T23:59:59Z") },
            OR: [{ endDate: null }, { endDate: { gte: new Date(from) } }],
          },
          select: personSelect,
        });
        const eligible = staff.filter((p) => matchedRule(current.plan?.rules, p));
        let count = 0;
        for (let i = 0; i < eligible.length; i += 200) {
          const batch = eligible.slice(i, i + 200);
          const data = await loadCompensation(
            tx,
            batch.map((p) => p.id),
            current,
            year + "-01-01",
            to,
            zone,
          );
          count += (
            await tx.compensationMonthClose.createMany({
              skipDuplicates: true,
              data: batch.map((p) => ({
                month,
                employeeId: p.id,
                leaveTypeId: current.leaveTypeId,
                closedBy: "system",
                totals: compensationTotals(data.get(p.id) ?? [], year, m, today, matchedRule(current.plan?.rules, p)),
              })),
            })
          ).count;
        }
        await tx.auditLog.create({
          data: {
            action: "compensation.auto_close",
            entityType: "LeaveBalance",
            entityId: marker,
            afterValue: { month, count, today },
          },
        });
        return count;
      },
      { timeout: 60000 },
    );
  }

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
    const base = {
      year,
      month,
      today,
      configured: Boolean(config),
      admin,
      canImport: edit?.level === "company",
      canClose: canCloseCompensation(edit?.level, config?.plan?.minimum),
    };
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
    const rules = new Map(staff.map((p) => [p.id, matchedRule(config.plan?.rules, p)]));
    const ids = staff.map((p) => p.id);
    const entries: CompensationHistoryEntry[] = [];
    const [movements, closed] = await Promise.all([
      loadCompensation(this.db, ids, config, year + "-01-01", year + "-12-31", zone, employeeId ? entries : undefined),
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
        ...(snapshot || compensationTotals(movements.get(id) ?? [], year, m, today, rules.get(id))),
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
    const dated = entries.filter(r => r.date <= today && r.date <= to);
    const actorIds = [...new Set(dated.flatMap(r => r.actorId ? [r.actorId] : []))];
    const actors = actorIds.length ? await this.db.employee.findMany({
      where: { AND: [this.scopes.employeeWhere(scope), { id: { in: actorIds } }] },
      select: { id: true, fullName: true },
    }) : [];
    const names = new Map(actors.map(a => [a.id, a.fullName]));
    const history = dated
      .sort((a,b) => b.date.localeCompare(a.date) || b.createdAt.getTime() - a.createdAt.getTime())
      .map(({actorId, expiry, ...row}) => ({
        ...row,
        actor: actorId ? names.get(actorId) ?? null : null,
        expires: row.field !== "used" && row.minutes > 0 && expiry ? expiration(row.date, expiry) : null,
      }));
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
        const policies = await rulesFor(tx, [...ids.values()], config.plan);
        const movements = input.opening
          ? await loadCompensation(tx, [...ids.values()], config, input.year + "-01-01", input.year + "-12-31", zone)
          : null;
        let changed = 0;
        const debits = new Set<string>();
        for (const row of rows) {
          const employeeId = ids.get(row.code)!;
          if (closed.some((c) => c.employeeId === employeeId && c.month === row.date.slice(0, 7)))
            throw new ConflictException("Tháng đã chốt của " + row.code + ". Không nhập tệp.");
          const entries = movements?.get(employeeId) ?? [];
          const start = compensationPeriod(entries, row.date, row.date, today).COMPENSATORY_BEGIN ?? 0;
          const prior =
            start -
            entries.reduce((n, e) => (e.field === "expired" && e.date === row.date ? n + e.minutes / 60 : n), 0);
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
            reason: row.note?.trim() || (input.opening ? "Tồn đầu kỳ" : "Import nghỉ bù"),
            actorId: user.account?.employeeId,
          });
          if (saved) {
            await tx.leaveBalanceTransaction.updateMany({
              where: { balance: { employeeId, year: input.year, leaveTypeId }, sourceKey },
              data: {
                effectiveDate: row.at,
                compensatoryMinutes: minutes,
                compensatoryExpiry: policies.get(employeeId)?.expiry,
              },
            });
            if (minutes < 0) debits.add(employeeId);
            changed++;
          }
        }
        if (config.plan && debits.size) {
          const people = [...debits];
          const fund = await compensationBalance(tx, people, input.year, leaveTypeId, today);
          const balances = await tx.leaveBalance.findMany({
            where: { employeeId: { in: people }, year: input.year, leaveTypeId },
          });
          if (fund && balances.some((b) => fund.forEmployee(b.employeeId, Number(b.pending)).free < -1e-6))
            throw new BadRequestException("Số giờ vượt quá quỹ nghỉ bù và hạn mức được ứng.");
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
    if (!adjustment && !canCloseCompensation(scope.level, (await readOvertimePolicy(this.db))?.plan?.minimum))
      throw new ForbiddenException("Chưa đủ quyền chốt quỹ. Mặc định chỉ quản lý toàn công ty được chốt.");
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
        if (!adjustment && !canCloseCompensation(scope.level, config.plan?.minimum)) throw new ForbiddenException();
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
          const rules = await rulesFor(tx, open, config.plan);
          await tx.compensationMonthClose.createMany({
            data: open.map((employeeId) => ({
              employeeId,
              leaveTypeId,
              month,
              closedBy: user.account!.id,
              totals: compensationTotals(
                data.get(employeeId) ?? [],
                year,
                Number(month.slice(5)),
                today,
                rules.get(employeeId),
              ),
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
            data: {
              effectiveDate: at,
              // An operator-selected label never creates a request or changes the ledger origin.
              category: input.reasonCode ? "compensation:" + input.reasonCode : null,
              compensatoryMinutes: minutes,
              compensatoryExpiry: (await rulesFor(tx, [employeeId], config.plan)).get(employeeId)?.expiry,
            },
          });
          if (action === "use" && config.plan) {
            const balance = await tx.leaveBalance.findUnique({
              where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId, year } },
            });
            const fund = await compensationBalance(tx, [employeeId], year, leaveTypeId, date);
            if (fund && fund.forEmployee(employeeId, Number(balance?.pending ?? 0)).free < 0)
              throw new BadRequestException("Số giờ vượt quá quỹ nghỉ bù và hạn mức được ứng.");
          }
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
              ...(adjustment ? { hours: hours!, note: input.note ?? "", reasonCode: input.reasonCode ?? "manual" } : {}),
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
  @Get("settings")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  settings(@CurrentUser() user: AuthenticatedUser) {
    return this.service.settings(user);
  }
  @Put("settings")
  @RequirePermissions(LEAVE_MANAGE_PERMISSION)
  saveSettings(@CurrentUser() user: AuthenticatedUser, @Body() body: CompensationSettingsDto) {
    return this.service.saveSettings(user, body);
  }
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
