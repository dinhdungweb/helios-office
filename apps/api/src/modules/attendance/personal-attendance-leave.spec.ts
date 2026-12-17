import { loadPersonalAttendanceLeave } from "./personal-attendance-leave";

describe("personal attendance leave metadata", () => {
  const date = new Date("2026-12-01");
  const adjustment = (id: string, paid: boolean, units = 1) => ({ workDate: date, workUnits: units, paid, sourceRequestId: id });
  it("uses only approved requests for this employee and only active scoped adjustments", async () => {
    const prisma = {
      leaveType: { findMany: jest.fn().mockResolvedValue([{ code: "annual", symbol: "P" }, { code: "unpaid", symbol: "SIL" }]) },
      attendanceAdjustment: { findMany: jest.fn().mockResolvedValue([adjustment("a", true, 0.5), adjustment("a", true, 0.5), adjustment("b", false), adjustment("c", true), adjustment("pending", true)]) },
      request: { findMany: jest.fn().mockResolvedValue([
        { id: "a", subType: "annual", payload: { leaveTypeName: "Phép năm", reason: "private" } },
        { id: "b", subType: "unpaid", payload: { leaveTypeName: "Nghỉ không lương" } },
        { id: "c", subType: "custom123", payload: { leaveTypeName: "Xin làm online" } },
      ]) },
    };
    const result = await loadPersonalAttendanceLeave(prisma as never, "self", date, date);
    expect(prisma.attendanceAdjustment.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { employeeId: "self", workDate: { gte: date, lte: date }, type: "leave", revokedAt: null, sourceRequestId: { not: null } } }));
    expect(prisma.request.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ["a", "b", "c", "pending"] }, requesterId: "self", status: "approved", type: "leave" } }));
    expect(result.get("2026-12-01")).toEqual([
      { code: "annual", name: "Phép năm", paid: true, units: 1, symbol: "P" },
      { code: "unpaid", name: "Nghỉ không lương", paid: false, units: 1, symbol: "KL" },
      { code: "custom123", name: "Xin làm online", paid: true, units: 1, symbol: "ONL" },
    ]);
  });
  it("never infers ONL from free-text description and skips unrelated requests", async () => {
    const prisma = {
      leaveType: { findMany: jest.fn().mockResolvedValue([{ code: "annual", symbol: "P" }, { code: "unpaid", symbol: "SIL" }]) },
      attendanceAdjustment: { findMany: jest.fn().mockResolvedValue([adjustment("a", true), adjustment("other", true)]) },
      request: { findMany: jest.fn().mockResolvedValue([{ id: "a", subType: "annual", payload: { leaveTypeName: "Phép năm", reason: "Xin làm online" } }]) },
    };
    const result = await loadPersonalAttendanceLeave(prisma as never, "self", date, date);
    expect(result.get("2026-12-01")).toEqual([{ code: "annual", name: "Phép năm", paid: true, units: 1, symbol: "P" }]);
  });
});
