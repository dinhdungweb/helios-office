import { readOvertimePolicy } from "../attendance-requests/overtime-compensation.service";
import { leaveEditHistory } from "./leave-edit-history";
import { personalLeaveHistory, personalLeavePeriods, personalLeaveYear, type LeaveEvent } from "./personal-leave-periods";
import type { PolicyPerson } from "./leave-policy.types";
import { historicalAdvance, policyAdvance, policyFor, policyMonth } from "./leave-policy-engine";
import { manualCorrections } from "./leave-manual-reset";
import { LeavePolicyAccrualService } from "./leave-policy-accrual.service";
import { LeavePolicySettingsService } from "./leave-policy-settings.service";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { createHash, randomUUID } from "node:crypto";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import type { AuthenticatedUser } from "../auth/auth.types";
import { localDate } from "../attendance/engine/zoned-time";
import { parseCalendarDate } from "../shifts/assignment-date";
import {
  LeaveBalancesService,
  BALANCE_VIEW_PERMISSIONS,
  LEAVE_MANAGE_PERMISSION,
  totalsOf,
  type BalanceField,
} from "./leave-balances.service";
import { accrualTarget, carryOverOf, expiringCarryOver } from "./leave-rules";
import { leavePeriod, type Movement, type Category } from "./leave-report-math";
import {
  parseReportFilter,
  matchesReport,
  reportValue,
  REPORT_FIELDS,
} from "./leave-report-filter";
import type {
  LeaveReportQueryDto,
  SaveLeaveManualDto,
} from "./leave-report.dto";
type Tx = Prisma.TransactionClient;
const today = () => localDate(Date.now(), "Asia/Ho_Chi_Minh");
const date = (v: Date) => v.toISOString().slice(0, 10);
const fieldOf = (category: Category): BalanceField =>
  category === "used"
    ? "used"
    : category === "carryover"
      ? "carriedOver"
      : "adjusted";
const revision = (rows: unknown) =>
  createHash("sha256").update(JSON.stringify(rows)).digest("hex");
const SELECT = {
  id: true,
  code: true,
  fullName: true,
  departmentId: true,
  positionId: true,
  jobTitleId: true,
  status: true,
  startDate: true,
  endDate: true,
  department: { select: { id: true, name: true } },
  position: { select: { id: true, name: true } },
  jobTitle: { select: { id: true, name: true } },
} as const;

// A historical fixed allowance needs no attendance or request history.
// Limit both the lookup and the returned contract data to the scoped roster.
async function historicalContracts(db: PrismaService, ids: string[], start: string, end: string) {
  const [employees, departments] = await Promise.all([
    db.employee.findMany({
      where: { id: { in: ids } },
      select: {
        id: true, departmentId: true, positionId: true, jobTitleId: true, jobTitle: { select: { levelId: true } },
        contracts: {
          where: {
            status: { notIn: ["draft", "cancelled"] }, startDate: { lte: new Date(end) },
            OR: [{ terminatedAt: { gte: new Date(start) } },
              { terminatedAt: null, OR: [{ endDate: null }, { endDate: { gte: new Date(start) } }] }],
          },
          select: { type: true, contractTypeId: true, startDate: true, endDate: true, terminatedAt: true,
            contractType: { select: { isProbation: true } } },
        },
      },
    }),
    db.department.findMany({ select: { id: true, parentId: true } }),
  ]);
  const parents = new Map(departments.map(d => [d.id, d.parentId]));
  return new Map(employees.map(employee => {
    const departmentIds: string[] = [];
    let id: string | null = employee.departmentId;
    while (id && !departmentIds.includes(id)) {
      departmentIds.push(id);
      id = parents.get(id) ?? null;
    }
    const contracts: PolicyPerson["contracts"] = employee.contracts.map(c => {
      const last = c.terminatedAt ?? c.endDate;
      return { type: c.type, typeId: c.contractTypeId, start: date(c.startDate), end: last ? date(last) : null,
        probation: c.contractType?.isProbation ?? false };
    });
    return [employee.id, {
      id: employee.id, departmentIds, positionId: employee.positionId, titleId: employee.jobTitleId,
      levelId: employee.jobTitle?.levelId ?? null, contracts,
    }];
  }));
}

