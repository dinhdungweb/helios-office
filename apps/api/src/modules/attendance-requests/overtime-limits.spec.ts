import { assertOvertimeLimits, checkSubmittedOvertime, remainingOvertime, type OvertimeLimits } from "./overtime-limits";

function setup(limits: OvertimeLimits) {
  const existing = [
    { payload: { date: "2026-12-31", minutes: 120 } },
    { payload: { windows: [{ date: "2027-01-02", start: 600, end: 660 }, { date: "2027-01-02", start: 720, end: 780 }] } },
    { payload: { ranges: [{ date: "2027-01-02", minutes: 60 }, { date: "2027-01-05", minutes: 30 }] } }
  ];
  return {
    adminSetting: { findUnique: jest.fn().mockResolvedValue({ payload: limits }) },
    request: { findMany: jest.fn().mockResolvedValue(existing) },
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
});
