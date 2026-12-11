import { AttendanceDayFieldsImportHandler, DAY_FIELDS, parseDayDate, parseNumberCell } from "./attendance-day-fields-import.handler";
import { validateMapping } from "../../common/import-export/spreadsheet";
import { calculateDay, type EngineShift } from "./engine/attendance-engine";

const context = { accountId: "acc", employeeId: null, scope: { level: "company" } as never };
const people = [{ id: "e1", code: "NV01", attendanceCode: null }];

describe("Import thông số công theo ngày (AT-40)", () => {
  it("reads the day and the figures", () => {
    expect(parseDayDate("20/01/2026")).toBe("2026-01-20");
    expect(parseDayDate("2026-01-20")).toBe("2026-01-20");
    expect(parseDayDate(new Date(Date.UTC(2026, 0, 20)))).toBe("2026-01-20");
    expect([parseDayDate("31/02/2026"), parseDayDate("hôm qua"), parseDayDate(null)]).toEqual([null, null, null]);
    expect([parseNumberCell(15, 1440, 0), parseNumberCell("1,5", 24, 2), parseNumberCell(null, 24, 2)]).toEqual([15, 1.5, undefined]);
    expect(parseNumberCell(1.5, 1440, 0)).toBe("phải là số nguyên");
    expect(parseNumberCell(30, 24, 2)).toBe("phải là số từ 0 đến 24");
  });

  it("checks the user's Từ hàng / Đến hàng and field → column choices", () => {
    expect(validateMapping({ fromRow: 2, toRow: null, mapping: [{ field: "code", column: "a" }, { field: "date", column: "B" }] }, DAY_FIELDS)).toEqual([]);
    expect(validateMapping({ fromRow: 0, toRow: 1, mapping: [] }, DAY_FIELDS)).toEqual([
      "Từ hàng phải là số hàng từ 1 trở lên.",
      "Chưa chọn cột cho trường \"Mã nhân sự\".",
      "Chưa chọn cột cho trường \"Ngày\"."
    ]);
    expect(validateMapping({ fromRow: 3, toRow: 2, mapping: [{ field: "code", column: "A" }, { field: "date", column: "A" }, { field: "code", column: "C" }, { field: "lateMinutes", column: "1" }] }, DAY_FIELDS)).toEqual([
      "Đến hàng phải là số hàng không nhỏ hơn Từ hàng.",
      "Cột A được chọn cho cả \"Mã nhân sự\" và \"Ngày\".",
      "Trường \"Mã nhân sự\" được chọn hai lần.",
      "Cột \"1\" không hợp lệ.",
      "Chưa chọn cột cho trường \"Ngày\"."
    ]);
  });

  it("validates rows, takes hours or minutes but not both, and refuses a closed month", async () => {
    const prisma = { employee: { findMany: jest.fn().mockResolvedValue(people) } };
    const periods = { lockedMonths: jest.fn().mockResolvedValue(new Set(["2026-11"])) };
    const handler = new AttendanceDayFieldsImportHandler(prisma as never, { employeeWhere: () => ({}) } as never, periods as never, {} as never, {} as never);
    const result = await handler.validate([
      { row: 2, values: { code: "NV01", date: "08/12/2026", lateMinutes: 15, workUnits: 1, workedHours: 8 } },
      { row: 3, values: { code: "NV01", date: "08/12/2026", overtimeMinutes: 90 } },
      { row: 4, values: { code: "NV01", date: "20/11/2026", lateMinutes: 5 } },
      { row: 5, values: { code: "NV01", date: "09/12/2026", workedHours: 8, workedMinutes: 480 } },
      { row: 6, values: { code: "NV01", date: "10/12/2026" } }
    ], context);
    expect(result[0].data).toEqual({ employeeId: "e1", date: "2026-12-08", lateMinutes: 15, earlyMinutes: undefined, workUnits: 1, workedMinutes: 480, overtimeMinutes: undefined });
    expect(result[1].errors?.[0].message).toMatch(/đã có dòng khác/);
    expect(result[2].errors?.[0].message).toBe("Kỳ công 11/2026 đã chốt.");
    expect(result[3].errors?.[0].message).toMatch(/cả giờ và phút làm việc thực tính/);
    expect(result[4].errors?.[0].message).toBe("Dòng chưa có thông số công nào.");
  });

  it("replaces the day's figures through HR's manual change", () => {
    const shift: EngineShift = { id: "hc", type: "fixed", startMinute: 480, endMinute: 1020, breakStartMinute: null, breakEndMinute: null, requiredMinutes: 540, workUnits: 1 };
    const policy = { timezone: "Asia/Ho_Chi_Minh", lateGraceMinutes: 0, earlyGraceMinutes: 0, lateCountMode: "full", missingPunchMode: "pending", punchWindowBeforeMinutes: 240, punchWindowAfterMinutes: 240, roundingMinutes: 0, punchPairing: "first_last", overnightAttribution: "shift_start", workUnitMode: "actual", workUnitRoundingHundredths: 1, outsideShiftMode: "record", holidayPaid: true, lateEarlyUnit: "minute" } as const;
    const punches = [new Date("2026-12-01T08:20:00+07:00"), new Date("2026-12-01T17:00:00+07:00")];
    const plain = calculateDay({ workDate: "2026-12-01", shift, holiday: null, punches, policy })!;
    expect(plain).toMatchObject({ lateMinutes: 20, workedMinutes: 520 });
    const fixed = calculateDay({ workDate: "2026-12-01", shift, holiday: null, punches, policy, manual: { lateMinutes: 0, workedMinutes: 540, earlyMinutes: 0 } })!;
    expect(fixed).toMatchObject({ lateMinutes: 0, earlyMinutes: 0, workedMinutes: 540 });
    expect(fixed.flags).toContain("adjusted");
  });
});
