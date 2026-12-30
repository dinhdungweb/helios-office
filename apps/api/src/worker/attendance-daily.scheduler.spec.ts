import { AttendanceDailyScheduler, dailyBatches } from "./attendance-daily.scheduler";
import { boardProgress, coverage, progressFor } from "../modules/attendance/attendance-coverage";

const zone = "Asia/Ho_Chi_Minh";
const first = "2026-12-01", today = "2026-12-04";
const date = (n: number) => new Date(Date.UTC(2026, 11, n));
const person = (id: string, days: number[] = []) => ({
  id, startDate: new Date("2026-11-30T17:00:00Z"), endDate: null as Date | null,
  attendanceDays: days.map(n => ({ workDate: date(n) }))
});
const done = { from: date(3), to: date(4), employeeIds: ["a"] };

describe("AT-12 automatic calculations", () => {
  it("waits for 01:15 in the policy timezone", async () => {
    const db = { attendanceDay: { findFirst: jest.fn().mockResolvedValue(null) }, attendancePolicy: { findUnique: async () => ({ timezone: zone }) },
      attendanceTemplate: { findMany: jest.fn().mockResolvedValue([]) }, $transaction: jest.fn().mockResolvedValue([]) };
    const recoverHandPunches = jest.fn();
    const worker = new AttendanceDailyScheduler(db as never, { recoverHandPunches } as never, {} as never);
    await worker.tick(Date.parse("2026-12-03T18:14:59Z"));
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(recoverHandPunches).toHaveBeenCalledWith(new Date("2026-12-03T18:09:59Z"));
    await worker.tick(Date.parse("2026-12-03T18:15:00Z"));
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it("closes an open shift once, including before 01:15, without touching closed periods", () => {
    const end = Date.parse("2026-12-03T17:30:00Z");
    function batches(status: string, now: number, flags: string[] = [], locked = false, blocked = false, early = false) {
      const a = { ...person("a"), attendanceDays: [{ workDate: date(3), status, flags, scheduledEnd: new Date(end) }] };
      return dailyBatches([a], today, zone, new Map(), new Set(locked ? ["2026-12"] : []),
        blocked ? [done] : [], [done], now, early).filter(b => b.reason === "daily");
    }
    expect(batches("pending", end-1)).toEqual([]);
    expect(batches("pending", end, [], false, false, true)).toEqual([
      { employeeIds: ["a"], from: "2026-12-03", to: "2026-12-03", reason: "daily" }
    ]);
    expect(batches("on_time", end, ["shift_pending"])).toHaveLength(1);
    expect(batches("absent", end)).toEqual([]);
    expect(batches("absent", end-1)).toHaveLength(1);
    expect(batches("absent", end-1, ["manual"])).toEqual([]);
    expect(batches("pending", end, [], true)).toEqual([]);
    expect(batches("pending", end, [], false, true)).toEqual([]);
  });

  it("groups shared gaps, revisits yesterday once and catches hires after the daily run", () => {
    const employees = [person("a", [2, 3]), person("b", [2]), { ...person("c"), startDate: date(5) }];
    expect(dailyBatches(employees, today, zone, new Map(), new Set(), [], [])).toEqual([
      { from: "2026-12-03", to: today, employeeIds: ["a", "b"], reason: "daily" },
      { from: first, to: first, employeeIds: ["a", "b"], reason: "backfill" }
    ]);
    const later = [person("a", [1, 2, 3, 4]), { ...person("new", [3]), startDate: date(2) }];
    expect(dailyBatches(later, today, zone, new Map(), new Set(), [], [done])).toEqual([
      { from: "2026-12-03", to: today, employeeIds: ["new"], reason: "daily" },
      { from: "2026-12-02", to: "2026-12-02", employeeIds: ["new"], reason: "backfill" }
    ]);
  });

  it("respects employment, scoped locks, running jobs and cross-month boundaries", () => {
    const left = { ...person("a"), startDate: date(-3), endDate: date(3) };
    const blocks = [{ from: date(2), to: date(2), employeeIds: ["a"] }, { ...done, employeeIds: null }];
    expect(dailyBatches([left], today, zone, new Map([["a", "2026-11-27"]]), new Set(["2026-11"]), blocks, []))
      .toEqual([{ from: first, to: first, employeeIds: ["a"], reason: "backfill" }]);
    expect(dailyBatches([person("a")], today, zone, new Map(), new Set(["2026-12"]), [], [])).toEqual([]);
  });
});

describe("AT-57 board progress", () => {
  it("excludes the days after resignation, before hire and in the future", () => {
    const employees = [{ ...person("a"), endDate: date(1) }, { ...person("b"), startDate: date(3) }];
    const days = [1, 2, 3].map(n => ({ employeeId: "a", workDate: date(n) }))
      .concat([2, 3, 5].map(n => ({ employeeId: "b", workDate: date(n) })));
    expect(progressFor(coverage(employees, days, first, today, zone), [])).toBe(66);
    days.push({ employeeId: "b", workDate: date(4) });
    const windows = coverage(employees, days, first, today, zone);
    expect(progressFor(windows, [done, { ...done, employeeIds: ["outside"] }])).toBe(100);
    expect(progressFor(windows, [{ ...done, employeeIds: ["b"] }])).toBe(99);
    expect(progressFor(windows, [{ ...done, employeeIds: null }])).toBe(99);
  });

  it("uses all filtered employees even when page one is complete", async () => {
    const where = { departmentId: "d" };
    const db = {
      employee: { findMany: jest.fn().mockResolvedValue([person("a"), person("b")]) },
      attendanceDay: { findMany: jest.fn().mockResolvedValue([{ employeeId: "a", workDate: date(1) }]) },
      attendanceRecalcJob: { findMany: async () => [] }
    };
    expect(await boardProgress(db as never, where, first, today, first, zone)).toBe(50);
    expect(db.employee.findMany).toHaveBeenCalledWith(expect.objectContaining({ where }));
    expect(db.attendanceDay.findMany.mock.calls[0][0].where.employee).toEqual(where);
  });
});
