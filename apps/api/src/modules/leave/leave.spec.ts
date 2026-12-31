import { BadRequestException } from "@nestjs/common";
import type { Request } from "@prisma/client";
import { RequestTypeRegistry } from "../approvals/engine/request-types";
import { LeaveBalancesService, totalsOf } from "./leave-balances.service";
import { LeaveRequestHandler } from "./leave-request.handler";
import type { LeaveDayShift } from "./leave-rules";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely typed in-memory test double
type Row = Record<string, any>;

const office: LeaveDayShift = { startMinute: 480, endMinute: 1020, breakStartMinute: 720, breakEndMinute: 780, requiredMinutes: 480, workUnits: 1, flexible: false };
const weekdays = (date: string) => ([0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay()) ? null : office);

const noRules = {
  requiresDocument: false, minDaysBefore: null, maxDaysWeek: null, maxDaysMonth: null, maxDaysQuarter: null, maxDaysYear: null,
  departmentIds: [], positionIds: [], accountIds: [], requireAnnualUsed: false, annualUsedThreshold: null
};
const annual = { ...noRules, id: "lt-annual", code: "annual", name: "Nghỉ phép năm", status: "active", paid: true, deductsBalance: true, minUnit: "half_day", maxDaysPerRequest: null, allowDuringProbation: false };
const marriage = { ...noRules, id: "lt-marriage", code: "marriage", name: "Nghỉ kết hôn", status: "active", paid: true, deductsBalance: false, minUnit: "day", maxDaysPerRequest: 3, allowDuringProbation: true };

// In-memory ledger plus the few other tables the leave code reads.
function fakeDb() {
  let seq = 0;
  const db = {
    balances: [] as Row[],
    transactions: [] as Row[],
    requests: [] as Row[],
    periods: [] as Row[],
    adjustments: [] as Row[],
    rules: null as Row | null,
    employees: [{ id: "staff", startDate: new Date("2023-01-02T00:00:00Z"), endDate: null, officialStartDate: new Date("2023-03-01T00:00:00Z"), status: "active" }] as Row[]
  };
  const key = (where: Row) => where.employeeId_leaveTypeId_year;
  const findBalance = (where: Row) => db.balances.find((row) => row.employeeId === key(where).employeeId && row.leaveTypeId === key(where).leaveTypeId && row.year === key(where).year);
  const client: Row = {
    leaveType: {
      findUnique: async ({ where }: Row) => [annual, marriage].find((item) => item.code === where.code || item.id === where.id) ?? null,
      findUniqueOrThrow: async ({ where }: Row) => [annual, marriage].find((item) => item.code === where.code)!,
      findMany: async () => [annual]
    },
    leaveBalance: {
      upsert: async ({ where, create }: Row) => {
        const existing = findBalance(where);
        if (existing) return existing;
        const row = { id: `bal-${++seq}`, entitled: 0, carriedOver: 0, adjusted: 0, used: 0, pending: 0, expired: 0, carryOverExpiresAt: null, ...create };
        db.balances.push(row);
        return row;
      },
      findUnique: async ({ where }: Row) => findBalance(where) ?? null,
      findMany: async ({ where }: Row) => db.balances.filter((row) => (!where.leaveTypeId || row.leaveTypeId === where.leaveTypeId) && (!where.year?.in || where.year.in.includes(row.year))),
      update: async ({ where, data }: Row) => {
        const row = where.id ? db.balances.find((item) => item.id === where.id)! : findBalance(where)!;
        for (const [field, value] of Object.entries(data)) row[field] = value && typeof value === "object" && "increment" in (value as Row) ? row[field] + (value as Row).increment : value;
        return row;
      }
    },
    leaveBalanceTransaction: {
      findUnique: async ({ where }: Row) => db.transactions.find((row) => row.balanceId === where.balanceId_sourceKey.balanceId && row.sourceKey === where.balanceId_sourceKey.sourceKey) ?? null,
      create: async ({ data }: Row) => db.transactions.push({ id: `tx-${++seq}`, ...data }),
      findMany: async ({ where }: Row) =>
        db.transactions
          .filter((row) => row.requestId === where.requestId && row.field === where.field)
          .map((row) => ({ amount: row.amount, balance: db.balances.find((item) => item.id === row.balanceId) }))
    },
    request: { findMany: async () => db.requests },
    adminSetting: { findUnique: async () => ({ payload: db.rules }) },
    attendancePolicy: { findUnique: async () => ({ timezone: "Asia/Ho_Chi_Minh" }) },
    attendanceAdjustment: {
      createMany: async ({ data }: Row) => data.forEach((row: Row) => db.adjustments.push({ revokedAt: null, ...row })),
      updateMany: async ({ where, data }: Row) => {
        const rows = db.adjustments.filter((row) => row.sourceRequestId === where.sourceRequestId && row.revokedAt === null);
        rows.forEach((row) => Object.assign(row, data));
        return { count: rows.length };
      }
    },
    attendancePeriod: { findMany: async ({ where }: Row) => db.periods.filter((row) => where.month.in.includes(row.month) && row.status === "locked") },
    employee: {
      findUnique: async ({ where }: Row) => db.employees.find((row) => row.id === where.id) ?? null,
      findMany: async () => db.employees
    }
  };
  client.$transaction = async (run: (tx: Row) => unknown) => run(client);
  return { client, db };
}

