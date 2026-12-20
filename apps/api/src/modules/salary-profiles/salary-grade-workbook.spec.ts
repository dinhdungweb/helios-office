import { BadRequestException } from "@nestjs/common";
import * as ExcelJS from "exceljs";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { prepareGradeImport } from "./salary-grade-import";
import { readGradeWorkbook, writeGradeWorkbook, type GradeSheetRow } from "./salary-grade-workbook";

const positions = [{ id: "first", name: "Hành chính", code: "POS-HC" }, { id: "other", name: "Kỹ thuật", code: "POS-KT" }];
const common = {
  code: "QA", name: "Ngạch thử", description: "Ghi chú", positionIds: ["first", "other"],
  editable: false, status: "active"
};
const pii = { encryptAmount: (amount: number) => "sealed:" + amount } as unknown as PiiCipherService;
const file = (buffer: Buffer) => ({ buffer, originalname: "salary-grade.xlsx" }) as Express.Multer.File;
const prepare = (rows: GradeSheetRow[], existing: string[] = []) =>
  prepareGradeImport(rows, positions, new Set(existing), "actor", pii);

describe("HR-04 salary grade workbook", () => {
  it("round trips Trial's 14 columns, grouping steps by code and validating positions and amounts", async () => {
    const buffer = await writeGradeWorkbook([
      { ...common, kind: "fixed", levels: [{ level: 1, amount: 1820164, months: 12 }, { level: 2, amount: 2002000, months: 0 }] },
      { ...common, code: "R", kind: "range", editable: true, status: "archived", levels: [{ level: 1, min: 10, max: 20, months: 0 }] },
      { ...common, code: "C", kind: "coefficient", baseAmount: 2000000, levels: [{ level: 1, coefficient: 1.75, amount: 3500000, months: 0 }] }
    ], positions);
    const rows = await readGradeWorkbook(file(buffer), {});
    expect(rows).toHaveLength(4);
    expect(rows[0].cells.positions).toContain("Hành chính");
    const result = prepare(rows);
    expect(result.issues).toEqual([]);
    expect(result.groups.size).toBe(3);
    expect(result.groups.get("qa")).toMatchObject({
      positionIds: ["first", "other"], levels: [{ amount: "sealed:1820164" }, { amount: "sealed:2002000" }]
    });
    expect(result.groups.get("r")).toMatchObject({
      data: { status: "archived", editable: true }, levels: [{ min: "sealed:10", max: "sealed:20" }]
    });
    expect(result.groups.get("c")).toMatchObject({
      data: { baseAmount: "sealed:2000000" }, levels: [{ coefficient: 1.75, amount: "sealed:3500000" }]
    });
  });

  it("maps reordered columns beyond Z and honors an inclusive row selection", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Thử");
    sheet.getCell("B1").value = "Ngoài phạm vi";
    sheet.getCell("A4").value = "Ngạch A";
    sheet.getCell("B4").value = "001";
    sheet.getCell("AA4").value = "Hành chính;Kỹ thuật";
    sheet.getCell("AC4").value = "1.820.164";
    sheet.getCell("B7").value = "Ngoài phạm vi";
    const result = await readGradeWorkbook(file(Buffer.from(await workbook.xlsx.writeBuffer())), {
      startRow: "3", endRow: "4", mapping: JSON.stringify({ code: "B", name: "A", positions: "aa", amount: "AC", description: "" })
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ row: 4, cells: { code: "001", name: "Ngạch A" } });
    expect(prepare(result).groups.get("001")).toMatchObject({
      positionIds: ["first", "other"], levels: [{ amount: "sealed:1820164" }]
    });
  });

  it("rejects position codes and preserves commas in position names in multi-position exports", async () => {
    const cells = { code: "Q", name: "Q", positions: "POS-HC", amount: "2400000" };
    const failed = prepare([{ row: 2, cells }]);
    expect(failed.groups.size).toBe(0);
    expect(failed.issues[0].message).toBe("Không tìm thấy vị trí “pos-hc”.");
    const extra = { id: "multi", name: "Hành chính,  Kỹ thuật".normalize("NFD") };
    const catalog = [...positions, extra];
    const fixed = { ...common, kind: "fixed", levels: [{ level: 1, amount: 2400000, months: 0 }] };
    const book = await writeGradeWorkbook([
      fixed, { ...fixed, code: "SINGLE", positionIds: ["multi"] }, { ...fixed, code: "MULTI", positionIds: ["first", "multi"] }
    ], catalog);
    const rows = await readGradeWorkbook(file(book), {});
    const { groups } = prepareGradeImport(rows, catalog, new Set(), "actor", pii);
    expect(groups.get("qa")?.positionIds).toEqual(["first", "other"]);
    expect(groups.get("single")?.positionIds).toEqual(["multi"]);
    expect(groups.get("multi")?.positionIds).toEqual(["first", "multi"]);
  });

  it("does not import formulas, duplicate steps, unverifiable positions or conflicting fixed salaries", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Thử");
    const row = (code: string, amount: ExcelJS.CellValue, position = "Hành chính") =>
      sheet.addRow([code, "Ngạch", null, position, null, null, null, 1, amount]);
    row("HEADER", "HEADER");
    row("OLD", 99);
    row("TWO", 10);
    row("two", 20);
    row("FORMULA", { formula: "1+1", result: 2 });
    row("BAD", "20", "Không có");
    row("OK", 0);
    const rows = await readGradeWorkbook(file(Buffer.from(await workbook.xlsx.writeBuffer())), {});
    const result = prepare(rows, ["old"]);
    expect([...result.groups.keys()]).toEqual(["ok"]);
    expect(result.issues).toHaveLength(5);
    expect(result.issues.filter(issue => issue.kind === "skipped").map(issue => issue.row)).toEqual([2]);
    expect(result.issues.find(issue => issue.row === 5)?.message).toContain("công thức");
  });

  it("rejects missing fields, repeated columns, unknown keys, invalid row order and malformed xlsx files", async () => {
    const upload = file(await writeGradeWorkbook([], []));
    for (const mapping of ["{", "[]", "null", "{}", '{"code":"B","name":"b","positions":"C"}',
      '{"code":"A","name":"B","positions":"XFE"}', '{"code":"A","name":"B","positions":"C","unknown":"D"}']) {
      await expect(readGradeWorkbook(upload, { mapping })).rejects.toThrow(BadRequestException);
    }
    await expect(readGradeWorkbook(upload, { startRow: "12", endRow: "3" })).rejects.toThrow(BadRequestException);
    await expect(readGradeWorkbook(upload, {})).rejects.toThrow(BadRequestException);
    await expect(readGradeWorkbook(file(Buffer.from("invalid")), {})).rejects.toThrow(BadRequestException);
  });

  it("reports the Trial validation message when no step has been set up", () => {
    const cells = { code: "Q", name: "Q", positions: "Hành chính", status: "Không hoạt động" };
    const result = prepare([{ row: 2, cells }]);
    expect(result.groups.size).toBe(0);
    expect(result.issues).toEqual([{ row: 2, kind: "error", message: "Vui lòng thiết lập ít nhất một bậc lương." }]);
  });

  it("refuses a forged derived value and does not partially create an inconsistent scale", () => {
    const cells = { code: "Q", name: "Q", positions: "Hành chính", amount: "120", kind: "Theo hệ số", baseAmount: "100", coefficient: "1,25" };
    const bad = prepare([{ row: 2, cells }]);
    expect(bad.groups.size).toBe(0);
    expect(bad.issues[0].message).toContain("hệ số");
    const good = { ...cells, amount: "125" };
    const mixed = prepare([{ row: 2, cells: good }, { row: 3, cells: { ...good, name: "Khác" } }]);
    expect(mixed.groups.size).toBe(0);
    expect(mixed.issues.map(issue => issue.row)).toEqual([2, 3]);
  });
});
