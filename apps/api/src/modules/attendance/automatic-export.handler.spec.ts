import * as ExcelJS from "exceljs";
import { writeWorkbook } from "../../common/import-export/spreadsheet";
import { AutomaticExportHandler } from "./automatic-export.handler";

function setup() {
  const findMany = jest.fn().mockResolvedValue(Array.from({length:172}, (_, i) => ({
    employeeId: String(1000 + i), startDate: new Date("2026-12-01"), endDate: null,
    employee: { code: "QA" + i, fullName: "QA", department: { name: "QA" }, position: null, jobTitle: null },
  })));
  const employeeWhere = jest.fn().mockReturnValue({ departmentId: "qa" });
  const handler = new AutomaticExportHandler({ automaticAttendanceRule: { findMany } } as never,
    { employeeWhere } as never, {} as never);
  return { handler, findMany, employeeWhere };
}

const context = { scope: { level: "department" } } as never;
describe("AT-38 automatic attendance export", () => {
  it("exports every matching page in the Trial column order", async () => {
    const { handler, findMany } = setup();
    const sheets = await handler.sheets(handler.parseParams({ page: 3, limit: 50 }), context);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Uint8Array.from(await writeWorkbook(sheets)).buffer);
    const sheet = book.getWorksheet("Sheet1")!;
    expect(sheet.rowCount).toBe(173);
    expect(sheet.getRow(1).values).toEqual([undefined, "Nhân sự", "Bắt đầu", "Kết thúc", "Mã NV", "Họ và tên", "Phòng ban", "Vị trí", "Chức danh"]);
    expect(sheet.getCell("A173").value).toBe("1171");
    expect(sheet.getCell("B173").value).toBe("01/12/2026");
    expect(sheet.getCell("C173").value).toBeNull();
    expect(sheet.getCell("D173").value).toBe("QA171");
    expect(findMany.mock.calls[0][0]).not.toHaveProperty("take");
    expect(findMany.mock.calls[0][0]).not.toHaveProperty("skip");
  });
  it("fits the filtered result including headers, dates and empty fields (Trial 334)", async () => {
    const { handler, findMany } = setup();
    findMany.mockResolvedValueOnce([{
      employeeId: "13147", startDate: new Date("2026-12-13"), endDate: new Date("2026-12-13"),
      employee: { code: "QA_AT27_CTRL_1212", fullName: "QA AT27 Control 1212", department: { name: "QA" } },
    }]);
    const sheets = await handler.sheets(handler.parseParams({ q: "QA_AT27_CTRL_1212" }), context);
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(Uint8Array.from(await writeWorkbook(sheets)).buffer);
    expect(book.worksheets[0].columns.map(c => c.width)).toEqual([10.4, 14, 14, 22.4, 26, 12.8, 10, 12.8]);
  });
  it("intersects the selection with permission scope and filters, preserving field order", async () => {
    const { handler, findMany, employeeWhere } = setup();
    const params = handler.parseParams({ fields: '["code","employeeId"]', ids: '["id1"]', q: "QA", sort:"code", order:"desc" });
    const [sheet] = await handler.sheets(params, context);
    expect(employeeWhere).toHaveBeenCalledWith({ level: "department" });
    const { where, orderBy } = findMany.mock.calls[0][0];
    expect(where.AND[0].AND[0]).toEqual({ employee: { departmentId: "qa" } });
    expect(JSON.stringify(where.AND[0])).toContain('"contains":"QA"');
    expect(where.AND[1]).toEqual({ id: { in: ["id1"] } });
    expect(orderBy).toEqual([{ employee: { code: "desc" } }, { id: "asc" }]);
    expect(sheet.columns.map(c => c.header)).toEqual(["Mã NV", "Nhân sự"]);
    expect(sheet.rows[0]).toEqual({ code: "QA0", employeeId: "1000" });
  });
  it.each([{ fields: '["salary"]' }, { ids: "[]" }, { fields: ["code","code"] }, { ids: "x" }, { match: "bad" }, { scope: "all" }])(
    "rejects invalid export parameters %j", raw => {
      expect(() => setup().handler.parseParams(raw)).toThrow();
    },
  );
});