function setup() {
  const { client, db } = fakeDb();
  const balances = new LeaveBalancesService(client as never, { contextFields: () => ({}) } as never, {} as never);
  const schedule = { load: jest.fn().mockResolvedValue(Object.assign((date: string) => weekdays(date), { freeReason: (date: string) => weekdays(date) ? null : date === "2026-12-05" ? "unassigned" : "day_off" })) };
  const recalc = { request: jest.fn() };
  const handler = new LeaveRequestHandler(new RequestTypeRegistry(), balances, schedule as never, recalc as never);
  const deferred: Array<{ label: string; run: () => Promise<unknown> }> = [];
  const context = { tx: client as never, requesterId: "staff", actorId: "staff", defer: (label: string, run: () => Promise<unknown>) => deferred.push({ label, run }) };
  const give = (days: number, year = 2026) => balances.post(client as never, { employeeId: "staff", leaveTypeId: annual.id, year, field: "entitled", amount: days, kind: "accrual" });
  const balance = (year = 2026) => totalsOf(db.balances.find((row) => row.year === year) as never);
  const asRequest = (payload: unknown, overrides: Row = {}) => ({ id: "req-1", code: "NP-2026-000001", requesterId: "staff", payload, ...overrides }) as Request;
  return { client, db, balances, handler, context, give, balance, asRequest, recalc, deferred };
}

const range = (fromDate: string, toDate = fromDate, extra: Row = {}) => ({ fromDate, toDate, ...extra });

