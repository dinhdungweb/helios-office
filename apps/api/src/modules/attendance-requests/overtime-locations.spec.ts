import { overtimeLocations, selectedOvertimeLocations } from "./overtime-locations";

const day = { employed: true, date: "2026-12-12", shift: null, shifts: [{ id: "shift" }], assignment: null, holiday: null };
const places = [{ id: "a", type: "gps", name: "A" }, { id: "b", type: "gps", name: "B" }, { id: "wifi", type: "wifi", name: "Mạng" }] as const;

it("checks each location against the selected method, preserving order", () => {
  expect(selectedOvertimeLocations({ gpsLocationIds: ["b", "a"], wifiLocationIds: ["wifi"] }, [...places]))
    .toMatchObject({ attendanceLocation: "B, A", attendancePosition: "Mạng" });
  expect(() => selectedOvertimeLocations({ gpsLocationIds: ["wifi"] }, [...places])).toThrow("không còn áp dụng");
  expect(() => selectedOvertimeLocations({ wifiLocationIds: ["old"] }, [...places])).toThrow("không còn áp dụng");
});

it("restricts places to the target's applicable shifts without returning network or coordinate data", async () => {
  const policy = { requireGpsForAttendance: true, requireWifiForOffice: false, gpsCheckEntities: true };
  const tx = {
    deviceAuthPolicy: { findUnique: jest.fn().mockResolvedValue(policy) },
    employee: { findUnique: jest.fn().mockResolvedValue({ departmentId: "sales", positionId: null }) },
    shift: { findMany: jest.fn().mockResolvedValue([
      { applyDepartmentIds: ["other"], applyPositionIds: [], locationIds: ["b"] },
      { applyDepartmentIds: [], applyPositionIds: ["manager"], locationIds: ["private"] },
      { applyDepartmentIds: ["sales"], applyPositionIds: [], locationIds: ["a"] }
    ]) },
    attendanceLocation: { findMany: jest.fn().mockResolvedValue([places[0]]) }
  };
  await overtimeLocations(tx as never, "staff", day as never);
  expect(tx.attendanceLocation.findMany).toHaveBeenCalledWith(expect.objectContaining({
    where: { status: "active", OR: [{ type: "gps", id: { in: ["a"] } }] }, select: { id: true, type: true, name: true, employeeIds:true, departmentIds:true }
  }));
  expect(await overtimeLocations(tx as never, "staff", { ...day, employed: false } as never)).toEqual([]);
  expect(tx.attendanceLocation.findMany).toHaveBeenCalledTimes(1);
});
