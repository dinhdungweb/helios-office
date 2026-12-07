import { Prisma } from "@prisma/client";
import { AttendanceService } from "./attendance.service";

type Employee = { id: string; code: string; attendanceCode: string | null; status: string };
const person = (id: string, code: string | null, status = "active"): Employee => ({ id, code: `HL-${id}`, attendanceCode: code, status });
const punch = { employee_code: "23", punch_time: "2026-12-07 08:00:00" };

function setup(employees: Employee[]) {
  const prisma = {
    attendanceDevice: {
      findUnique: jest.fn().mockResolvedValue({ status: "active" }),
      upsert: jest.fn(async ({ where }) => ({ deviceId: where.deviceId }))
    },
    employee: {
      findMany: jest.fn(async ({ where }) => employees.filter((employee) =>
        where.OR.some((condition: { code?: { in: string[] }; attendanceCode?: { in?: string[]; endsWith?: string } }) => {
          if (condition.code) return condition.code.in.some(code => code.toLowerCase() === employee.code.toLowerCase());
          const code = employee.attendanceCode?.toLowerCase();
          return !!code && (condition.attendanceCode?.in?.some(value => value.toLowerCase() === code) ||
            (condition.attendanceCode?.endsWith && code.endsWith(condition.attendanceCode.endsWith.toLowerCase())));
        })
      ))
    },
    attendanceRawLog: { create: jest.fn() },
    attendanceSyncError: { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn() }
  };
  const calc = { timezone: jest.fn().mockResolvedValue("Asia/Ho_Chi_Minh"), recalculateForPunches: jest.fn() };
  return { service: new AttendanceService(prisma as never, calc as never, {} as never), prisma, calc };
}

describe("AT-20 device-scoped attendance codes", () => {
  it("maps raw 23 using the machine ID, not store_code; preserves source data and recalculates the correct employee", async () => {
    const { service, prisma, calc } = setup([person("vp", "VP.23"), person("ch", "CH01.23")]);
    await expect(service.syncFromDevice({ device_id: "VP", store_code: "1", logs: [punch] })).resolves.toMatchObject({ inserted: 1, failed: 0 });
    expect(prisma.attendanceRawLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      employeeId: "vp", deviceId: "VP", employeeCode: "23", storeCode: "1",
      rawPayload: expect.objectContaining({ employee_code: "23", attendance_code: "VP.23" })
    }) });
    await service.syncFromDevice({ device_id: "CH01", store_code: "1", logs: [punch] });
    expect(prisma.attendanceRawLog.create).toHaveBeenLastCalledWith({ data: expect.objectContaining({ employeeId: "ch", deviceId: "CH01" }) });
    expect(calc.recalculateForPunches).toHaveBeenLastCalledWith([{ employeeId: "ch", punchTime: new Date("2026-12-07T01:00:00Z") }]);
  });

  it("rejects unmapped machines rather than falling back to another person's code, including legacy collisions", async () => {
    const { service, prisma } = setup([person("vp", "VP.23"), person("legacy", "23")]);
    const result = await service.syncFromDevice({ device_id: "CH02", logs: [punch] });
    expect(result).toMatchObject({ inserted: 0, failed: 1, errors: [{ employee_code: "23", error_type: "EMPLOYEE_NOT_FOUND", message: expect.stringContaining("CH02.23") }] });
    expect(prisma.attendanceRawLog.create).not.toHaveBeenCalled();
    expect(prisma.attendanceSyncError.create).toHaveBeenCalledWith({ data: expect.objectContaining({ deviceId: "CH02", employeeCode: "23" }) });
  });

  it("accepts an already prefixed code case-insensitively without adding a second prefix", async () => {
    const { service, prisma } = setup([person("vp", "VP.23")]);
    await expect(service.syncFromDevice({ device_id: "vp", logs: [{ ...punch, employee_code: "vp.23" }] })).resolves.toMatchObject({ inserted: 1, failed: 0 });
    expect(prisma.attendanceRawLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ employeeId: "vp", employeeCode: "vp.23" }) });
  });

  it("does not match a foreign qualified code or ambiguous case-insensitive mapping", async () => {
    const { service, prisma } = setup([person("vp", "VP.23"), person("ambiguous", "vp.23")]);
    await expect(service.syncFromDevice({ device_id: "VP", logs: [punch] })).resolves.toMatchObject({ inserted: 0, failed: 1 });
    await expect(service.syncFromDevice({ device_id: "CH01", logs: [{ ...punch, employee_code: "VP.23" }] })).resolves.toMatchObject({ inserted: 0, failed: 1 });
    expect(prisma.attendanceRawLog.create).not.toHaveBeenCalled();
  });

  it("preserves unambiguous legacy codes and leading zeros", async () => {
    const { service, prisma } = setup([person("legacy", "23"), person("zero", "VP.023")]);
    await expect(service.syncFromDevice({ device_id: "VP", logs: [punch, { ...punch, employee_code: "023" }] })).resolves.toMatchObject({ inserted: 2, failed: 0 });
    expect(prisma.attendanceRawLog.create.mock.calls.map(([args]) => args.data.employeeId)).toEqual(["legacy", "zero"]);
  });

  it("rejects resigned employees and keeps duplicate retry semantics", async () => {
    const inactive = setup([person("vp", "VP.23", "resigned")]);
    await expect(inactive.service.syncFromDevice({ device_id: "VP", logs: [punch] })).resolves.toMatchObject({ failed: 1, errors: [{ error_type: "INACTIVE_EMPLOYEE" }] });
    const { service, prisma } = setup([person("vp", "VP.23")]);
    prisma.attendanceRawLog.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError("duplicate", { code: "P2002", clientVersion: "test" }));
    await expect(service.syncFromDevice({ device_id: "VP", logs: [punch] })).resolves.toMatchObject({ duplicated: 1, failed: 0 });
  });
});