describe("LV-40 leave settings", () => {
  const weekend = range("2026-12-04", "2026-12-07");
  const prepare = async (leave: Row, input: Row) => {
    const { db, handler, context, give } = setup();
    db.rules = { leave };
    await give(10);
    return (await handler.prepare({ leaveTypeCode: "annual", ...input }, context)).payload;
  };

  it("retains an explicit half-day on a free date, with no reserved leave or payroll adjustment", async () => {
    const { handler, db, context, asRequest, deferred } = setup();
    const day = "2026-12-05";
    const input = { leaveTypeCode: "annual", ranges: [range(day, day, { fromHalf: "second", toHalf: "second" })] };
    const { payload, summary } = await handler.prepare(input, context);
    expect(summary).toMatchObject({ quantity: 0, fromDate: new Date(day), toDate: new Date(day) });
    expect(payload.days).toEqual([{ date: day, half: "second", minutes: 0, units: 0 }]);
    expect(payload.ranges[0]).toMatchObject(input.ranges[0]);
    await handler.onSubmitted(asRequest(payload), context);
    await handler.onApproved(asRequest(payload), context);
    expect(db.transactions).toHaveLength(0);
    expect(db.adjustments).toHaveLength(0);
    expect(deferred).toHaveLength(1);
    expect((await prepare({ actualDays: true }, input)).days[0].units).toBe(0.5);
  });

  it("rechecks free-day restrictions and the schedule before accepting zero-unit leave", async () => {
    const { handler, db, context, asRequest, give } = setup();
    const d = "2026-12-06";
    const selection = range(d, d, { fromHalf: "first", toHalf: "first" });
    const input = { leaveTypeCode: "annual", ranges: [selection] };
    await give(1);
    const { payload } = await handler.prepare(input, context);
    await expect(handler.prepare({ ...input, ranges: [selection, selection] }, context)).rejects.toThrow("trùng");
    db.rules = { leave: { blockDayOff: true } };
    await expect(handler.onSubmitted(asRequest(payload), context)).rejects.toThrow("ngày nghỉ tuần");
    await expect(handler.onApproved(asRequest(payload), context)).rejects.toThrow("ngày nghỉ tuần");
    db.rules = { leave: { actualDays: true } };
    await expect(handler.onApproved(asRequest(payload), context)).rejects.toThrow("Lịch ca đã thay đổi");
    expect(db.adjustments).toHaveLength(0);
    await expect(prepare({}, { ...input, leaveTypeCode: "marriage" })).rejects.toThrow("chỉ nghỉ cả ngày");
    await expect(prepare({ blockUnassigned: true }, { ranges: [range("2026-12-05", "2026-12-05", { fromHalf: "second", toHalf: "second" })] })).rejects.toThrow("chưa phân ca");
  });

  it("counts calendar days, and marks the timesheet so days without a shift count", async () => {
    const { db, handler, context, give, asRequest } = setup();
    db.rules = { leave: { actualDays: true } };
    await give(10);
    const { payload, summary } = await handler.prepare({ leaveTypeCode: "annual", ranges: [weekend] }, context);
    expect(summary.quantity).toBe(4);
    expect(payload.days.map(({ date, units }) => [date, units])).toEqual([["2026-12-04", 1], ["2026-12-05", 1], ["2026-12-06", 1], ["2026-12-07", 1]]);
    await handler.onApproved(asRequest(payload), context);
    expect(db.adjustments).toHaveLength(4);
    expect(db.adjustments[1]).toMatchObject({ workUnits: 1, before: { actualDay: true } });
  });

  it("refuses days without a shift or days off, whichever is switched on", async () => {
    await expect(prepare({ blockUnassigned: true }, { ranges: [weekend] })).rejects.toThrow("Ngày 05/12/2026 là ngày chưa phân ca");
    await expect(prepare({ blockDayOff: true }, { ranges: [weekend] })).rejects.toThrow("Ngày 06/12/2026 là ngày nghỉ tuần");
    // Either block also switches off counting calendar days.
    expect((await prepare({ blockDayOff: true, actualDays: true }, { ranges: [range("2026-12-04", "2026-12-05")] })).days).toHaveLength(1);
  });

  it("takes hours only when the setting allows it", async () => {
    const hours = { ranges: [range("2026-12-04", "2026-12-04", { fromTime: "08:00", toTime: "10:00" })] };
    await expect(prepare({}, hours)).rejects.toThrow("chưa cho phép xin nghỉ theo giờ");
    expect((await prepare({ hourly: true }, hours)).days[0]).toMatchObject({ units: 0.25, minutes: 120 });
    await expect(prepare({ hourly: true }, { ...hours, leaveTypeCode: "marriage" })).rejects.toThrow();
  });

  it("keeps how a long leave is shown with the request", async () => {
    expect(await prepare({}, { ranges: [weekend] })).not.toHaveProperty("wholeRanges");
    expect(await prepare({ splitDays: false }, { ranges: [weekend] })).toMatchObject({ wholeRanges: true });
  });
});