@Injectable()
export class LeaveReportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly balances: LeaveBalancesService,
    private readonly audit: AuditService,
    @Optional() private readonly policyAccrual?: LeavePolicyAccrualService,
    @Optional() private readonly policySettings?: LeavePolicySettingsService,
  ) {}
  private async adjustmentRights(user: AuthenticatedUser, people: {id: string; department: {id: string} | null}[]) {
    if (user.account?.adminRole !== "system_admin" &&
        !user.account?.effectivePermissionKeys?.includes(LEAVE_MANAGE_PERMISSION)) {
      return { canConfigurePolicy: false, adjustableIds: [] as string[] };
    }
    const scope = await this.scopes.resolve(user, [LEAVE_MANAGE_PERMISSION]);
    if (scope.level === "company") return { canConfigurePolicy: true, adjustableIds: people.map(p => p.id) };
    return {
      canConfigurePolicy: false,
      adjustableIds: people.filter(p => scope.employeeIds.includes(p.id) ||
        (p.department && scope.departmentIds.includes(p.department.id))).map(p => p.id)
    };
  }

  async list(user: AuthenticatedUser, query: LeaveReportQueryDto) {
    const rows = await this.load(
      query,
      await this.scopes.resolve(user, BALANCE_VIEW_PERMISSIONS),
    );
    const limit = query.limit ?? 50,
      page = Math.max(1, query.page ?? 1);
    const items = rows.slice((page - 1) * limit, page * limit);
    return {
      ...await this.adjustmentRights(user, items.map(row => row.employee)),
      year: query.year ?? Number(today().slice(0, 4)),
      month: query.month ?? null,
      items,
      total: rows.length,
      page,
      limit,
      pageCount: Math.max(1, Math.ceil(rows.length / limit)),
    };
  }
  async load(query: LeaveReportQueryDto, scope: ResolvedScope) {
    const year = query.year ?? Number(today().slice(0, 4));
    const start = query.month
      ? `${year}-${String(query.month).padStart(2, "0")}-01`
      : `${year}-01-01`;
    const end = query.month
      ? new Date(Date.UTC(year, query.month, 0)).toISOString().slice(0, 10)
      : `${year}-12-31`;
    const employees = await this.prisma.employee.findMany({
      where: {
        AND: [
          this.scopes.employeeWhere(scope),
          {
            OR: [
              {
                AND: [
                  { startDate: { lte: new Date(`${end}T23:59:59Z`) } },
                  {
                    OR: [
                      { endDate: null },
                      { endDate: { gte: new Date(`${start}T00:00:00Z`) } },
                    ],
                  },
                ],
              },
              {
                leaveManualEntries: {
                  some: {
                    year,
                    deletedAt: null,
                    effectiveDate: { lte: new Date(`${end}T23:59:59Z`) },
                  },
                },
              },
            ],
          },
        ],
      },
      select: SELECT,
      orderBy: { fullName: "asc" },
      take: 10001,
    });
    if (employees.length > 10000)
      throw new BadRequestException(
        "Phạm vi quá lớn. Thu hẹp dữ liệu trước khi xem báo cáo.",
      );
    const ids = employees.map((e) => e.id);
    const movementsFor = await this.ledger(ids, year);
    const filter = parseReportFilter(query.filter);
    const q = (query.q ?? "").trim().toLocaleLowerCase("vi");
    const rows = employees
      .map((employee) => {
        const movements = movementsFor(employee.id);
        const person = {
          startDate: localDate(
            employee.startDate.getTime(),
            "Asia/Ho_Chi_Minh",
          ),
          endDate: employee.endDate
            ? localDate(employee.endDate.getTime(), "Asia/Ho_Chi_Minh")
            : null,
        };
        return {
          employee,
          employeeId: employee.id,
          periodStart: start,
          periodEnd: end,
          code: employee.code,
          fullName: employee.fullName,
          departmentId: employee.departmentId,
          positionId: employee.positionId,
          jobTitleId: employee.jobTitleId,
          status: employee.status,
          year,
          ...leavePeriod(movements, year, query.month, person),
        };
      });
    // Report projection only. Keep the original manual entry in the ledger for audit.
    const now = today();
    if (this.policySettings) {
      const config = await this.policySettings.configuration();
      const asOf = end < now ? end : now;
      const current = start <= now && now <= end;
      const mayGrant = config.policies.some(p => p.advanceEnabled &&
        (current || (query.month && end < now && p.advanceMode === "custom" &&
          p.from <= end.slice(0, 7) && (!p.to || p.to >= start.slice(0, 7)))));
      const history = mayGrant && !current && ids.length
        ? await historicalContracts(this.prisma, ids, start, end) : null;
      const month = policyMonth(config, asOf);
      for (const row of rows) {
        if (!config.policies.length || (!row.advance && !mayGrant)) continue;
        const previous = history?.get(row.employeeId);
        const full = previous ? null : await this.policySettings.person(row.employeeId, year);
        const person = previous ?? full;
        if (!person) continue;
        const rule = policyFor(config, person, month);
        // Trial 13165: an explicit no-advance policy keeps the adjustment editable
        // but the report and its export do not add it to the available balance.
        if (rule && !rule.advanceEnabled) row.advance = 0;
        if (mayGrant && rule?.advanceEnabled) {
          let allowance = 0;
          if (previous) {
            const hasTermination = rule.blockAdvanceOnTermination &&
              (await this.policySettings.person(row.employeeId, year)).hasTermination;
            allowance = historicalAdvance(rule, { contracts: previous.contracts, hasTermination }, start, end);
          } else if (current && full) {
            allowance = policyAdvance(config, full, asOf);
          }
          row.advance = Math.round((row.advance + allowance) * 100) / 100;
        }
        row.remaining = Math.round((row.total.closing + row.advance) * 100) / 100;
      }
    }
    const filtered = rows.filter(
      r => (!q || `${r.code} ${r.fullName}`.toLocaleLowerCase("vi").includes(q)) &&
        matchesReport(r, filter, now),
    );
    const sort = query.sort ?? "fullName";
    if (!Object.hasOwn(REPORT_FIELDS, sort) && sort !== "department")
      throw new BadRequestException("Cột sắp xếp không hợp lệ.");
    return filtered.sort((a, b) => {
      const x =
          sort === "department"
            ? a.employee.department.name
            : reportValue(a, sort),
        y =
          sort === "department"
            ? b.employee.department.name
            : reportValue(b, sort);
      return (
        (typeof x === "number" && typeof y === "number"
          ? x - y
          : String(x ?? "").localeCompare(String(y ?? ""), "vi")) *
        (query.order === "desc" ? -1 : 1)
      );
    });
  }
  // A single ledger projection for the list, employee drill-down and XLSX.
  private async ledger(ids: string[], year:number) {
    const candidates = await this.prisma.leaveBalance.findMany({
      where: {
        employeeId: { in: ids },
        year,
        leaveType: { deductsBalance: true },
      },
      include: { transactions: true, leaveType: { select: { code: true } } },
    });
    // AT-34 / LV-39. A separate compensatory balance is denominated in days in
    // the database, but reported in hours. Do not count its movements or its
    // opening balance again in annual leave. Keep explicitly shared annual funds.
    const compensation = candidates.some(b => b.leaveType.code !== "annual")
      ? await readOvertimePolicy(this.prisma) : null;
    const balances = compensation
      ? candidates.filter(b => b.leaveType.code === "annual" || b.leaveTypeId !== compensation.leaveTypeId)
      : candidates;
    const requestIds = [
      ...new Set(
        balances.flatMap((b) =>
          b.transactions.flatMap((t) => (t.requestId ? [t.requestId] : [])),
        ),
      ),
    ];
    const requests = requestIds.length
      ? await this.prisma.request.findMany({
          where: { id: { in: requestIds } },
          select: { id: true, payload: true },
        })
      : [];
    const requestDays = new Map(
      requests.map((r) => [
        r.id,
        (r.payload as unknown as { days?: { date: string; units: number }[] })
          ?.days ?? [],
      ]),
    );
    const byEmployee = new Map<string, typeof balances>();
    for(const b of balances) {
      const group=byEmployee.get(b.employeeId) ?? [];
      group.push(b);
      byEmployee.set(b.employeeId,group);
    }
    return (employeeId:string,history?:LeaveEvent[])=>{
        const movements: Movement[] = [];
        for (const b of byEmployee.get(employeeId) ?? []) {
          const totals = totalsOf(b);
          const sums: Record<string, number> = {};
          for (const t of b.transactions) {
            const amount = Number(t.amount);
            sums[t.field] = (sums[t.field] ?? 0) + amount;
            const days =
              t.field === "used" && t.requestId
                ? requestDays
                    .get(t.requestId)
                    ?.filter(
                      (d) =>
                        typeof d.date === "string" &&
                        d.date.startsWith(`${year}-`) &&
                        Number.isFinite(d.units) &&
                        d.units > 0,
                    )
                : [];
            if (days?.length) {
              const units = days.reduce((s, d) => s + d.units, 0);
              if (history) for (const d of days) history.push({date:d.date,kind:t.kind,field:t.field,category:t.category,
                amount:Math.round(-amount*d.units/units*100)/100,note:t.reason,expires:null});
              for (const d of days)
                movements.push({
                  field: t.field,
                  amount: (amount * d.units) / units,
                  date: d.date,
                  category: t.category,
                });
              continue;
            }
            const month = /^accrual:(\d{4}-\d{2})/.exec(t.sourceKey ?? "")?.[1];
            const at = t.effectiveDate
              ? date(t.effectiveDate)
              : month
                ? `${month}-01`
                : t.kind === "carry_over"
                  ? `${year}-01-01`
                  : t.kind === "expire" && b.carryOverExpiresAt
                    ? new Date(b.carryOverExpiresAt.getTime() + 86400000)
                        .toISOString()
                        .slice(0, 10)
                    : localDate(t.createdAt.getTime(), "Asia/Ho_Chi_Minh");
            // Current manual rows are projected separately. Their postings include
            // corrections and reversals that must remain in balance calculations.
            if (history && t.field !== "pending" && amount !== 0 &&
                !t.sourceKey?.startsWith("manual:") && !t.sourceKey?.startsWith("manual-reset:")) {
              history.push({date:at,kind:t.kind,category:t.category,field:t.field,
                amount:["expired","used"].includes(t.field)?-amount:amount,
                note:t.reason,expires:t.field==="carriedOver" && b.carryOverExpiresAt ? date(b.carryOverExpiresAt) : null});
            }
            movements.push({
              field: t.field,
              amount,
              date: at,
              category: t.category,
              seniorityEligible: b.leaveType.code === "annual",
            });
          }
          // Some old balances were seeded without a ledger; reconcile their real opening amounts.
          for (const [field, value] of Object.entries(totals)) {
            const delta = value - (sums[field] ?? 0);
            if (Math.abs(delta) > 0.001)
              movements.push({
                field,
                amount: delta,
                date: `${year}-01-01`,
                seniorityEligible: b.leaveType.code === "annual",
              });
          }
        }
        return movements;
    };
  }

  async detail(user:AuthenticatedUser, employeeId:string) {
    await this.allowed(user,employeeId);
    const employee=await this.prisma.employee.findUnique({where:{id:employeeId},select:SELECT});
    if(!employee) throw new NotFoundException();
    const now=today();
    const year=Number(now.slice(0,4));
    const config=await this.policySettings?.configuration();
    const person=config?.policies.length ? await this.policySettings?.person(employeeId,year) : undefined;
    const earliest=Math.min(personalLeaveYear(now,config,person),Number(config?.policies.length ? policyMonth(config,now).slice(0,4) : year))-3;
    const manual = await this.prisma.leaveManualEntry.findMany({
      where: {
        employeeId, deletedAt: null, year: { gte: earliest, lte: year },
        effectiveDate: { lte: new Date(now + "T00:00:00Z") },
      },
      select: { effectiveDate: true, amount: true, category: true, note: true },
      orderBy: [{ effectiveDate: "desc" }, { id: "asc" }],
    });
    const history: LeaveEvent[] = manual.map(row => ({
      date: date(row.effectiveDate), field: fieldOf(row.category as Category),
      kind: "manual", category: row.category, note: row.note,
      amount: Number(row.amount), expires: null,
    }));
    const years=new Map<number,Movement[]>();
    const opening=new Map<number,Movement[]>();
    const states=await this.prisma.leavePolicyState.findMany({
      where:{employeeId,year:{gte:earliest,lte:year}},select:{year:true,entries:true}
    });
    for(const state of states){
      const entries=Object.entries((state.entries??{}) as unknown as Record<string,Movement>);
      opening.set(state.year,entries.filter(([key])=>key.startsWith("opening:")).map(([,m])=>m));
    }
    for(let y=year;y>=earliest;y--){
      const read=await this.ledger([employeeId],y);
      years.set(y,read(employeeId,history));
    }
    return {
      canAdjust: (await this.adjustmentRights(user, [employee])).adjustableIds.includes(employeeId),
      employee:{id:employee.id,code:employee.code,fullName:employee.fullName,department:employee.department,
        position:employee.position?.name,jobTitle:employee.jobTitle?.name,status:employee.status},
      ...personalLeavePeriods(years,now,{
        startDate:localDate(employee.startDate.getTime(),"Asia/Ho_Chi_Minh"),
        endDate:employee.endDate?localDate(employee.endDate.getTime(),"Asia/Ho_Chi_Minh"):null,
      },config,person,opening),
      history:personalLeaveHistory(history,states.map(state=>({year:state.year,entries:(state.entries??{}) as unknown as Record<string,Movement>})),now,config,person)
    };
  }

  async options(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user, BALANCE_VIEW_PERMISSIONS);
    const people = await this.prisma.employee.findMany({
      where: this.scopes.employeeWhere(scope),
      select: {
        id:true, code:true, fullName:true,
        department: { select: { id: true, name: true } },
        position: { select: { id: true, name: true } },
        jobTitle: { select: { id: true, name: true } },
      },
      take: 10000,
    });
    const distinct = (key: "department" | "position" | "jobTitle") => [
      ...new Map(
        people.flatMap((p) =>
          p[key]
            ? [
                [
                  p[key]!.id,
                  { value: p[key]!.id, label: p[key]!.name },
                ] as const,
              ]
            : [],
        ),
      ).values(),
    ];
    return {
      employeeId: people.map(p=>({value:p.id,label:`${p.code} · ${p.fullName}`})),
      departmentId: distinct("department"),
      positionId: distinct("position"),
      jobTitleId: distinct("jobTitle"),
    };
  }
  private async allowed(
    user: AuthenticatedUser,
    employeeId: string,
    manage = false,
  ) {
    const scope = await this.scopes.resolve(
      user,
      manage ? [LEAVE_MANAGE_PERMISSION] : BALANCE_VIEW_PERMISSIONS,
    );
    await this.scopes.assertEmployeeInScope(scope, employeeId);
  }
  async editHistory(user: AuthenticatedUser, employeeId: string, page: number) {
    await this.allowed(user, employeeId, true);
    return leaveEditHistory(this.prisma, employeeId, page);
  }

  async entries(user: AuthenticatedUser, employeeId: string, year: number) {
    await this.allowed(user, employeeId);
    const rows = await this.prisma.leaveManualEntry.findMany({
      where: { employeeId, year, deletedAt: null },
      orderBy: [{ effectiveDate: "asc" }, { id: "asc" }],
    });
    return {
      revision: revision(rows),
      rows: rows.map((r) => ({
        id: r.id,
        date: date(r.effectiveDate),
        category: r.category,
        amount: Number(r.amount),
        note: r.note,
      })),
    };
  }
  async save(
    user: AuthenticatedUser,
    employeeId: string,
    dto: SaveLeaveManualDto,
  ) {
    await this.allowed(user, employeeId, true);
    await this.prisma.$transaction(
      (tx) =>
        this.saveWithin(
          tx,
          employeeId,
          dto,
          user.account?.employeeId ?? null,
          user.account!.id,
        ),
      { timeout: 30000 },
    );
    return this.entries(user, employeeId, dto.year);
  }
  async saveWithin(
    tx: Tx,
    employeeId: string,
    dto: SaveLeaveManualDto,
    actorId: string | null,
    accountId: string,
    merge = false,
  ) {
    await tx.$executeRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`leave-manual:${employeeId}:${dto.year}`}))`,
    );
    const before = await tx.leaveManualEntry.findMany({
      where: { employeeId, year: dto.year, deletedAt: null },
      orderBy: [{ effectiveDate: "asc" }, { id: "asc" }],
    });
    if (!merge && revision(before) !== dto.revision)
      throw new ConflictException(
        "Dữ liệu phép đã thay đổi. Đóng và mở lại form để cập nhật.",
      );
    const rowIds = dto.rows.flatMap((r) => (r.id ? [r.id] : []));
    if (
      new Set(rowIds).size !== rowIds.length ||
      rowIds.some((id) => !before.some((r) => r.id === id))
    )
      throw new BadRequestException("Dòng phép không hợp lệ.");
    const annual = await tx.leaveType.findUnique({ where: { code: "annual" } });
    if (!annual?.deductsBalance)
      throw new BadRequestException("Chưa có loại phép năm sử dụng quỹ phép.");
    if (
      merge &&
      before.length +
        dto.rows.filter(
          (row) =>
            !before.some(
              (old) =>
                date(old.effectiveDate) === row.date &&
                old.category === row.category,
            ),
        ).length >
        100
    )
      throw new BadRequestException(
        "Tối đa 100 dòng phép thủ công mỗi nhân sự/năm.",
      );
    const output = [];
    for (const row of dto.rows) {
      parseCalendarDate(row.date);
      if (!row.date.startsWith(`${dto.year}-`))
        throw new BadRequestException(
          "Ngày điều chỉnh phải thuộc năm đang xem.",
        );
      const old = row.id
        ? before.find((r) => r.id === row.id)
        : merge
          ? before.find(
              (r) =>
                date(r.effectiveDate) === row.date &&
                r.category === row.category,
            )
          : undefined;
      const id = old?.id ?? randomUUID();
      const desired = row.date <= today() ? row.amount : 0;
      if (
        old &&
        Number(old.appliedAmount) !== 0 &&
        (old.category !== row.category || date(old.effectiveDate) !== row.date)
      ) {
        await this.movement(
          tx,
          employeeId,
          annual.id,
          dto.year,
          old.category as Category,
          -Number(old.appliedAmount),
          date(old.effectiveDate),
          old.note,
          actorId,
          id,
        );
      }
      const previous =
        old &&
        old.category === row.category &&
        date(old.effectiveDate) === row.date
          ? Number(old.appliedAmount)
          : 0;
      await this.movement(
        tx,
        employeeId,
        annual.id,
        dto.year,
        row.category,
        desired - previous,
        row.date,
        row.note,
        actorId,
        id,
      );
      const data = {
        effectiveDate: new Date(`${row.date}T00:00:00Z`),
        category: row.category,
        amount: row.amount,
        note: row.note.trim(),
        appliedAmount: desired,
      };
      output.push(
        old
          ? await tx.leaveManualEntry.update({ where: { id }, data })
          : await tx.leaveManualEntry.create({
              data: { id, employeeId, year: dto.year, ...data },
            }),
      );
    }
    if (!merge)
      for (const old of before.filter((r) => !rowIds.includes(r.id))) {
        await this.movement(
          tx,
          employeeId,
          annual.id,
          dto.year,
          old.category as Category,
          -Number(old.appliedAmount),
          date(old.effectiveDate),
          old.note,
          actorId,
          old.id,
        );
        await tx.leaveManualEntry.update({
          where: { id: old.id },
          data: { deletedAt: new Date(), appliedAmount: 0 },
        });
      }
    await this.reconcileManual(tx, employeeId, annual.id, dto.year, actorId);
    await tx.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: actorId ?? undefined,
        actorAccountId: accountId,
        action: "leave_report.edit",
        entityType: "Employee",
        entityId: employeeId,
        beforeValue: JSON.parse(JSON.stringify(before)),
        afterValue: JSON.parse(JSON.stringify(output)),
      },
    });
  }
  private async reconcileManual(
    tx: Tx,
    employeeId: string,
    leaveTypeId: string,
    year: number,
    actorId: string | null,
  ) {
    const rows = await tx.leaveManualEntry.findMany({
      where: {
        employeeId,
        year,
        deletedAt: null,
        effectiveDate: { lte: new Date(today() + "T00:00:00Z") },
      },
      orderBy: [{ effectiveDate: "asc" }, { id: "asc" }],
    });
    const entries = await tx.leaveBalanceTransaction.findMany({
      where: {
        balance: { employeeId, leaveTypeId, year },
        OR: [
          { sourceKey: { startsWith: "manual-reset:" } },
          { field: "used" },
          // A seniority replacement also supersedes live policy grants.
          ...(rows.some(r => r.category === "seniority" && Number(r.amount) >= 0)
            ? [{ kind: "policy", field: { in: ["entitled", "expired", "carriedOver"] } }]
            : []),
        ],
      },
      select: {
        field: true,
        sourceKey: true,
        category: true,
        amount: true,
        effectiveDate: true,
        createdAt: true,
        requestId: true,
      },
    });
    const previous: Movement[] = [],
      usage: Movement[] = [];
    const ids = [
      ...new Set(entries.flatMap((e) => (e.requestId ? [e.requestId] : []))),
    ];
    const requests = ids.length
      ? await tx.request.findMany({
          where: { id: { in: ids } },
          select: { id: true, payload: true },
        })
      : [];
    const daysById = new Map(
      requests.map((r) => [
        r.id,
        (r.payload as { days?: { date: string; units: number }[] } | null)
          ?.days,
      ]),
    );
    for (const t of entries) {
      const amount = Number(t.amount);
      const at = t.effectiveDate
        ? date(t.effectiveDate)
        : localDate(t.createdAt.getTime(), "Asia/Ho_Chi_Minh");
      if (t.sourceKey?.startsWith("manual-reset:")) {
        previous.push({
          field: t.field,
          category: t.category,
          amount,
          date: at,
        });
      } else if (t.field !== "used") {
        usage.push({ field: t.field, category: t.category, amount, date: at });
      } else if (!t.sourceKey?.startsWith("manual:")) {
        const days = t.requestId
          ? daysById
              .get(t.requestId)
              ?.filter(
                (d) =>
                  typeof d.date === "string" &&
                  d.date.startsWith(year + "-") &&
                  Number.isFinite(d.units) &&
                  d.units > 0,
              )
          : [];
        const units = days?.reduce((n, d) => n + d.units, 0) ?? 0;
        if (days && units)
          for (const d of days)
            usage.push({
              field: "used",
              date: d.date,
              amount: (amount * d.units) / units,
            });
        else usage.push({ field: "used", amount, date: at });
      }
    }
    const corrections = manualCorrections(
      rows.map((r) => ({
        date: date(r.effectiveDate),
        category: r.category,
        amount: Number(r.amount),
      })),
      previous,
      usage,
    );
    for (const c of corrections) {
      const sourceKey = "manual-reset:" + randomUUID();
      await this.balances.post(tx, {
        employeeId,
        leaveTypeId,
        year,
        field: c.field,
        amount: c.amount,
        kind: "adjust",
        reason: "Đối chiếu số phép nhập trực tiếp",
        actorId,
        sourceKey,
      });
      await tx.leaveBalanceTransaction.updateMany({
        where: { sourceKey, balance: { employeeId, leaveTypeId, year } },
        data: {
          effectiveDate: new Date(c.date + "T00:00:00Z"),
          category: c.category,
        },
      });
    }
  }
  private async movement(
    tx: Tx,
    employeeId: string,
    leaveTypeId: string,
    year: number,
    category: Category,
    amount: number,
    effectiveDate: string,
    reason: string,
    actorId: string | null,
    id: string,
  ) {
    if (!amount) return;
    const sourceKey = `manual:${id}:${randomUUID()}`;
    await this.balances.post(tx, {
      employeeId,
      leaveTypeId,
      year,
      field: fieldOf(category),
      amount: Math.round(amount * 100) / 100,
      kind: "adjust",
      reason: reason || "Điều chỉnh phép trực tiếp",
      actorId,
      sourceKey,
    });
    await tx.leaveBalanceTransaction.updateMany({
      where: { sourceKey, balance: { employeeId, year } },
      data: { effectiveDate: new Date(`${effectiveDate}T00:00:00Z`), category },
    });
  }
  async applyDue() {
    const pending = await this.prisma.leaveManualEntry.findMany({
      where: {
        deletedAt: null,
        effectiveDate: { lte: new Date(`${today()}T00:00:00Z`) },
        NOT: {
          appliedAmount: { equals: this.prisma.leaveManualEntry.fields.amount },
        },
      },
      select: { employeeId: true, year: true },
      distinct: ["employeeId", "year"],
    });
    for (const item of pending)
      await this.prisma.$transaction(async (tx) => {
        await tx.$executeRaw(
          Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`leave-manual:${item.employeeId}:${item.year}`}))`,
        );
        const annual = await tx.leaveType.findUnique({
          where: { code: "annual" },
        });
        if (!annual) return;
        const rows = await tx.leaveManualEntry.findMany({
          where: {
            ...item,
            deletedAt: null,
            effectiveDate: { lte: new Date(`${today()}T00:00:00Z`) },
          },
        });
        for (const row of rows) {
          const delta = Number(row.amount) - Number(row.appliedAmount);
          if (!delta) continue;
          await this.movement(
            tx,
            item.employeeId,
            annual.id,
            item.year,
            row.category as Category,
            delta,
            date(row.effectiveDate),
            row.note,
            null,
            row.id,
          );
          await tx.leaveManualEntry.update({
            where: { id: row.id },
            data: { appliedAmount: row.amount },
          });
          await tx.auditLog.create({
            data: {
              action: "leave_report.apply",
              entityType: "LeaveManualEntry",
              entityId: row.id,
              afterValue: {
                amount: Number(row.amount),
                date: date(row.effectiveDate),
              },
            },
          });
        }
        await this.reconcileManual(
          tx,
          item.employeeId,
          annual.id,
          item.year,
          null,
        );
      });
    return { appliedGroups: pending.length };
  }
  async recalculate(user: AuthenticatedUser, employeeId: string, year: number, month?: number) {
    await this.allowed(user, employeeId, true);
    const day = today(),
      currentYear = Number(day.slice(0, 4));
    if (year > currentYear)
      throw new BadRequestException("Chưa thể tính phép cho năm tương lai.");
    if (year === currentYear && month && month > Number(day.slice(5,7)))
      throw new BadRequestException("Chưa thể tính phép cho tháng tương lai.");
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { startDate: true, endDate: true },
    });
    if (!employee) throw new NotFoundException();
    const annual = await this.prisma.leaveType.findUnique({
      where: { code: "annual" },
    });
    if (!annual) throw new BadRequestException("Chưa có loại phép năm.");
    const hired = Number(localDate(employee.startDate.getTime(), "Asia/Ho_Chi_Minh").slice(0, 4));
    for (let period = Math.max(year, hired); period <= currentYear; period++) {
      const fromMonth = period === year ? month : undefined;
      if (await this.policyAccrual?.recalculate(employeeId, period, {
        accountId: user.account!.id,
        employeeId: user.account?.employeeId ?? null,
      }, undefined, undefined, fromMonth)) continue;
      await this.recalculateLegacyYear(user, employeeId, period, day, employee, annual, fromMonth);
    }
    return { employeeId, year, ...(month ? {month} : {}) };
  }

  private async recalculateLegacyYear(
    user: AuthenticatedUser, employeeId: string, year: number, day: string,
    employee: { startDate: Date; endDate: Date | null }, annual: { id: string }, fromMonth = 1,
  ) {
    const month = year === Number(day.slice(0, 4)) ? Number(day.slice(5, 7)) : 12;
    await this.prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw(
          Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`leave-manual:${employeeId}:${year}`}))`,
        );
        const current = await tx.leaveBalance.findUnique({
          where: {
            employeeId_leaveTypeId_year: {
              employeeId,
              leaveTypeId: annual.id,
              year,
            },
          },
        });
        // Rebuild the cumulative entitlement at each month's boundary. Existing
        // undated opening balances stay in January, as in the report reader.
        const history = current ? await tx.leaveBalanceTransaction.findMany({
          where: { balanceId: current.id, field: "entitled" },
          select: { amount: true, sourceKey: true, createdAt: true, effectiveDate: true },
        }) : [];
        const byMonth = Array<number>(13).fill(0);
        let opening = Number(current?.entitled ?? 0);
        for (const row of history) {
          const amount = Number(row.amount);
          const period = row.effectiveDate ? date(row.effectiveDate).slice(0, 7)
            : /^accrual:(\d{4}-\d{2})/.exec(row.sourceKey ?? "")?.[1]
              ?? localDate(row.createdAt.getTime(), "Asia/Ho_Chi_Minh").slice(0,7);
          if (period.startsWith(year+"-")) {
            byMonth[Number(period.slice(5))] += amount;
            opening -= amount;
          }
        }
        const person = {
          startDate: localDate(employee.startDate.getTime(), "Asia/Ho_Chi_Minh"),
          endDate: employee.endDate ? localDate(employee.endDate.getTime(), "Asia/Ho_Chi_Minh") : null,
        };
        let entitled = opening;
        for (let m = 1; m <= month; m++) {
          entitled += byMonth[m];
          if (m < fromMonth) continue;
          const amount = Math.round((accrualTarget(person,year,m) - entitled)*100)/100;
          if (!amount) continue;
          const period = year + "-" + String(m).padStart(2,"0");
          const sourceKey = "recalculate:" + period + ":" + randomUUID();
          await this.balances.post(tx, {
            employeeId, leaveTypeId: annual.id, year, field: "entitled", amount,
            kind: "accrual", sourceKey, actorId: user.account?.employeeId,
            reason: "Tính toán lại phép",
          });
          await tx.leaveBalanceTransaction.updateMany({
            where: { sourceKey, balance: { employeeId, year } },
            data: { effectiveDate: new Date(period+"-01T00:00:00Z") },
          });
          entitled += amount;
        }
        const previous = await tx.leaveBalance.findUnique({
          where: {
            employeeId_leaveTypeId_year: {
              employeeId,
              leaveTypeId: annual.id,
              year: year - 1,
            },
          },
        });
        const carry = carryOverOf(totalsOf(previous));
        if (
          fromMonth === 1 && carry > 0 &&
          (await this.balances.post(tx, {
            employeeId,
            leaveTypeId: annual.id,
            year,
            field: "carriedOver",
            amount: carry,
            kind: "carry_over",
            sourceKey: `carry:${year - 1}`,
          }))
        )
          await tx.leaveBalance.update({
            where: {
              employeeId_leaveTypeId_year: {
                employeeId,
                leaveTypeId: annual.id,
                year,
              },
            },
            data: { carryOverExpiresAt: new Date(`${year}-03-31T00:00:00Z`) },
          });
        const fresh = await tx.leaveBalance.findUnique({
          where: {
            employeeId_leaveTypeId_year: {
              employeeId,
              leaveTypeId: annual.id,
              year,
            },
          },
        });
        if (fresh?.carryOverExpiresAt && date(fresh.carryOverExpiresAt) < day &&
            date(fresh.carryOverExpiresAt) >= `${year}-${String(fromMonth).padStart(2, "0")}-01`)
          await this.balances.post(tx, {
            employeeId,
            leaveTypeId: annual.id,
            year,
            field: "expired",
            amount: expiringCarryOver(totalsOf(fresh)),
            kind: "expire",
            sourceKey: `recalculate-expire:${year}:${randomUUID()}`,
          });
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            actorAccountId: user.account!.id,
            actorId: user.account?.employeeId ?? undefined,
            action: "leave_report.recalculate",
            entityType: "Employee",
            entityId: employeeId,
            afterValue: { year, month, fromMonth },
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }
  async histories(user: AuthenticatedUser) {
    return this.prisma.importJob.findMany({
      where: {
        type: "leave-report",
        ...(user.account?.adminRole === "system_admin"
          ? {}
          : { createdById: user.account!.id }),
      },
      select: {
        id: true,
        createdAt: true,
        updatedAt: true,
        status: true,
        totalRows: true,
        validRows: true,
        result: true,
        createdBy: { select: { displayName: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
  }
}
