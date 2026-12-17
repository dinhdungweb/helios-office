import { assertOvertimeLimits, checkSubmittedOvertime, readOvertimeLimits, remainingOvertime, type OvertimeAllowance, type OvertimeLimits } from "./overtime-limits";

// The first three tests read the single company limit saved before LV-38.
function setup(limits: OvertimeAllowance | OvertimeLimits) {
  const existing = [
    { payload: { date: "2026-12-31", minutes: 120 } },
    { payload: { windows: [{ date: "2027-01-02", start: 600, end: 660 }, { date: "2027-01-02", start: 720, end: 780 }] } },
    { payload: { ranges: [{ date: "2027-01-02", minutes: 60 }, { date: "2027-01-05", minutes: 30 }] } }
  ];
  return {
    adminSetting: { findUnique: jest.fn().mockResolvedValue({ payload: limits }) },
    request: { findMany: jest.fn().mockResolvedValue(existing) },
    employee: { findUnique: jest.fn().mockResolvedValue({ departmentId: "team", startDate: new Date("2020-01-01"), endDate: null, department: { defaultShiftId: "hc" } }) },
    department: { findMany: jest.fn().mockResolvedValue([{ id: "team", parentId: "sales" }, { id: "sales", parentId: "root" }, { id: "root", parentId: null }]) },
    shiftAssignment: { findUnique: jest.fn().mockResolvedValue(null) },
    holiday: { findFirst: jest.fn().mockResolvedValue(null) },
    attendancePolicy: { findUnique: jest.fn().mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", workWeekdays: [1, 2, 3, 4, 5] }) },
    shiftAssignmentPlan: { findMany: jest.fn().mockResolvedValue([]) },
    shift: { findFirst: jest.fn().mockResolvedValue({ id: "hc" }) },
    $executeRaw: jest.fn()
  };
}

describe("Overtime allowance", () => {
  it("uses the Monday week across a year boundary, sums both request types, and ignores dates outside each period", async () => {
    const tx = setup({ day: 240, week: 600, month: 1000, year: 2000 });
    await expect(remainingOvertime(tx as never, "staff", "2027-01-02")).resolves.toEqual({ day: 60, week: 300, month: 790, year: 1790 });
    expect(tx.request.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({
      requesterId: "staff", type: { in: ["overtime", "shift_extension"] }, status: { in: ["pending", "approved"] }
    }) }));
  });

  it("adds all proposed rows in the same period and excludes the request currently being submitted", async () => {
    const tx = setup({ week: 420 });
    const payload = { ranges: [{ date: "2027-01-02", minutes: 100 }, { date: "2027-01-03", minutes: 30 }] };
    await expect(checkSubmittedOvertime(tx as never, { id: "submitted", requesterId: "staff", payload })).rejects.toThrow("hạn mức làm thêm theo tuần");
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    expect(tx.request.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: { not: "submitted" } }) }));
  });

  it("leaves companies without a configured limit unaffected", async () => {
    const tx = setup({});
    await expect(assertOvertimeLimits(tx as never, "staff", [{ date: "2026-12-01", minutes: 700 }])).resolves.toBeUndefined();
    expect(tx.request.findMany).not.toHaveBeenCalled();
  });

  it("takes the limits of the nearest department above, then the company's", async () => {
    const company = { departmentId: null, year: 3000 }, sales = { departmentId: "sales", year: 600 }, other = { departmentId: "other", year: 1 };
    const left = (rows: OvertimeLimits["rows"]) => remainingOvertime(setup({ rows, countExtensions: true }) as never, "staff", "2027-01-02");
    await expect(left([company, { departmentId: "root", year: 900 }, sales, other])).resolves.toEqual({ year: 390 });
    await expect(left([company, other])).resolves.toEqual({ year: 2790 });
    await expect(left([other])).resolves.toEqual({});
  });

  it("limits working days and days off separately", async () => {
    const tx = () => setup({ rows: [{ departmentId: null, weekday: 120, dayOff: 300 }], countExtensions: true }) as never;
    // 2027-01-07 is a Thursday, 2027-01-09 a Saturday.
    await expect(remainingOvertime(tx(), "staff", "2027-01-07")).resolves.toEqual({ day: 120 });
    await expect(remainingOvertime(tx(), "staff", "2027-01-09")).resolves.toEqual({ day: 300 });
    await expect(assertOvertimeLimits(tx(), "staff", [{ date: "2027-01-09", minutes: 200 }])).resolves.toBeUndefined();
    await expect(assertOvertimeLimits(tx(), "staff", [{ date: "2027-01-09", minutes: 200 }, { date: "2027-01-07", minutes: 200 }])).rejects.toThrow("theo ngày (2027-01-07");
  });

  it("leaves shift extensions out of the usage when they are not added up", async () => {
    const tx = setup({ rows: [{ departmentId: null, year: 600 }], countExtensions: false });
    await remainingOvertime(tx as never, "staff", "2027-01-02");
    expect(tx.request.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ type: { in: ["overtime"] } }) }));
  });

  it("reads the limit saved before departments as the company's", async () => {
    await expect(readOvertimeLimits(setup({ day: 240, month: 1800 }) as never)).resolves.toEqual({
      rows: [{ departmentId: null, month: 1800, weekday: 240, dayOff: 240 }], countExtensions: true
    });
  });
});