describe("LeaveRequestHandler", () => {
  it("prepares a request: days by shift, summary and normalised payload", async () => {
    const { handler, context, give } = setup();
    await give(5);

    const { payload, summary } = await handler.prepare({ leaveTypeCode: "annual", ranges: [range("2026-12-04", "2026-12-07")], reason: " Về quê " }, context);

    expect(summary).toMatchObject({ title: "Nghỉ phép năm", subType: "annual", quantity: 2, unit: "day" });
    expect(payload.days.map((day) => day.date)).toEqual(["2026-12-04", "2026-12-07"]);
    expect(payload.reason).toBe("Về quê");
  });

  it("preserves formatted descriptions while keeping plain text compatible", async () => {
    const { handler, context, give } = setup();
    await give(5);
    const input = { leaveTypeCode: "annual", ranges: [range("2026-12-04")], reason: "**Mô tả**" };

    const plain = await handler.prepare(input, context);
    expect(plain.payload).not.toHaveProperty("descriptionFormat");

    const formatted = await handler.prepare({ ...input, descriptionFormat: "markdown" }, context);
    expect(formatted.payload).toMatchObject({ descriptionFormat: "markdown", reason: input.reason });
  });

  it.each<[string, Row, string]>([
    ["an unknown type", { leaveTypeCode: "nope", ranges: [range("2026-12-01")] }, "không tồn tại"],
    ["no working day", { leaveTypeCode: "annual", ranges: [range("2026-12-05", "2026-12-06")] }, "không có ngày làm việc"],
    ["too many days for the type", { leaveTypeCode: "marriage", ranges: [range("2026-12-01", "2026-12-04")] }, "tối đa 3 ngày"],
    ["a malformed payload", { leaveTypeCode: "annual", ranges: [] }, "chưa hợp lệ"]
  ])("refuses %s", async (_name, raw, message) => {
    const { handler, context, give } = setup();
    await give(10);
    await expect(handler.prepare(raw, context)).rejects.toThrow(message);
  });

  it("refuses more days than the balance has", async () => {
    const { handler, context, give } = setup();
    await give(1);
    await expect(handler.prepare({ leaveTypeCode: "annual", ranges: [range("2026-12-01", "2026-12-02")] }, context)).rejects.toThrow("còn 1 ngày, đơn cần 2 ngày");
  });

  it("does not check the balance of types that do not use one", async () => {
    const { handler, context } = setup();
    await expect(handler.prepare({ leaveTypeCode: "marriage", ranges: [range("2026-12-01", "2026-12-03")] }, context)).resolves.toBeTruthy();
  });

  it("refuses annual leave during probation", async () => {
    const { handler, context, give, db } = setup();
    await give(5);
    db.employees[0].officialStartDate = new Date("2027-01-01T00:00:00Z");
    await expect(handler.prepare({ leaveTypeCode: "annual", ranges: [range("2026-12-01")] }, context)).rejects.toThrow("thử việc");
  });

  it("refuses dates in a locked attendance month", async () => {
    const { handler, context, give, db } = setup();
    await give(5);
    db.periods.push({ month: "2026-12", status: "locked" });
    await expect(handler.prepare({ leaveTypeCode: "annual", ranges: [range("2026-12-01")] }, context)).rejects.toThrow("đã chốt");
  });

  it("refuses a day another leave request already covers, but allows the other half", async () => {
    const { handler, context, give, db } = setup();
    await give(5);
    db.requests.push({ code: "NP-2026-000009", payload: { days: [{ date: "2026-12-01", minutes: 240, units: 0.5 }] } });

    await expect(handler.prepare({ leaveTypeCode: "annual", ranges: [range("2026-12-01")] }, context)).rejects.toThrow("NP-2026-000009");
    await expect(handler.prepare({ leaveTypeCode: "annual", ranges: [range("2026-12-01", "2026-12-01", { fromHalf: "second", toHalf: "second" })] }, context)).resolves.toBeTruthy();
  });

  it("preserves the selected half and rejects a second request for the same half", async () => {
    const { handler, context, give, db } = setup();
    await give(5);
    const date = "2026-12-01";
    const first = { fromDate: date, toDate: date, fromHalf: "first", toHalf: "first" };
    const second = { ...first, fromHalf: "second", toHalf: "second" };
    const { payload } = await handler.prepare({ leaveTypeCode: "annual", ranges: [first] }, context);
    expect(payload.ranges[0]).toMatchObject(first);
    expect(payload.days[0]).toMatchObject({ units: 0.5, half: "first", window: { start: 480, end: 720 } });
    db.requests.push({ code: "NP-2026-000004", payload });

    await expect(handler.prepare({ leaveTypeCode: "annual", ranges: [first] }, context)).rejects.toThrow("NP-2026-000004");
    await expect(handler.prepare({ leaveTypeCode: "annual", ranges: [second] }, context)).resolves.toMatchObject({ summary: { quantity: 0.5 } });
  });

  it("reserves on submit, moves to used on approval, refunds when HR cancels", async () => {
    const { handler, context, give, balance, asRequest } = setup();
    await give(5);
    const { payload } = await handler.prepare({ leaveTypeCode: "annual", ranges: [range("2026-12-01", "2026-12-02")] }, context);
    const request = asRequest(payload);

    await handler.onSubmitted(request, context);
    expect(balance()).toMatchObject({ entitled: 5, pending: 2, used: 0 });

    await handler.onApproved(request, context);
    expect(balance()).toMatchObject({ pending: 0, used: 2 });

    await handler.onCancelledAfterApproval(request, context);
    expect(balance()).toMatchObject({ pending: 0, used: 0 });
  });

  it("checks the rules of the type again when a draft is sent", async () => {
    const { client, db, handler, context, asRequest } = setup();
    const files = { count: jest.fn().mockResolvedValue(0) };
    Object.assign(client, { storedFile: files, $executeRaw: jest.fn(), approvalAction: { findFirst: async () => null } });
    Object.assign(marriage, { maxDaysYear: 3, requiresDocument: true });
    try {
      const { payload } = await handler.prepare({ leaveTypeCode: "marriage", ranges: [range("2026-12-01", "2026-12-02")] }, context);
      await expect(handler.onSubmitted(asRequest(payload), context)).rejects.toThrow("bắt buộc đính kèm file");
      files.count.mockResolvedValue(1);
      await handler.onSubmitted(asRequest(payload), context);
      db.requests.push({ code: "NP-2026-000008", payload: { days: [{ date: "2026-11-02", minutes: 480, units: 2 }] } });
      await expect(handler.onSubmitted(asRequest(payload), context)).rejects.toThrow("3 ngày/năm");
    } finally {
      Object.assign(marriage, noRules);
    }
  });

  it("releases the reservation when the request is withdrawn", async () => {
    const { handler, context, give, balance, asRequest } = setup();
    await give(5);
    const { payload } = await handler.prepare({ leaveTypeCode: "annual", ranges: [range("2026-12-01")] }, context);
    const request = asRequest(payload);

    await handler.onSubmitted(request, context);
    await handler.onWithdrawn(request, context);
    await handler.onWithdrawn(request, context);
    expect(balance()).toMatchObject({ pending: 0, used: 0 });
  });

  it("charges each year's balance for a request over New Year", async () => {
    const { handler, context, give, balance, asRequest } = setup();
    await give(5, 2026);
    await give(5, 2027);
    const { payload } = await handler.prepare({ leaveTypeCode: "annual", ranges: [range("2026-12-31", "2027-01-01")] }, context);

    await handler.onSubmitted(asRequest(payload), context);
    expect(balance(2026).pending).toBe(1);
    expect(balance(2027).pending).toBe(1);
  });

  it("exposes leave fields to workflow conditions", async () => {
    const { handler, context, give, asRequest } = setup();
    await give(5);
    const { payload } = await handler.prepare({ leaveTypeCode: "annual", ranges: [range("2026-12-01", "2026-12-03")] }, context);
    expect(handler.conditionRecord(asRequest(payload))).toEqual({ total_days: 3, leave_type: "annual", paid: true, deducts_balance: true });
    expect(handler.affectedDates(asRequest(payload))).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
  });
});

