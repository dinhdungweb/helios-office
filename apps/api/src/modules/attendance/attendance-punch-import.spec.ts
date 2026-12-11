import { AttendanceOvertimeImportHandler, parseOvertimeCell } from "./attendance-overtime-import.handler";
import { AttendancePunchGridImportHandler, AttendancePunchLogImportHandler, parseDirection, parseLogTime, parsePunchCell, parsePunchToken } from "./attendance-punch-import.handler";
import { calculateDay, type EngineShift } from "./engine/attendance-engine";

const context = { accountId: "acc", employeeId: null, scope: { level: "company" } as never };
const people = [{ id: "e1", code: "NV01", attendanceCode: "MAY1.101" }, { id: "e2", code: "NV02", attendanceCode: null }];

describe("Import chốt vân tay (AT-40)", () => {
  it("reads times with seconds and V / R, x and Excel time cells", () => {
    expect(parsePunchToken("07:30")).toEqual({ minute: 450, second: 0, direction: null });
    expect(parsePunchToken("11:30:15R")).toEqual({ minute: 690, second: 15, direction: "out" });
    expect(parsePunchToken("25:00")).toBeNull();
    expect(parsePunchCell("13:00V 07:30 11:30R")).toEqual([
      { minute: 450, second: 0, direction: null },
      { minute: 690, second: 0, direction: "out" },
      { minute: 780, second: 0, direction: "in" }
    ]);
    expect(parsePunchCell("x")).toBe("clear");
    expect(parsePunchCell(null)).toBeUndefined();
    expect(parsePunchCell(new Date(Date.UTC(1899, 11, 30, 8, 5, 9)))).toEqual([{ minute: 485, second: 9, direction: null }]);
    expect(parsePunchCell(0.5)).toEqual([{ minute: 720, second: 0, direction: null }]);
    expect(parsePunchCell("8h30")).toMatch(/không phải giờ/);
  });

  it("finds people by attendance code first, checks months and keeps the days to replace", async () => {
    const prisma = { employee: { findMany: jest.fn().mockResolvedValue(people) } };
    const periods = { lockedMonths: jest.fn().mockResolvedValue(new Set(["2026-11"])) };
    const handler = new AttendancePunchGridImportHandler(prisma as never, { employeeWhere: () => ({}) } as never, periods as never, {} as never, {} as never);
    const result = await handler.validate([
      { row: 3, values: { code: "MAY1.101", month: "12/2026", d1: "07:58V 17:05R", d2: "x" } },
      { row: 4, values: { code: "NV02", month: "11/2026", d1: "08:00" } },
      { row: 5, values: { code: "NV02", month: "02/2026", d30: "08:00" } },
      { row: 6, values: { code: "NV09", month: "12/2026", d1: "08:00" } }
    ], context);
    expect(result[0].data).toEqual({ employeeId: "e1", employeeCode: "MAY1.101", month: "2026-12", days: [
      { date: "2026-12-01", times: [{ minute: 478, second: 0, direction: "in" }, { minute: 1025, second: 0, direction: "out" }] },
      { date: "2026-12-02", times: "clear" }
    ] });
    expect(result[1].errors?.[0].message).toMatch(/đã chốt/);
    expect(result[2].errors?.[0].message).toBe("Tháng này không có ngày 30.");
    expect(result[3].errors?.[0].column).toBe("code");
  });
});

