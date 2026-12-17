import { loadTimesheetLeave } from "./timesheet-leave";
const date = (value: string) => new Date(`${value}T00:00:00Z`);
const adjustment = (request: string, at = "2026-10-20", paid = true, units = 1) => ({ employeeId: "e1", workDate: date(at), workUnits: units, paid, sourceRequestId: request });
const request = (id: string, overrides: Record<string, unknown> = {}) => ({ id, requesterId: "e1", status: "approved", type: "leave", subType: "annual", payload: { leaveTypeCode: "annual", leaveTypeName: "Phép năm tại thời điểm duyệt", paid: true }, ...overrides });
function setup() {
  const prisma = {
    leaveType: { findMany: jest.fn().mockResolvedValue([{ code: "annual", symbol: "P", name: "Nghỉ phép năm", paid: true, status: "active" }, { code: "unpaid", name: "Nghỉ không lương", paid: false, status: "active" }, { code: "old", name: "Loại cũ", paid: true, status: "inactive" }]) },
    attendanceAdjustment: { findMany: jest.fn().mockResolvedValue([]) },
    leaveBalance: { findMany: jest.fn().mockResolvedValue([]) },
    request: { findMany: jest.fn().mockResolvedValue([]) }
  };
  return { prisma, load: () => loadTimesheetLeave(prisma as never, ["e1"], "2026-10-01", "2026-10-31", "Asia/Ho_Chi_Minh") };
}
describe("AT-16 timesheet leave breakdown", () => {
  it("uses only approved active adjustments and the snapshot's paid flag, within the admitted people", async () => {
    const { prisma, load } = setup();
    prisma.attendanceAdjustment.findMany.mockResolvedValue([adjustment("yes", undefined, false, 0.5), adjustment("pending"), adjustment("cancelled"), adjustment("other-person"), adjustment("trip")]);
    prisma.request.findMany.mockResolvedValue([request("yes"), request("pending", { status: "pending" }), request("cancelled", { status: "cancelled" }), request("other-person", { requesterId: "e2" }), request("trip", { type: "business_trip" })]);
    const output = await load();
    expect(prisma.attendanceAdjustment.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ employeeId: { in: ["e1"] }, type: "leave", revokedAt: null }) }));
    expect(prisma.request.findMany.mock.calls[0][0].where.requesterId).toEqual({ in: ["e1"] });
    expect(prisma.leaveBalance.findMany.mock.calls[0][0].where.employeeId).toEqual({ in: ["e1"] });
    expect(output.byDay.get("e1:2026-10-20")).toEqual([{ code: "annual", name: "Phép năm tại thời điểm duyệt", paid: false, units: 0.5, symbol: "P" }]);
    expect(output.reasons.map(r => r.code)).toEqual(["annual", "unpaid"]);
  });
  it("keeps archived/custom reasons used in the month and aggregates split windows", async () => {
    const { prisma, load } = setup();
    prisma.attendanceAdjustment.findMany.mockResolvedValue([adjustment("old", undefined, true, 0.5), adjustment("old", undefined, true, 0.25)]);
    prisma.request.findMany.mockResolvedValue([request("old", { subType: "old", payload: { leaveTypeCode: "old", leaveTypeName: "Tên lịch sử" } })]);
    const output = await load();
    expect(output.reasons.at(-1)).toEqual({ code: "old", name: "Tên lịch sử", paid: true, symbol: "OLD" });
    expect(output.byDay.get("e1:2026-10-20")?.[0].units).toBe(0.75);
  });
  it("uses effective dates and request dates across months; pending never reduces the opening/closing balance", async () => {
    const { prisma, load } = setup();
    prisma.leaveBalance.findMany.mockResolvedValue([{ employeeId: "e1", entitled: 12, carriedOver: 0, adjusted: 2, used: 2, pending: 5, expired: 1, carryOverExpiresAt: null, transactions: [
      { field: "entitled", amount: 12, sourceKey: "accrual:2026-09", kind: "accrual", effectiveDate: date("2026-09-01"), createdAt: date("2026-09-01") },
      { field: "adjusted", amount: 2, category: "annual", kind: "adjust", effectiveDate: date("2026-10-10"), createdAt: date("2026-09-01") },
      { field: "used", amount: 2, kind: "use", requestId: "split", createdAt: date("2026-09-20") },
      { field: "expired", amount: 1, kind: "expire", effectiveDate: date("2026-10-15"), createdAt: date("2026-10-15") },
      { field: "pending", amount: 5, kind: "reserve", createdAt: date("2026-09-20") }
    ] }]);
    prisma.request.findMany.mockResolvedValue([request("split", { payload: { days: [{ date: "2026-09-30", units: 1 }, { date: "2026-10-01", units: 1 }] } })]);
    expect((await load()).periods.get("e1")).toEqual({ opening: 11, granted: 2, used: 1, expired: 1, closing: 11 });
  });
  it("preserves imported opening balances and cancels a used movement by its refund", async () => {
    const { prisma, load } = setup();
    prisma.leaveBalance.findMany.mockResolvedValue([{ employeeId: "e1", entitled: 3, carriedOver: 0, adjusted: 0, used: 0, pending: 0, expired: 0, transactions: [
      { field: "used", amount: 1, kind: "use", requestId: "cancel", createdAt: date("2026-09-20") },
      { field: "used", amount: -1, kind: "refund", requestId: "cancel", createdAt: date("2026-10-20") }
    ] }]);
    prisma.request.findMany.mockResolvedValue([request("cancel", { status: "cancelled", payload: { days: [{ date: "2026-10-20", units: 1 }] } })]);
    expect((await load()).periods.get("e1")).toEqual({ opening: 3, granted: 0, used: 0, expired: 0, closing: 3 });
  });
});

it("AT-26 keeps annual leave separate across December/January and applies each split once", async () => {
  const { prisma } = setup();
  const base = { employeeId: "e1", adjusted: 0, used: 0, pending: 0, expired: 0, transactions: [] };
  prisma.leaveBalance.findMany.mockResolvedValue([
    { ...base, year: 2026, entitled: 12, carriedOver: 0, used: 1,
      transactions: [{ field: "used", amount: 1, effectiveDate: date("2026-12-12"), createdAt: date("2026-12-12") }] },
    { ...base, year: 2027, entitled: 1, carriedOver: 3 }
  ]);
  const leave = await loadTimesheetLeave(prisma as never, ["e1"], "2026-12-01", "2027-01-25", "Asia/Ho_Chi_Minh", true);
  expect(prisma.leaveBalance.findMany.mock.calls[0][0].where).toMatchObject({ year: { gte: 2026, lte: 2027 }, leaveType: { code: "annual" } });
  expect(leave.periods.get("e1")).toMatchObject({opening:12,used:1,closing:4});
  expect(leave.periodFor("e1","2026-12-01","2026-12-11")).toMatchObject({opening:12,used:0,closing:12});
  expect(leave.periodFor("e1","2026-12-12","2026-12-31")).toMatchObject({opening:12,used:1,closing:11});
});