describe("LeaveRequestHandler on the timesheet (AT-22)", () => {
  it("writes the selected second half using the shift's actual hours", async () => {
    const { handler, context, give, asRequest, db } = setup();
    await give(5);
    const { payload } = await handler.prepare({
      leaveTypeCode: "annual",
      ranges: [{ fromDate: "2026-12-01", toDate: "2026-12-01", fromHalf: "second", toHalf: "second" }]
    }, context);
    const request = asRequest(payload);
    await handler.onSubmitted(request, context);
    await handler.onApproved(request, context);
    expect(db.adjustments[0]).toMatchObject({
      workUnits: 0.5,
      checkIn: new Date("2026-12-01T06:00:00.000Z"),
      checkOut: new Date("2026-12-01T10:00:00.000Z")
    });
  });

  it("writes one leave adjustment per day on approval and recalculates after commit", async () => {
    const { handler, context, give, asRequest, db, recalc, deferred } = setup();
    db.rules = { leave: { hourly: true } };
    await give(5);
    const { payload } = await handler.prepare(
      { leaveTypeCode: "annual", ranges: [range("2026-12-01", "2026-12-02", { fromTime: "13:00" })] },
      context
    );
    const request = asRequest(payload);
    await handler.onSubmitted(request, context);
    await handler.onApproved(request, context);

    expect(db.adjustments.map((row) => [row.workDate.toISOString().slice(0, 10), row.type, row.workUnits, row.paid, row.sourceRequestId])).toEqual([
      ["2026-12-01", "leave", 0.5, true, "req-1"],
      ["2026-12-02", "leave", 1, true, "req-1"]
    ]);
    // The afternoon off on the first day keeps its window (13:00 Vietnam = 06:00 UTC); the full day has none.
    expect(db.adjustments[0].checkIn.toISOString()).toBe("2026-12-01T06:00:00.000Z");
    expect(db.adjustments[1].checkIn).toBeNull();

    expect(recalc.request).not.toHaveBeenCalled();
    await deferred[0].run();
    expect(recalc.request).toHaveBeenCalledWith({ from: "2026-12-01", to: "2026-12-02", employeeIds: ["staff"], reason: "request", requestedById: "staff" });
  });

  it("revokes the adjustments when HR cancels the approved request", async () => {
    const { handler, context, give, asRequest, db, deferred } = setup();
    await give(5);
    const { payload } = await handler.prepare({ leaveTypeCode: "annual", ranges: [range("2026-12-01")] }, context);
    const request = asRequest(payload);
    await handler.onSubmitted(request, context);
    await handler.onApproved(request, context);
    await handler.onCancelledAfterApproval(request, context);

    expect(db.adjustments.every((row) => row.revokedAt instanceof Date)).toBe(true);
    expect(deferred).toHaveLength(2);
  });
});