describe("Import Log vân tay (AT-40)", () => {
  it("reads Ngày/tháng/năm Giờ:phút:giây and V / R", () => {
    expect(parseLogTime("20/01/2026 08:30:25")).toEqual({ date: "2026-01-20", minute: 510, second: 25 });
    expect(parseLogTime("2026-01-20 08:30")).toEqual({ date: "2026-01-20", minute: 510, second: 0 });
    expect(parseLogTime(new Date(Date.UTC(2026, 0, 20, 8, 30, 25)))).toEqual({ date: "2026-01-20", minute: 510, second: 25 });
    expect(parseLogTime("31/02/2026 08:30")).toBeNull();
    expect([parseDirection("V"), parseDirection("r"), parseDirection(null), parseDirection("Z")]).toEqual(["in", "out", null, "invalid"]);
  });

  it("matches the machine's attendance code and takes the machine's direction when blank", async () => {
    const prisma = {
      employee: { findMany: jest.fn().mockResolvedValue(people) },
      attendanceDevice: { findMany: jest.fn().mockResolvedValue([{ deviceId: "MAY1", allowedPunches: "out" }]) }
    };
    const periods = { lockedMonths: jest.fn().mockResolvedValue(new Set()) };
    const handler = new AttendancePunchLogImportHandler(prisma as never, { employeeWhere: () => ({}) } as never, periods as never, {} as never, {} as never);
    const result = await handler.validate([
      { row: 3, values: { code: "101", punchTime: "20/12/2026 17:30:00", deviceCode: "MAY1", ip: "10.0.0.5" } },
      { row: 4, values: { code: "NV02", punchTime: "20/12/2026 08:00", direction: "V" } },
      { row: 5, values: { code: "NV02", punchTime: "hôm qua", direction: "Q" } }
    ], context);
    expect(result[0].errors).toBeUndefined();
    expect(result[0].data).toMatchObject({ employeeId: "e1", date: "2026-12-20", minute: 1050, deviceId: "MAY1", ip: "10.0.0.5", direction: "out" });
    expect(result[1].data).toMatchObject({ employeeId: "e2", direction: "in", deviceId: null });
    expect(result[2].errors?.map((error) => error.column)).toEqual(["punchTime", "direction"]);
  });
});

describe("Import số giờ làm thêm thực tế trong ngày (AT-40)", () => {
  it("reads hours as minutes, x as none, and refuses other text", () => {
    expect([parseOvertimeCell(2), parseOvertimeCell("1,5"), parseOvertimeCell("x"), parseOvertimeCell(null)]).toEqual([120, 90, 0, undefined]);
    expect(parseOvertimeCell(25)).toMatch(/từ 0 đến 24/);
    expect(parseOvertimeCell(1.234)).toMatch(/2 chữ số/);
  });

  it("validates rows like Import công ngày", async () => {
    const prisma = { employee: { findMany: jest.fn().mockResolvedValue(people) } };
    const periods = { lockedMonths: jest.fn().mockResolvedValue(new Set()) };
    const handler = new AttendanceOvertimeImportHandler(prisma as never, { employeeWhere: () => ({}) } as never, periods as never, {} as never, {} as never);
    const [row] = await handler.validate([{ row: 3, values: { code: "NV02", month: "12/2026", d1: 2, d2: "x" } }], context);
    expect(row.data).toEqual({ employeeId: "e2", month: "2026-12", days: [{ date: "2026-12-01", minutes: 120 }, { date: "2026-12-02", minutes: 0 }] });
  });

  it("replaces the day's overtime through HR's manual change", () => {
    const TZ = "Asia/Ho_Chi_Minh";
    const shift: EngineShift = { id: "hc", type: "fixed", startMinute: 480, endMinute: 1020, breakStartMinute: null, breakEndMinute: null, requiredMinutes: 540, workUnits: 1 };
    const policy = { timezone: TZ, lateGraceMinutes: 0, earlyGraceMinutes: 0, lateCountMode: "full", missingPunchMode: "pending", punchWindowBeforeMinutes: 240, punchWindowAfterMinutes: 240, roundingMinutes: 0, punchPairing: "first_last", overnightAttribution: "shift_start", workUnitMode: "actual", workUnitRoundingHundredths: 1, outsideShiftMode: "record", holidayPaid: true, lateEarlyUnit: "minute" } as const;
    const punches = [new Date("2026-12-01T08:00:00+07:00"), new Date("2026-12-01T17:00:00+07:00")];
    const result = calculateDay({ workDate: "2026-12-01", shift, holiday: null, punches, policy, overtimeMinutes: 60, manual: { overtimeMinutes: 150 } })!;
    expect(result).toMatchObject({ overtimeMinutes: 150, workUnits: 1 });
    expect(result.flags).toContain("adjusted");
  });
});
