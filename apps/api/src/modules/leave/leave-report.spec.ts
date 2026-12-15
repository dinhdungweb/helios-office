import { createHash } from "node:crypto";
import { LeaveReportService } from "./leave-report.service";
import { leavePeriod, leaveSnapshot, type Movement } from "./leave-report-math";
import { matchesReport, parseReportFilter } from "./leave-report-filter";
import { LeaveReportImportHandler } from "./leave-report-transfer.handler";
const r = (rows: unknown) =>
  createHash("sha256").update(JSON.stringify(rows)).digest("hex");
describe("AT-34 leave report snapshots", () => {
  const movements: Movement[] = [
    { field: "carriedOver", amount: 3, date: "2026-01-01" },
    { field: "entitled", amount: 12, date: "2026-01-01" },
    { field: "used", amount: 2, date: "2026-02-10" },
    { field: "expired", amount: 1, date: "2026-04-01" },
    { field: "used", amount: 1, date: "2026-05-02" },
    { field: "adjusted", amount: 2, date: "2026-06-01", category: "seniority" },
    { field: "adjusted", amount: 1, date: "2026-06-01", category: "advance" },
  ];
  it("preserves ledger totals, carries first and excludes reservations from posted closing", () => {
    const end = leaveSnapshot(
      [...movements, { field: "pending", amount: 4, date: "2026-01-01" }],
      "2026-12-31",
    );
    expect(end.total).toEqual({ total: 17, used: 3, expired: 1, closing: 13 });
    expect(end.advance).toBe(1);
    expect(end.remaining).toBe(14);
    expect(end.carryover).toEqual({
      total: 3,
      used: 2,
      expired: 1,
      closing: 0,
    });
    expect(end.annual.expired).toBe(0);
  });
  it("shows only period usage, expiration and opening plus newly earned days", () => {
    expect(leavePeriod(movements, 2026, 2).total).toEqual({
      total: 15,
      used: 2,
      expired: 0,
      closing: 13,
    });
    expect(leavePeriod(movements, 2026, 4).total).toEqual({
      total: 13,
      used: 0,
      expired: 1,
      closing: 12,
    });
    expect(leavePeriod(movements, 2026, 6).remaining).toBe(14);
    expect(leavePeriod(movements, 2026, 5).annual.used).toBe(1);
    expect(leavePeriod(movements, 2026, 5).carryover.used).toBe(0);
  });
  it("does not introduce future grants or tenure movements without accrual", () => {
    const person = { startDate: "2015-01-01" };
    const input: Movement[] = [
      { field: "entitled", amount: 7, date: "2026-06-01" },
      { field: "adjusted", amount: 3, date: "2026-12-20", category: "annual" },
    ];
    const june = leaveSnapshot(input, "2026-06-30", person),
      nov = leaveSnapshot(input, "2026-11-30", person);
    expect(june).toEqual(nov);
    expect(june.total.total).toBe(7);
    expect(june.seniority.total).toBe(1);
    expect(leaveSnapshot(input, "2026-12-31", person).total.total).toBe(10);
  });
  it("supports reversible dated manual entries without losing signed totals", () => {
    const input: Movement[] = [
      { field: "adjusted", amount: 5, date: "2026-01-03", category: "annual" },
      { field: "adjusted", amount: -5, date: "2026-01-03", category: "annual" },
      { field: "adjusted", amount: 2, date: "2026-02-03", category: "annual" },
    ];
    expect(leavePeriod(input, 2026, 1).remaining).toBe(0);
    expect(leavePeriod(input, 2026, 2).remaining).toBe(2);
  });
});
describe("AT-34 filtered reports", () => {
  const row = {
    code: "QA-01",
    fullName: "Nguyễn Thị A",
    departmentId: "d1",
    annual: { closing: 2 },
    remaining: 3,
  };
  it("combines AND within groups and OR across groups", () => {
    expect(
      matchesReport(
        row,
        parseReportFilter(
          '[[{"field":"departmentId","op":"in","value":["d2"]}],[{"field":"fullName","op":"contains","value":"nguyen"},{"field":"annual.closing","op":"gte","value":"2"}]]',
        ),
        "2026-12-05",
      ),
    ).toBe(true);
    expect(
      matchesReport(
        row,
        [
          [
            { field: "departmentId", op: "in", value: ["d2"] },
            { field: "remaining", op: "eq", value: "3" },
          ],
        ],
        "2026-12-05",
      ),
    ).toBe(false);
  });
  it("rejects arbitrary/prototype fields and malformed values before querying", () => {
    for (const raw of [
      '[[{"field":"__proto__","op":"eq"}]]',
      '[[{"field":"fullName","op":"drop"}]]',
      '[[{"field":"fullName","op":"eq","value":{}}]]',
    ])
      expect(() => parseReportFilter(raw)).toThrow();
    expect(
      matchesReport(
        row,
        [[], [{ field: "departmentId", op: "in", value: [] }]],
        "2026-12-05",
      ),
    ).toBe(true);
  });
});
function setup() {
  const tx = {
    $executeRaw: jest.fn(),
    leaveManualEntry: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn(async ({ data }) => data),
      update: jest.fn(async ({ data }) => data),
    },
    leaveType: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ id: "annual", deductsBalance: true }),
    },
    leaveBalanceTransaction: {
      updateMany: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    auditLog: { create: jest.fn() },
  };
  const prisma = {
    $transaction: jest.fn((fn) => fn(tx)),
    leaveManualEntry: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const scopes = {
    resolve: jest.fn().mockResolvedValue({ level: "department" }),
    assertEmployeeInScope: jest.fn(),
  };
  const balances = { post: jest.fn().mockResolvedValue(true) };
  const service = new LeaveReportService(
    prisma as never,
    scopes as never,
    balances as never,
    { contextFields: () => ({}) } as never,
  );
  return { service, prisma, tx, scopes, balances };
}
describe("AT-34 scoped manual edits", () => {
  const user = { account: { id: "admin", employeeId: "hr" } } as never;
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-05T10:00:00Z"));
  });
  afterEach(() => jest.useRealTimers());
  it("checks scope before opening or mutating another employee", async () => {
    const { service, scopes, prisma } = setup();
    scopes.assertEmployeeInScope.mockRejectedValue(new Error("scope"));
    await expect(
      service.save(user, "outside", { year: 2026, revision: r([]), rows: [] }),
    ).rejects.toThrow("scope");
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(scopes.resolve).toHaveBeenCalledWith(user, [
      "permission.leave.manage",
    ]);
  });
  it("rejects stale or foreign row ids before any ledger write", async () => {
    const { service, tx, balances } = setup();
    await expect(
      service.saveWithin(
        tx as never,
        "qa",
        { year: 2026, revision: "stale", rows: [] },
        "hr",
        "admin",
      ),
    ).rejects.toThrow("đã thay đổi");
    await expect(
      service.saveWithin(
        tx as never,
        "qa",
        {
          year: 2026,
          revision: r([]),
          rows: [
            {
              id: "foreign",
              date: "2026-12-05",
              category: "annual",
              amount: 1,
              note: "QA",
            },
          ],
        },
        "hr",
        "admin",
      ),
    ).rejects.toThrow("không hợp lệ");
    expect(balances.post).not.toHaveBeenCalled();
  });
  it("persists a future row without granting days ahead of its date", async () => {
    const { service, tx, balances } = setup();
    await service.saveWithin(
      tx as never,
      "qa",
      {
        year: 2026,
        revision: r([]),
        rows: [
          { date: "2026-12-20", category: "annual", amount: 2, note: "QA" },
        ],
      },
      "hr",
      "admin",
    );
    expect(balances.post).not.toHaveBeenCalled();
    expect(tx.leaveManualEntry.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ appliedAmount: 0, amount: 2 }),
    });
    expect(tx.auditLog.create).toHaveBeenCalled();
  });
  it("posts dated changes and reverses removed rows in the same audited transaction", async () => {
    const { service, tx, balances } = setup();
    const before = [
      {
        id: "old",
        employeeId: "qa",
        year: 2026,
        effectiveDate: new Date("2026-12-01Z"),
        category: "annual",
        amount: 5,
        appliedAmount: 5,
        note: "QA",
      },
    ];
    tx.leaveManualEntry.findMany.mockResolvedValue(before as never);
    await service.saveWithin(
      tx as never,
      "qa",
      { year: 2026, revision: r(before), rows: [] },
      "hr",
      "admin",
    );
    expect(balances.post).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({
        amount: -5,
        field: "adjusted",
        employeeId: "qa",
      }),
    );
    expect(tx.leaveBalanceTransaction.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { category: "annual", effectiveDate: new Date("2026-12-01Z") },
      }),
    );
    expect(tx.leaveManualEntry.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          deletedAt: expect.any(Date),
          appliedAmount: 0,
        }),
      }),
    );
  });
  it("does not rewrite the ledger for note-only edits", async () => {
    const { service, tx, balances } = setup();
    const before = [
      {
        id: "old",
        employeeId: "qa",
        year: 2026,
        effectiveDate: new Date("2026-12-01Z"),
        category: "annual",
        amount: 5,
        appliedAmount: 5,
        note: "QA",
      },
    ];
    tx.leaveManualEntry.findMany.mockResolvedValue(before as never);
    await service.saveWithin(
      tx as never,
      "qa",
      {
        year: 2026,
        revision: r(before),
        rows: [
          {
            id: "old",
            date: "2026-12-01",
            category: "annual",
            amount: 5,
            note: "new",
          },
        ],
      },
      "hr",
      "admin",
    );
    expect(balances.post).not.toHaveBeenCalled();
    expect(tx.leaveManualEntry.update).toHaveBeenCalledWith({
      where: { id: "old" },
      data: expect.objectContaining({ note: "new", appliedAmount: 5 }),
    });
  });
});
describe("AT-34 Excel validation", () => {
  it("accepts mapped Vietnamese dates, enforces scope and flags duplicate entries", async () => {
    const prisma = {
      employee: {
        findMany: jest.fn().mockResolvedValue([{ id: "qa", code: "QA" }]),
      },
    };
    const scopes = {
      employeeWhere: jest.fn().mockReturnValue({ departmentId: "allowed" }),
    };
    const handler = new LeaveReportImportHandler(
      prisma as never,
      scopes as never,
      {} as never,
      {} as never,
    );
    const result = await handler.validate(
      [
        { row: 2, values: { code: "QA", date: "05/12/2026", annual: 2 } },
        { row: 3, values: { code: "QA", date: "05/12/2026", annual: 3 } },
        {
          row: 4,
          values: { code: "outside", date: "2026-02-30", annual: 1000 },
        },
      ],
      { scope: { level: "department" } } as never,
    );
    expect(result[0].data).toMatchObject({
      employeeId: "qa",
      date: "2026-12-05",
      entries: [{ category: "annual", amount: 2 }],
    });
    expect(result[1].errors?.[0].message).toMatch(/Trùng/);
    expect(result[2].errors).toHaveLength(3);
    expect(prisma.employee.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { departmentId: "allowed" },
            { code: { in: ["QA", "outside"] } },
          ],
        },
      }),
    );
  });
});

describe("AT-34 historical report scope", () => {
  it("keeps explicit dated manual activity inside the employee scope", async () => {
    const prisma = {
      employee: { findMany: jest.fn().mockResolvedValue([]) },
      leaveBalance: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const scopes = {
      employeeWhere: jest.fn().mockReturnValue({ departmentId: "allowed" }),
    };
    const service = new LeaveReportService(
      prisma as never,
      scopes as never,
      {} as never,
      {} as never,
    );
    await service.load({ year: 2026, month: 1 }, {
      level: "department",
    } as never);
    expect(prisma.employee.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { departmentId: "allowed" },
            expect.objectContaining({
              OR: expect.arrayContaining([
                {
                  leaveManualEntries: {
                    some: {
                      year: 2026,
                      deletedAt: null,
                      effectiveDate: { lte: new Date("2026-01-31T23:59:59Z") },
                    },
                  },
                },
              ]),
            }),
          ],
        },
      }),
    );
  });
});