describe("LeaveBalancesService", () => {
  it("writes a sourceKey entry once", async () => {
    const { balances, client, db } = setup();
    const entry = { employeeId: "staff", leaveTypeId: annual.id, year: 2026, field: "entitled" as const, amount: 1, kind: "accrual", sourceKey: "accrual:2026-01" };
    expect(await balances.post(client as never, entry)).toBe(true);
    expect(await balances.post(client as never, entry)).toBe(false);
    expect(db.transactions).toHaveLength(1);
  });

  it("accrues the month, carries last year over and expires unused carried days", async () => {
    const { balances, give, balance, db } = setup();
    await give(10, 2025);

    await balances.tick(new Date("2026-02-10T03:00:00Z"));
    expect(balance(2026)).toMatchObject({ entitled: 2, carriedOver: 10, expired: 0 });
    expect(db.balances.find((row) => row.year === 2026)?.carryOverExpiresAt?.toISOString().slice(0, 10)).toBe("2026-03-31");

    await balances.tick(new Date("2026-02-20T03:00:00Z"));
    expect(balance(2026)).toMatchObject({ entitled: 2, carriedOver: 10 });

    db.balances.find((row) => row.year === 2026)!.used = 4;
    await balances.tick(new Date("2026-04-01T03:00:00Z"));
    expect(balance(2026)).toMatchObject({ entitled: 4, carriedOver: 10, expired: 6 });
  });

  it("refuses an adjustment without a reason", async () => {
    const { balances } = setup();
    await expect(balances.adjust({ account: { employeeId: "hr" } } as never, { employeeId: "staff", leaveTypeId: annual.id, year: 2026, amount: 1, reason: " " })).rejects.toThrow(BadRequestException);
  });
});
