import { LeavePolicyAccrualService } from "./leave-policy-accrual.service";
import {
  defaultLeavePolicy,
  type LeavePolicyView,
  type PolicyPerson,
} from "./leave-policy.types";

describe("AT-35 policy reconciliation ledger", () => {
  it("is idempotent, supports A→B→A policy changes, and preserves manual grants/usage/reservations", async () => {
    const initialTransactions = [
      ...[10, 11, 12].map((m) => ({
        id: `old-${m}`,
        field: "entitled",
        kind: "accrual",
        amount: 1,
        sourceKey: `accrual:2026-${m}`,
        category: null,
        effectiveDate: null,
        requestId: null,
        createdAt: new Date(`2026-${m}-01Z`),
      })),
      {
        id: "manual",
        field: "adjusted",
        kind: "adjust",
        amount: 2,
        sourceKey: "manual",
        category: "annual",
        effectiveDate: new Date("2026-11-15Z"),
        requestId: null,
        createdAt: new Date("2026-11-15Z"),
      },
      {
        id: "used",
        field: "used",
        kind: "use",
        amount: 0.5,
        sourceKey: null,
        category: null,
        effectiveDate: null,
        requestId: "request",
        createdAt: new Date("2026-11-20Z"),
      },
      {
        id: "pending",
        field: "pending",
        kind: "reserve",
        amount: 1,
        sourceKey: null,
        category: null,
        effectiveDate: null,
        requestId: "pending",
        createdAt: new Date("2026-12-05Z"),
      },
    ];
    const balance = {
      id: "balance",
      employeeId: "qa",
      leaveTypeId: "annual",
      year: 2026,
      entitled: 3,
      carriedOver: 0,
      adjusted: 2,
      used: 0.5,
      pending: 1,
      expired: 0,
      carryOverExpiresAt: null as Date | null,
      updatedAt: new Date("2026-12-05Z"),
      transactions: initialTransactions,
    };
    type State = {
      employeeId: string;
      year: number;
      revision: number;
      asOf: string;
      entries: unknown;
      closing: unknown;
      updatedAt: Date;
    };
    let state: State | null = null;
    const config: LeavePolicyView = {
      revision: 1,
      monthlyStartDay: 1,
      policies: [
        {
          ...defaultLeavePolicy("qa", "2026-12"),
          annualDays: 24,
          employees: ["qa"],
          seniorityEnabled: false,
        },
      ],
    };
    const person: PolicyPerson = {
      id: "qa",
      start: "2026-10-01",
      official: null,
      end: null,
      departmentIds: ["team"],
      positionId: null,
      titleId: null,
      levelId: null,
      contracts: [],
      leaves: [],
      attendance: [],
      employment: [],
      hasTermination: false,
    };
    const tx = {
      $executeRaw: jest.fn(),
      $queryRaw: jest.fn(async () => [{ revision: config.revision }]),
      leaveBalance: {
        upsert: jest.fn(async () => balance),
        findUnique: jest.fn(
          async ({
            where,
          }: {
            where: { employeeId_leaveTypeId_year: { year: number } };
          }) =>
            where.employeeId_leaveTypeId_year.year === 2026 ? balance : null,
        ),
        update: jest.fn(
          async ({ data }: { data: { carryOverExpiresAt: Date | null } }) => {
            balance.carryOverExpiresAt = data.carryOverExpiresAt;
            return balance;
          },
        ),
      },
      leavePolicyState: {
        findFirst: jest.fn(async () => (state ? { year: 2026 } : null)),
        findUnique: jest.fn(
          async ({
            where,
          }: {
            where: { employeeId_year: { year: number } };
          }) => (where.employeeId_year.year === 2026 ? state : null),
        ),
        upsert: jest.fn(async ({ create }: { create: State }) => {
          state = { ...create, updatedAt: new Date() };
          return state;
        }),
      },
      leaveBalanceTransaction: {
        update: jest.fn(
          async ({
            where,
            data,
          }: {
            where: { id: string };
            data: { category: string; effectiveDate: Date };
          }) =>
            Object.assign(
              balance.transactions.find((t) => t.id === where.id)!,
              data,
            ),
        ),
        updateMany: jest.fn(
          async ({
            where,
            data,
          }: {
            where: { sourceKey: string };
            data: { category: string; effectiveDate: Date };
          }) => {
            balance.transactions
              .filter((t) => t.sourceKey === where.sourceKey)
              .forEach((t) => Object.assign(t, data));
          },
        ),
      },
      request: {
        findMany: jest.fn(async () => [
          {
            id: "request",
            payload: { days: [{ date: "2026-11-20", units: 0.5 }] },
          },
        ]),
      },
      auditLog: { create: jest.fn() },
      leaveType: {
        findUnique: jest.fn(async () => ({
          id: "annual",
          status: "active",
          deductsBalance: true,
        })),
      },
    };
    const prisma = {
      ...tx,
      $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    };
    const post = jest.fn(
      async (
        _tx: unknown,
        e: {
          field: keyof Pick<
            typeof balance,
            "entitled" | "carriedOver" | "adjusted" | "expired"
          >;
          amount: number;
          kind: string;
          sourceKey: string;
        },
      ) => {
        balance[e.field] += e.amount;
        balance.transactions.push({
          id: `new-${balance.transactions.length}`,
          field: e.field,
          kind: e.kind,
          amount: e.amount,
          sourceKey: e.sourceKey,
          category: null,
          effectiveDate: null,
          requestId: null,
          createdAt: new Date(),
        });
        return true;
      },
    );
    const settings = {
      configuration: async () => config,
      person: async () => person,
    };
    const service = new LeavePolicyAccrualService(
      prisma as never,
      settings as never,
      { post } as never,
      { contextFields: () => ({}) } as never,
    );
    const now = new Date("2026-12-06T01:00:00Z"),
      available = () =>
        Math.round(
          (balance.entitled +
            balance.adjusted +
            balance.carriedOver -
            balance.used -
            balance.pending -
            balance.expired) *
            100,
        ) / 100;
    await expect(service.recalculate("qa", 2026, undefined, now)).resolves.toBe(
      true,
    );
    expect(balance.entitled).toBe(4);
    expect(available()).toBe(4.5);
    const count = post.mock.calls.length;
    await service.recalculate("qa", 2026, undefined, now);
    expect(post).toHaveBeenCalledTimes(count);
    config.revision++;
    config.policies[0].annualDays = 12;
    await service.recalculate("qa", 2026, undefined, now);
    expect(balance.entitled).toBe(3);
    expect(available()).toBe(3.5);
    config.revision++;
    config.policies[0].annualDays = 24;
    await service.recalculate("qa", 2026, undefined, now);
    expect(balance.entitled).toBe(4);
    config.revision++;
    config.policies = [];
    await service.recalculate("qa", 2026, undefined, now);
    expect(balance.entitled).toBe(3);
    expect(balance.adjusted).toBe(2);
    expect(balance.used).toBe(0.5);
    expect(balance.pending).toBe(1);
    expect(balance.transactions.find((t) => t.id === "manual")?.amount).toBe(2);
    expect(tx.auditLog.create).toHaveBeenCalled();
  });
});
