jest.mock("jose", () => ({}));
import { scheduleMovements, loadScheduleBalances } from "./schedule-balances";
import { leaveSnapshot } from "../leave/leave-report-math";

const transaction = (value: Partial<Parameters<typeof scheduleMovements>[0][number]>) => ({
  field: "used", amount: 1, kind: "use", requestId: "r1", sourceKey: null, effectiveDate: null,
  createdAt: new Date("2026-12-01T00:00:00Z"), category: null, ...value
});

it("attributes usage and refunds to request days across the period boundary", () => {
  const payloads = new Map([["r1", { days: [{ date: "2026-11-30", units: 1 }, { date: "2026-12-01", units: 0.5 }] }]]);
  const movements = scheduleMovements([
    transaction({ field: "entitled", amount: 12, requestId: null, effectiveDate: new Date("2026-01-01") }),
    transaction({ amount: 1.5 }),
    transaction({ amount: -1.5, kind: "refund", createdAt: new Date("2026-12-02") })
  ], payloads, 2026, null);
  expect(leaveSnapshot(movements, "2026-11-30").total).toMatchObject({ closing: 12, used: 0 });
  expect(leaveSnapshot(movements, "2026-12-31").total).toMatchObject({ closing: 12, used: 0 });
});

it("preserves accrual and carryover expiry dates", () => {
  const movements = scheduleMovements([
    transaction({ field: "entitled", amount: 1, requestId: null, sourceKey: "accrual:2026-12" }),
    transaction({ field: "carriedOver", amount: 2, requestId: null, kind: "carry_over" }),
    transaction({ field: "expired", amount: 2, requestId: null, kind: "expire" })
  ], new Map(), 2026, new Date("2026-03-31"));
  expect(leaveSnapshot(movements, "2026-03-31").total.closing).toBe(2);
  expect(leaveSnapshot(movements, "2026-11-30").total.closing).toBe(0);
  expect(leaveSnapshot(movements, "2026-12-31").total.closing).toBe(1);
});

it("reads only roster balances, reconciles legacy totals and leaves unconfigured compensation unavailable", async () => {
  const db = {
    adminSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    leaveBalance: { findMany: jest.fn().mockResolvedValue([{
      employeeId: "e1", leaveTypeId: "annual", year: 2026, leaveType: { code: "annual" }, transactions: [], carryOverExpiresAt: null,
      entitled: 12, carriedOver: 0, adjusted: 0, used: 2, pending: 1, expired: 0
    }]) }
  };
  const result = await loadScheduleBalances(db as never, ["e1"], "2026-12-01", "2026-12-31");
  expect(db.leaveBalance.findMany.mock.calls[0][0].where.employeeId).toEqual({ in: ["e1"] });
  expect(result.get("e1")).toEqual({ annual: { opening: 10, used: 0, closing: 10 }, compensatory: null });
});

it("uses compensatory credit and refund rows once and retains their worked dates", () => {
  const payloads = new Map([["ot", { ranges: [{ date: "2026-11-30", minutes: 240 }, { date: "2026-12-01", minutes: 240 }], compensatory: { minutesPerDay: 480 } }]]);
  const rows = [
    transaction({ requestId: "ot", field: "adjusted", amount: 1, sourceKey: "overtime-credit:ot" }),
    transaction({ requestId: "ot", field: "adjusted", amount: -1, sourceKey: "overtime-refund:ot" })
  ];
  const movements = scheduleMovements(rows, payloads, 2026, null);
  expect(movements.filter((m) => m.field === "addedHours").reduce((sum, m) => sum + m.amount, 0)).toBe(0);
  expect(leaveSnapshot(movements, "2026-12-31").total.closing).toBe(0);
});

