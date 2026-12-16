import { BadRequestException, Injectable, Logger } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { PrismaService } from "../../common/prisma/prisma.service";
import { AuditService } from "../../common/audit/audit.service";
import { localDate } from "../attendance/engine/zoned-time";
import {
  LeaveBalancesService,
  type BalanceField,
} from "./leave-balances.service";
import { LeavePolicySettingsService } from "./leave-policy-settings.service";
import { calculatePolicyYear, policyFor } from "./leave-policy-engine";
import { leaveSnapshot, type Movement } from "./leave-report-math";
import type {
  LeavePolicyView,
  PolicyAutomaticEntry,
  PolicyMovement,
  PolicyOpening,
  PolicyPerson,
} from "./leave-policy.types";

const round = (v: number) => Math.round(v * 100) / 100;
const date = (v: Date) => localDate(v.getTime(), "Asia/Ho_Chi_Minh");
type Balance = Prisma.LeaveBalanceGetPayload<{
  include: { transactions: true };
}>;
type Entries = Record<string, PolicyAutomaticEntry>;
@Injectable()
export class LeavePolicyAccrualService {
  private readonly logger = new Logger("LeavePolicyAccrual");
  private running = false;
  private lastFingerprint = "";
  private lastManagedIds: string[] = [];
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: LeavePolicySettingsService,
    private readonly balances: LeaveBalancesService,
    private readonly audit: AuditService,
  ) {}
  async runDue(now = new Date()) {
    if (this.running) return { managedIds: [] as string[], busy: true };
    this.running = true;
    try {
      const config = await this.settings.configuration(),
        today = date(now),
        year = Number(today.slice(0, 4));
      const [
        requests,
        attendance,
        people,
        contracts,
        balances,
        departmentsChanged,
        titlesChanged,
      ] = await Promise.all([
        this.prisma.request.aggregate({ _max: { updatedAt: true } }),
        this.prisma.attendanceDay.aggregate({ _max: { calculatedAt: true } }),
        this.prisma.employee.aggregate({ _max: { updatedAt: true } }),
        this.prisma.contract.aggregate({ _max: { updatedAt: true } }),
        this.prisma.leaveBalance.aggregate({ _max: { updatedAt: true } }),
        this.prisma.department.aggregate({ _max: { updatedAt: true } }),
        this.prisma.jobTitle.aggregate({ _max: { updatedAt: true } }),
      ]);
      const fingerprint = JSON.stringify([
        config.revision,
        today,
        requests._max.updatedAt,
        attendance._max.calculatedAt,
        people._max.updatedAt,
        contracts._max.updatedAt,
        balances._max.updatedAt,
        departmentsChanged._max.updatedAt,
        titlesChanged._max.updatedAt,
      ]);
      if (fingerprint === this.lastFingerprint)
        return { managedIds: this.lastManagedIds, busy: false };
      const departments = config.policies.some((p) => p.departments.length)
        ? await this.prisma.department.findMany({
            select: { id: true, parentId: true },
          })
        : [];
      const scopes: Prisma.EmployeeWhereInput[] = config.policies
        .filter(
          (p) => p.from <= today.slice(0, 7) && (!p.to || p.to >= `${year}-01`),
        )
        .map((p) => {
          const departmentIds = departments
            .filter((d) => {
              let current: typeof d | undefined = d;
              const seen = new Set<string>();
              while (current && !seen.has(current.id)) {
                if (p.departments.includes(current.id)) return true;
                seen.add(current.id);
                current = departments.find(
                  (parent) => parent.id === current!.parentId,
                );
              }
              return false;
            })
            .map((d) => d.id);
          return {
            AND: [
              ...(p.employees.length ? [{ id: { in: p.employees } }] : []),
              ...(p.departments.length
                ? [{ departmentId: { in: departmentIds } }]
                : []),
              ...(p.positions.length
                ? [{ positionId: { in: p.positions } }]
                : []),
              ...(p.titles.length ? [{ jobTitleId: { in: p.titles } }] : []),
              ...(p.levels.length
                ? [{ jobTitle: { levelId: { in: p.levels } } }]
                : []),
            ],
          };
        });
      const employees = await this.prisma.employee.findMany({
        where: {
          OR: [
            { leavePolicyStates: { some: {} } },
            {
              AND: [
                {
                  OR: [
                    { status: { in: ["active", "onboarding", "offboarding"] } },
                    { endDate: { gte: new Date(`${year}-01-01T00:00:00Z`) } },
                  ],
                },
                { OR: scopes },
              ],
            },
          ],
        },
        select: { id: true },
        take: 10001,
      });
      if (employees.length > 10000)
        throw new BadRequestException("Phạm vi tính phép vượt quá giới hạn.");
      const managedIds: string[] = [];
      let failed = false;
      for (const e of employees) {
        try {
          if (await this.recalculate(e.id, year, undefined, now, config))
            managedIds.push(e.id);
        } catch (error) {
          failed = true;
          // A failed configured employee must never fall through to the fixed-rule worker.
          const hasState = await this.prisma.leavePolicyState.findFirst({
            where: { employeeId: e.id },
            select: { employeeId: true },
          });
          const person = await this.settings.person(e.id, year);
          if (hasState || this.matchesYear(config, person, year, today))
            managedIds.push(e.id);
          this.logger.warn(
            `Policy accrual failed for ${e.id}: ${error instanceof Error ? error.message : error}`,
          );
        }
      }
      if (!failed) {
        this.lastFingerprint = fingerprint;
        this.lastManagedIds = managedIds;
      }
      return { managedIds, busy: false };
    } finally {
      this.running = false;
    }
  }
  private matchesYear(
    config: LeavePolicyView,
    person: PolicyPerson,
    year: number,
    asOf: string,
  ) {
    for (let m = 1; m <= 12; m++) {
      const month = `${year}-${String(m).padStart(2, "0")}`;
      if (`${month}-01` <= asOf && policyFor(config, person, month))
        return true;
    }
    return false;
  }
  async recalculate(
    employeeId: string,
    year: number,
    actor?: { accountId: string; employeeId: string | null },
    now = new Date(),
    given?: LeavePolicyView,
    fromMonth?: number,
  ) {
    const today = date(now);
    if (year > Number(today.slice(0, 4)))
      throw new BadRequestException("Chưa thể tính phép cho năm tương lai.");
    const config = given ?? (await this.settings.configuration());
    const oldest = await this.prisma.leavePolicyState.findFirst({
      where: { employeeId, year: { lte: year } },
      select: { year: true },
      orderBy: { year: "asc" },
    });
    if (!oldest && !config.policies.length) return false;
    const person = await this.settings.person(employeeId, year);
    if (!oldest && !this.matchesYear(config, person, year, today)) return false;
    const starts = config.policies
      .filter(
        (p) =>
          p.from.slice(0, 4) <= String(year) &&
          policyFor(
            { policies: [p], monthlyStartDay: config.monthlyStartDay },
            person,
            p.from,
          ),
      )
      .map((p) => Number(p.from.slice(0, 4)));
    // Manual reports iterate the selected range in order. Only the worker
    // needs to reconstruct prior periods on its own.
    const first = actor ? year : Math.min(year, oldest?.year ?? year, ...starts);
    const annual = await this.prisma.leaveType.findUnique({
      where: { code: "annual" },
    });
    if (!annual || annual.status !== "active" || !annual.deductsBalance)
      throw new BadRequestException("Chưa có loại phép năm đang hoạt động.");
    for (let y = first; y <= year; y++) {
      const facts =
        y === year ? person : await this.settings.person(employeeId, y);
      const through = today < `${y}-12-31` ? today : `${y}-12-31`;
      await this.prisma.$transaction(
        (tx) =>
          this.reconcileYear(
            tx,
            employeeId,
            annual.id,
            y,
            through,
            config,
            facts,
            actor,
            y === year ? fromMonth : undefined,
          ),
        {
          timeout: 30000,
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    }
    return true;
  }
  private async requestDays(tx: Prisma.TransactionClient, balances: Balance[]) {
    const ids = [
      ...new Set(
        balances.flatMap((b) =>
          b.transactions.flatMap((t) => (t.requestId ? [t.requestId] : [])),
        ),
      ),
    ];
    const requests = ids.length
      ? await tx.request.findMany({
          where: { id: { in: ids } },
          select: { id: true, payload: true },
        })
      : [];
    return new Map(
      requests.map((r) => [
        r.id,
        ((r.payload ?? {}) as { days?: { date: string; units: number }[] })
          .days ?? [],
      ]),
    );
  }
  private movements(
    b: Balance,
    requests: Map<string, { date: string; units: number }[]>,
    manualOnly = false,
  ): PolicyMovement[] {
    const movements: PolicyMovement[] = [];
    for (const t of b.transactions) {
      if (
        t.field === "pending" ||
        (manualOnly &&
          ["accrual", "carry_over", "expire", "seniority", "policy"].includes(
            t.kind,
          ))
      )
        continue;
      const amount = Number(t.amount);
      if (t.field === "used" && t.requestId) {
        const days =
          requests
            .get(t.requestId)
            ?.filter(
              (d) =>
                typeof d.date === "string" &&
                d.date.startsWith(`${b.year}-`) &&
                Number.isFinite(d.units) &&
                d.units > 0,
            ) ?? [];
        const total = days.reduce((s, d) => s + d.units, 0);
        if (total) {
          for (const day of days)
            movements.push({
              date: day.date,
              category: "used",
              field: t.field,
              ledgerCategory: t.category,
              amount: (amount * day.units) / total,
            });
          continue;
        }
      }
      const month = /^accrual:(\d{4}-\d{2})/.exec(t.sourceKey ?? "")?.[1];
      const effective = t.effectiveDate
        ? date(t.effectiveDate)
        : month
          ? `${month}-01`
          : t.kind === "carry_over"
            ? `${b.year}-01-01`
            : t.kind === "expire" && b.carryOverExpiresAt
              ? new Date(b.carryOverExpiresAt.getTime() + 86400000)
                  .toISOString()
                  .slice(0, 10)
              : date(t.createdAt);
      const category =
        t.field === "used"
          ? "used"
          : t.field === "expired"
            ? "expired"
            : t.field === "carriedOver"
              ? "carryover"
              : t.category === "seniority"
                ? "seniority"
                : t.category === "advance"
                  ? "advance"
                  : "annual";
      movements.push({
        date: effective,
        category,
        amount,
        field: t.field,
        ledgerCategory: t.category,
      });
    }
    if (manualOnly)
      for (const field of ["adjusted", "used"] as const) {
        const recorded = b.transactions
            .filter((t) => t.field === field)
            .reduce((s, t) => s + Number(t.amount), 0),
          delta = Number(b[field]) - recorded;
        if (delta)
          movements.push({
            date: `${b.year}-01-01`,
            category: field === "used" ? "used" : "annual",
            amount: delta,
          });
      }
    return movements;
  }
  private async opening(
    tx: Prisma.TransactionClient,
    employeeId: string,
    typeId: string,
    year: number,
    previous: Balance | null,
    requests: Map<string, { date: string; units: number }[]>,
    person: PolicyPerson,
  ): Promise<PolicyOpening> {
    if (!previous)
      return { annual: 0, seniority: 0, carryover: 0, carryExpiry: null };
    const state = await tx.leavePolicyState.findUnique({
      where: { employeeId_year: { employeeId, year: year - 1 } },
    });
    if (
      state &&
      state.asOf === `${year - 1}-12-31` &&
      state.updatedAt >= previous.updatedAt
    )
      return state.closing as unknown as PolicyOpening;
    const movements = this.movements(previous, requests).map((m) => ({
      date: m.date,
      field:
        m.field ??
        (m.category === "used"
          ? "used"
          : m.category === "expired"
            ? "expired"
            : m.category === "carryover"
              ? "carriedOver"
              : "adjusted"),
      category: m.ledgerCategory,
      amount: m.amount,
    })) as Movement[];
    for (const field of [
      "entitled",
      "carriedOver",
      "adjusted",
      "used",
      "expired",
    ] as const) {
      const delta =
        Number(previous[field]) -
        previous.transactions
          .filter((t) => t.field === field)
          .reduce((s, t) => s + Number(t.amount), 0);
      if (delta)
        movements.push({ date: `${year - 1}-01-01`, field, amount: delta });
    }
    const snapshot = leaveSnapshot(movements, `${year - 1}-12-31`, {
      startDate: person.start,
      endDate: person.end,
    });
    void typeId;
    return {
      annual: round(snapshot.annual.closing + snapshot.advance),
      seniority: snapshot.seniority.closing,
      carryover: snapshot.carryover.closing,
      carryExpiry: previous.carryOverExpiresAt
        ? date(previous.carryOverExpiresAt)
        : null,
    };
  }
  private async initialEntries(
    tx: Prisma.TransactionClient,
    b: Balance,
  ): Promise<Entries> {
    const entries: Entries = {};
    for (const t of b.transactions.filter((t) =>
      ["accrual", "carry_over", "expire", "seniority"].includes(t.kind),
    )) {
      const field = t.field as PolicyAutomaticEntry["field"];
      if (!["entitled", "carriedOver", "expired"].includes(field)) continue;
      const category =
        field === "carriedOver"
          ? "carryover"
          : field === "expired"
            ? "expired"
            : t.kind === "seniority"
              ? "seniority"
              : "annual";
      const month = /^accrual:(\d{4}-\d{2})/.exec(t.sourceKey ?? "")?.[1];
      const effective = t.effectiveDate
        ? date(t.effectiveDate)
        : month
          ? `${month}-01`
          : field === "carriedOver"
            ? `${b.year}-01-01`
            : field === "expired" && b.carryOverExpiresAt
              ? new Date(b.carryOverExpiresAt.getTime() + 86400000)
                  .toISOString()
                  .slice(0, 10)
              : date(t.createdAt);
      entries[`legacy:${t.id}`] = {
        field,
        category,
        date: effective,
        amount: Number(t.amount),
      };
      await tx.leaveBalanceTransaction.update({
        where: { id: t.id },
        data: { category, effectiveDate: new Date(`${effective}T00:00:00Z`) },
      });
    }
    for (const [field, category] of [
      ["entitled", "annual"],
      ["carriedOver", "carryover"],
      ["expired", "expired"],
    ] as const) {
      const sum = b.transactions
          .filter((t) => t.field === field)
          .reduce((s, t) => s + Number(t.amount), 0),
        seed = round(Number(b[field]) - sum);
      if (seed)
        entries[`seed:${field}`] = {
          date: `${b.year}-01-01`,
          field,
          category,
          amount: seed,
        };
    }
    return entries;
  }
  private async reconcileYear(
    tx: Prisma.TransactionClient,
    employeeId: string,
    typeId: string,
    year: number,
    asOf: string,
    config: LeavePolicyView,
    person: PolicyPerson,
    actor?: { accountId: string; employeeId: string | null },
    fromMonth?: number,
  ) {
    await tx.$executeRaw(
      Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`leave-manual:${employeeId}:${year}`}))`,
    );
    const settings = await tx.$queryRaw<{ revision: number }[]>(
      Prisma.sql`SELECT "revision" FROM "LeavePolicySettings" WHERE "id"='default' FOR SHARE`,
    );
    if ((settings[0]?.revision ?? 0) !== config.revision)
      throw new BadRequestException(
        "Cài đặt phép vừa thay đổi, sẽ tính lại ở lượt tiếp theo.",
      );
    const current = await tx.leaveBalance.upsert({
      where: {
        employeeId_leaveTypeId_year: { employeeId, leaveTypeId: typeId, year },
      },
      create: { employeeId, leaveTypeId: typeId, year },
      update: {},
      include: { transactions: true },
    });
    const previous = await tx.leaveBalance.findUnique({
      where: {
        employeeId_leaveTypeId_year: {
          employeeId,
          leaveTypeId: typeId,
          year: year - 1,
        },
      },
      include: { transactions: true },
    });
    const requests = await this.requestDays(tx, [
      current,
      ...(previous ? [previous] : []),
    ]);
    const before = await tx.leavePolicyState.findUnique({
      where: { employeeId_year: { employeeId, year } },
    });
    const old = before
      ? (before.entries as unknown as Entries)
      : await this.initialEntries(tx, current);
    const opening = await this.opening(
      tx,
      employeeId,
      typeId,
      year,
      previous,
      requests,
      person,
    );
    const result = calculatePolicyYear(
      config,
      person,
      year,
      asOf,
      opening,
      this.movements(current, requests, true),
      fromMonth && fromMonth > 1 ? { from: `${year}-${String(fromMonth).padStart(2,"0")}-01`, previous: old } : undefined,
    );
    let writes = 0;
    const post = async (entry: PolicyAutomaticEntry, amount: number) => {
      if (!amount) return;
      const sourceKey = `policy:${year}:${randomUUID()}`;
      await this.balances.post(tx, {
        employeeId,
        leaveTypeId: typeId,
        year,
        field: entry.field as BalanceField,
        amount: round(amount),
        kind: "policy",
        reason: "Tính phép theo cài đặt",
        actorId: actor?.employeeId ?? null,
        sourceKey,
      });
      await tx.leaveBalanceTransaction.updateMany({
        where: { sourceKey, balanceId: current.id },
        data: {
          category: entry.category,
          effectiveDate: new Date(`${entry.date}T00:00:00Z`),
        },
      });
      writes++;
    };
    for (const key of new Set([
      ...Object.keys(old),
      ...Object.keys(result.entries),
    ])) {
      const from = old[key],
        to = result.entries[key];
      if (
        from &&
        to &&
        from.date === to.date &&
        from.category === to.category &&
        from.field === to.field
      )
        await post(to, round(to.amount - from.amount));
      else {
        if (from) await post(from, -from.amount);
        if (to) await post(to, to.amount);
      }
    }
    const data = {
      revision: config.revision,
      asOf,
      entries: result.entries as unknown as Prisma.InputJsonValue,
      closing: result.closing as unknown as Prisma.InputJsonValue,
    };
    const expiry = result.closing.carryExpiry
      ? new Date(`${result.closing.carryExpiry}T00:00:00Z`)
      : null;
    if (
      (current.carryOverExpiresAt?.toISOString() ?? null) !==
      (expiry?.toISOString() ?? null)
    )
      await tx.leaveBalance.update({
        where: { id: current.id },
        data: { carryOverExpiresAt: expiry },
      });
    if (
      !before ||
      writes ||
      JSON.stringify(before.closing) !== JSON.stringify(result.closing) ||
      before.asOf !== asOf ||
      before.revision !== config.revision
    ) {
      await tx.leavePolicyState.upsert({
        where: { employeeId_year: { employeeId, year } },
        create: { employeeId, year, ...data },
        update: data,
      });
    }
    if (writes)
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorAccountId: actor?.accountId,
          actorId: actor?.employeeId ?? undefined,
          action: "leave_policy.accrual",
          entityType: "LeaveBalance",
          entityId: current.id,
          beforeValue: {
            year,
            revision: before?.revision ?? 0,
            entries: old,
          } as unknown as Prisma.InputJsonValue,
          afterValue: {
            year,
            fromMonth: fromMonth ?? 1,
            revision: config.revision,
            entries: result.entries,
            closing: result.closing,
          } as unknown as Prisma.InputJsonValue,
        },
      });
  }
}
