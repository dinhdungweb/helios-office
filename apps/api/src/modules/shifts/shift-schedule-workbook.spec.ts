import { buildScheduleWorkbook, scheduleFileName } from "../../../../web/lib/shift-schedule-workbook";

const shift = (id: string, code: string) => ({ id, code, name: code, color: null, startMinute: 480, endMinute: 1020, status: "active" as const });
const cell = (date: string, shiftIds: string[], extra = {}) => ({ date, shiftId: shiftIds[0] ?? null, shiftIds, source: "company" as const, assignmentId: null, note: null, ...extra });

describe("Shift schedule Excel (AT-58), laid out like Trial's Bang-phan-ca file", () => {
  it("writes two header rows, shift codes, N, L and blanks outside employment", async () => {
    const days = [cell("2026-12-01", ["a"]), cell("2026-12-02", ["a", "b"]), cell("2026-12-03", []), cell("2026-12-04", ["a"], { holiday: { name: "Lễ QA", mark: "L" } }), cell("2026-12-05", ["a"])];
    const employee = {
      id: "e1", code: "0012", fullName: "QA An", position: { id: "p", name: "Bán hàng" }, startDate: null, endDate: "2026-12-04",
      department: { id: "d", name: "CH QA", parentName: "Helios" }, days,
      summary: { workUnits: 2.5, totalHours: 20 }
    };
    const book = await buildScheduleWorkbook({ from: "2026-12-01", to: "2026-12-05", shifts: [shift("a", "HC"), shift("b", "TS")], holidays: [], employees: [] } as never, [employee] as never);
    const sheet = book.worksheets[0];
    const values = (row: number) => Array.from({ length: 11 }, (_, index) => sheet.getRow(row).getCell(index + 1).value);

    expect(sheet.model.merges).toEqual(["A1:A2", "B1:B2", "C1:C2", "D1:D2", "E1:I1", "J1:K1"]);
    expect([sheet.getCell("A1").value, sheet.getCell("E1").value, sheet.getCell("J1").value]).toEqual(["Mã", "Ngày", "Công tổng"]);
    expect(values(2)).toEqual(["Mã", "Họ tên", "Vị trí", "Phòng ban", "01/12", "02/12", "03/12", "04/12", "05/12", "Số công", "Số giờ"]);
    expect(values(3)).toEqual(["0012", "QA An", "Bán hàng", "Helios/CH QA", "HC", "HC\nTS", "N", "L", null, 2.5, 20]);
    expect(sheet.getCell("I3").border.left).toEqual({ style: "thin" });
  });

  it("writes N for a paid company day off and leaves an unpaid one blank", async () => {
    const days = [cell("2026-12-01", ["a"], { holiday: { name: "QA", mark: "N" } }), cell("2026-12-02", ["a"], { holiday: { name: "QA", mark: "" } })];
    const employee = { id: "e1", code: "1", fullName: "QA", department: { id: "d", name: "QA" }, days };
    const book = await buildScheduleWorkbook({ from: "2026-12-01", to: "2026-12-02", shifts: [shift("a", "HC")], holidays: [], employees: [] } as never, [employee] as never);
    expect([5, 6].map((column) => book.worksheets[0].getRow(3).getCell(column).value)).toEqual(["N", null]);
  });

  it("names a whole month like Trial and a week by its dates", () => {
    expect(scheduleFileName("2026-12-01", "2026-12-31")).toBe("Bang-phan-ca-[12-2026].xlsx");
    expect(scheduleFileName("2026-12-28", "2027-01-03")).toBe("Bang-phan-ca-[2026-12-28_2027-01-03].xlsx");
  });
});