it("reports configured compensatory opening, usage, credit hours and closing from separate ledgers", async () => {
  const db = {
    adminSetting: { findUnique: jest.fn().mockResolvedValue({ payload: { leaveTypeId: "comp", minutesPerDay: 480 } }) },
    leaveBalance: { findMany: jest.fn().mockResolvedValue([{
      employeeId: "e1", leaveTypeId: "comp", year: 2026, leaveType: { code: "comp" }, carryOverExpiresAt: null,
      entitled: 0, carriedOver: 2, adjusted: 1, used: 0.5, pending: 0, expired: 0,
      transactions: [
        transaction({ field: "carriedOver", amount: 2, requestId: null, kind: "carry_over" }),
        transaction({ field: "adjusted", amount: 1, requestId: "ot", sourceKey: "overtime-credit:ot" }),
        transaction({ amount: 0.5, requestId: "leave" })
      ]
    }]) },
    request: { findMany: jest.fn().mockResolvedValue([
      { id: "ot", payload: { date: "2026-12-04", minutes: 480, compensatory: { minutesPerDay: 480 } } },
      { id: "leave", payload: { days: [{ date: "2026-12-05", units: 0.5 }] } }
    ]) }
  };
  const result = await loadScheduleBalances(db as never, ["e1"], "2026-12-01", "2026-12-31");
  expect(result.get("e1")?.compensatory).toEqual({ opening: 2, used: 0.5, addedHours: 8, closing: 2.5 });
  expect(result.get("e1")?.annual).toEqual({ opening: 0, used: 0, closing: 0 });
});

describe("AT-27 exact compensatory hour attribution", () => {
  const credit = (amount: number) => transaction({ field: "adjusted", amount, sourceKey: "overtime-credit:r1" });
  const payload = {
    compensatory: { minutesPerDay: 480 },
    ranges: [
      { date: "2026-11-29", minutes: 180, compensationMode: "work" },
      { date: "2026-11-30", minutes: 120, compensationMode: "leave" },
      { date: "2026-12-01", minutes: 120, compensationMode: "leave" }
    ]
  };
  it("excludes paid rows and tracks the saved hour, not the rounded day equivalent", () => {
    const requests = new Map([["r1", { ...payload, attendanceCloseRequested: true,
      recordedMinutes: { "2026-11-30": 0, "2026-12-01": 60 } }]]);
    const movements = scheduleMovements([credit(0.5), credit(-0.38)], requests, 2026, null);
    expect(movements.filter(m => m.field === "addedHours")).toEqual([{ field: "addedHours", amount: 1, date: "2026-12-01" }]);
    expect(leaveSnapshot(movements, "2026-11-30").total.closing).toBe(0);
    expect(leaveSnapshot(movements, "2026-12-01").total.closing).toBe(0.12);
    expect(scheduleMovements([credit(0.5), credit(-0.38), credit(-0.12)], requests, 2026, null)).toEqual([]);
  });
  it("attributes rounding remainders to the later month without reducing hours", () => {
    const requests = new Map([["r1", { ...payload, recordedMinutes: { "2026-12-01": 60, "2026-11-30": 60 } }]]);
    const movements = scheduleMovements([credit(0.25)], requests, 2026, null);
    expect(leaveSnapshot(movements, "2026-11-30").total.closing).toBe(0.12);
    expect(leaveSnapshot(movements, "2026-12-01").total.closing).toBe(0.25);
    expect(movements.filter(m => m.field === "addedHours").map(m => m.amount)).toEqual([1, 1]);
  });
  it("uses only leave rows without mandatory punches and excludes extension breaks", () => {
    const movements = scheduleMovements([credit(0.5)], new Map([["r1", payload]]), 2026, null);
    expect(movements.filter(m => m.field === "addedHours").map(m => m.amount)).toEqual([2, 2]);
    const extension = { ...payload, windows: [{ date: "2026-12-04", start: 480, end: 720 }, { date: "2026-12-04", start: 780, end: 840 }] };
    const parts = scheduleMovements([credit(0.62)], new Map([["r1", extension]]), 2026, null);
    expect(parts.filter(m => m.field === "addedHours").map(m => m.amount)).toEqual([4, 1]);
  });
});
