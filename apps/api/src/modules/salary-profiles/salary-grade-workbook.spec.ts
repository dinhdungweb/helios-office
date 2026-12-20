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
  it("exports Trial's filtered, unfrozen Sheet1 with styled blank cells and content-sized columns", async () => {
    const description = "Mô tả thử nghiệm ".repeat(18).trim();
    const buffer = await writeGradeWorkbook([{
      ...common, code: "NGACH-THU-01", description, kind: "fixed",
      levels: [{ level: 1, amount: 2100000, months: 6 }, { level: 2, amount: 2500000, months: 0 }]
    }], positions);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    expect(workbook.worksheets.map(sheet => sheet.name)).toEqual(["Sheet1"]);
    const sheet = workbook.worksheets[0];
    expect(sheet.autoFilter).toBe("A1:N3");
    expect((sheet.views ?? []).some(view => view.state === "frozen")).toBe(false);
    expect(sheet.columnCount).toBe(14);
    for (let column = 1; column <= 14; column++) {
      let longest = 0;
      for (let row = 1; row <= 3; row++) {
        const cell = sheet.getRow(row).getCell(column);
        longest = Math.max(longest, cell.text.length);
        expect(cell.font).toMatchObject({ name: "Arial", size: 11 });
        expect(Boolean(cell.font.bold)).toBe(row === 1);
        expect(cell.alignment).toMatchObject({
          horizontal: row === 1 ? "center" : "left", vertical: "middle", wrapText: true
        });
        for (const edge of ["top", "right", "bottom", "left"] as const) {
          expect(cell.border[edge]?.style).toBe("thin");
        }
      }
      expect(sheet.getColumn(column).width).toBeCloseTo(Math.min(255, Math.max(5, longest * 1.2)), 2);
    }
    expect(sheet.getCell("L2").text).toBe("6");
    expect(sheet.getCell("L3").text).toBe("");
    const rows = await readGradeWorkbook(file(buffer), {});
    expect(rows[1].cells.months).toBeUndefined();
    const result = prepare(rows);
    expect(result.issues).toEqual([]);
    expect(result.groups.get("ngach-thu-01")).toMatchObject({
      data: { description }, levels: [{ months: 6, amount: "sealed:2100000" }, { months: 0, amount: "sealed:2500000" }]
    });
  });

  it("keeps the filter on the fourteen headers for an empty catalogue", async () => {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await writeGradeWorkbook([], []) as unknown as ArrayBuffer);
    expect(workbook.worksheets[0].autoFilter).toBe("A1:N1");
    expect(workbook.worksheets[0].actualRowCount).toBe(1);
  });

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

  it("does not reassign inactive or ambiguous positions to active parts of their names", async () => {
    for (const separator of [", ", "; ", " | ", "\n"]) {
      const label = positions.map(position => position.name).join(separator);
      const inactive = { id: "old", name: label, status: "archived" as const };
      const catalog = [...positions, inactive];
      const rows = await readGradeWorkbook(file(await writeGradeWorkbook([{
        ...common, kind: "fixed", positionIds: ["old"], status: "archived", levels: [{ level: 1, amount: 500, months: 0 }]
      }], catalog)), {});
      const blocked = prepareGradeImport(rows, catalog, new Set(), "actor", pii);
      expect(blocked.groups.size).toBe(0);
      expect(blocked.issues[0].message).toContain("Không tìm thấy vị trí");
      const active = { ...inactive, status: "active" as const };
      const duplicate = { ...active, id: "copy", name: label.toLocaleUpperCase("vi-VN") };
      rows[0].cells.positions = label;
      for (const sameName of [[active, duplicate], [active, inactive], [inactive, duplicate]]) {
        const result = prepareGradeImport(rows, [...positions, ...sameName], new Set(), "actor", pii);
        expect(result.groups.size).toBe(0);
      }
      const restored = prepareGradeImport(rows, [...positions, active], new Set(), "actor", pii);
      expect(restored.groups.get("qa")?.positionIds).toEqual(["old"]);
    }
  });

  it("preserves multiline position identity and literal XLSX escape sequences in text", async () => {
    const catalog = [
      ...positions, { id: "comma", name: "Hành chính, Kỹ thuật" }, { id: "multiline", name: "Hành chính\nKỹ thuật" },
      { id: "literal", name: "QA_x0020_HR" }
    ];
    const fixed = { ...common, kind: "fixed", levels: [{ level: 1, amount: 100, months: 0 }] };
    const literal = { code: "G_x0020_T", name: "_x0041_", description: "_x0041__x0042_ = _x005F_" };
    const book = await writeGradeWorkbook([
      fixed, { ...fixed, code: "ONE", positionIds: ["multiline"] },
      { ...fixed, ...literal, positionIds: ["literal"] }
    ], catalog);
    const rows = await readGradeWorkbook(file(book), {});
    expect(rows[2].cells).toMatchObject({ ...literal, positions: "QA_x0020_HR" });
    const { groups, issues } = prepareGradeImport(rows, catalog, new Set(), "actor", pii);
    expect(issues).toEqual([]);
    expect(groups.get("qa")?.positionIds).toEqual(["first", "other"]);
    expect(groups.get("one")?.positionIds).toEqual(["multiline"]);
    expect(groups.get("g_x0020_t")?.positionIds).toEqual(["literal"]);
  });

  it("refuses fractions disguised as thousands without rejecting zero or correctly grouped VND", () => {
    const raw = ["0.125", "0,125", "00.125", "001,125", "0", "1.125.000", "1,125,000", "1 125 000"];
    const rows = raw.map((amount, index) => ({
      row: index + 2, cells: { code: String(index), name: "Kiểm tra", positions: "Hành chính", amount }
    }));
    const result = prepare(rows);
    expect(result.issues.map(item => item.row)).toEqual([2, 3, 4, 5]);
    expect([...result.groups.values()].map(group => group.levels[0].amount)).toEqual([
      "sealed:0", "sealed:1125000", "sealed:1125000", "sealed:1125000"
    ]);
  });

  it("identifies the actual faulty Excel row without importing the remaining steps of the grade", () => {
    const cells = { code: "G", name: "Sai một bậc", positions: "Hành chính", level: "1", amount: "100" };
    for (const error of [{ amount: "abc" }, { months: "1201" }, { level: "1" }, { min: "0" }]) {
      const result = prepare([
        { row: 3, cells }, { row: 12, cells: { ...cells, code: "OK" } },
        { row: 18, cells: { ...cells, level: "2", ...error } }
      ]);
      expect([...result.groups.keys()]).toEqual(["ok"]);
      expect(result.issues).toMatchObject([
        { row: 3, message: "Không nhập ngạch do lỗi ở hàng Excel 18." },
        { row: 18, message: expect.not.stringContaining("Không nhập ngạch") }
      ]);
    }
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
