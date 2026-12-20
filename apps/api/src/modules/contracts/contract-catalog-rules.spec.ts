import { BadRequestException, ConflictException } from "@nestjs/common";
import * as ExcelJS from "exceljs";
import { CatalogIndex } from "./contract-catalog-rules";
import { salaryComponentKey } from "../attendance/attendance-template-finance";
import { catalogInput, readCatalogWorkbook, writeCatalogWorkbook } from "./contract-catalog-workbook";

function attachment(buffer: Buffer) {
  return { buffer, originalname: "qa.xlsx" } as Express.Multer.File;
}

async function load(buffer: Buffer) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  return workbook.worksheets[0];
}

describe("CT-17/18 shared salary component identity", () => {
  it("reserves normalized formula keys including old gross codes and generated allowance codes", () => {
    const index = new CatalogIndex([
      { code: "basic", name: "Lương cơ bản", kind: "salary" },
      { code: "SALARY_ALLOW_AN_CA", name: "Ăn theo ca", kind: "allowance" }
    ]);
    const alias = index.prepare("salary", { code: "CB", name: "Lương" });
    expect(alias.displayCode).toBe("CB");
    expect(salaryComponentKey(alias)).not.toBe("SALARY_TYPE_CB");
    expect(index.prepare("allowance", { name: "Ăn ca", amount: 0 })).toMatchObject({
      code: "an_ca_2", amount: 0, taxable: null, unit: null
    });
    expect(index.prepare("allowance", { name: "ăn  ca", amount: 1 }).code).toBe("an_ca_3");
    expect(index.prepare("salary", { code: "AN_CA_2", name: "Khác" }).code).not.toBe("AN_CA_2");
  });

  it("rejects changes to a referenced salary code but allows archiving with its previous default", () => {
    const previous = {
      id: "id", kind: "salary", code: "qa", name: "QA", amount: 180019, taxable: null, unit: null,
      used: true, system: false, status: "active", updatedAt: new Date()
    } as const;
    const index = new CatalogIndex([]);
    const updatedAt = previous.updatedAt.toISOString();
    expect(() => index.prepare("salary", { updatedAt, code: "QANEW" }, previous)).toThrow(ConflictException);
    expect(index.prepare("salary", { updatedAt, status: "archived" }, previous)).toMatchObject({
      status: "archived", code: "qa", amount: 180019
    });
  });
  it("uses the same formula identity for classic and contract components", () => {
    const index = new CatalogIndex([{ code: "QA-BONUS", name: "Thử", kind: "salary" }]);
    expect(() => index.identity("salary", { name: "Khác", code: "qa_bonus" })).toThrow(ConflictException);
    expect(() => index.identity("salary", { name: "Khác", code: "salary_type_" })).toThrow(BadRequestException);
    expect(index.identity("salary", { name: "QA bonus" }).code).toBe("qa_bonus_2");
    expect(index.identity("allowance", { name: "Đi lại" }).code).toBe("di_lai");
    expect(() => index.identity("allowance", { name: "đi   lại" })).toThrow(ConflictException);
    expect(index.prepare("allowance", { name: "đi   lại", amount: 1 }).code).toBe("di_lai_2");
    const linked = { id: "linked", kind: "salary", code: "original", name: "Lương", used: true };
    expect(() => index.identity("allowance", {}, linked)).toThrow(ConflictException);
  });
});

describe("CT-17/18 catalog Excel round trip", () => {
  it("keeps repeat codes visible in Excel and stable formula keys after removing a sibling", async () => {
    const index = new CatalogIndex([]);
    const input = { name: "QA CT18 D1927", code: "QACT18D1927" };
    const items = [input, input, { ...input, name: "QA CT18 E1927" }, { ...input, code: "QACT18E1927" }]
      .map((entry, i) => ({ ...index.prepare("salary", entry), id: "uuid-" + i, catalogNumber: i + 32 }));
    const repeated = new CatalogIndex(items).prepare("salary", input);
    expect(new Set([...items, repeated].map(salaryComponentKey)).size).toBe(5);
    const sheet = await load(await writeCatalogWorkbook("salary", items));
    expect(sheet.getColumn(1).values.slice(2)).toEqual([32, 33, 34, 35]);
    expect(sheet.getColumn(2).values.slice(2)).toEqual([input.code, input.code, input.code, "QACT18E1927"]);
    const prior = { ...items[1], code: input.code, used: true, system: false, updatedAt: new Date() };
    const alone = new CatalogIndex([]);
    expect(alone.prepare("salary", { ...input, amount: 9018 }, prior, items[1].code))
      .toMatchObject({ amount: 9018, code: items[1].code, displayCode: input.code });
    expect(() => alone.prepare("salary", { ...input, code: items[1].code }, prior, items[1].code)).toThrow(ConflictException);
  });

  it("retains allowance amounts as numeric cells, formatted rate, status, tax choice and column order", async () => {
    const item = new CatalogIndex([]).prepare("allowance", {
      name: "QA phụ cấp", amount: 170018, unit: "month", taxable: true
    });
    const buffer = await writeCatalogWorkbook("allowance", [{ ...item, id: "allowance-id" }]);
    const sheet = await load(buffer);
    expect(sheet.name).toBe("Sheet1");
    expect(sheet.autoFilter).toBe("A1:G2");
    expect(sheet.getRow(1).values).toEqual([undefined, "ID", "Tên phụ cấp", "Số tiền", "Chịu thuế", "Đơn vị", "Số tiền / Đơn vị", "Trạng thái"]);
    expect(sheet.getRow(2).values).toEqual([undefined, "allowance-id", item.name, 170018, "Có", "Tháng", "170,018 / Tháng", "Hoạt động"]);
    expect(sheet.getCell("B1").style).toMatchObject({
      font: { bold: true, name: "Arial", size: 11 }, alignment: { horizontal: "center", vertical: "middle", wrapText: true }
    });
    expect(sheet.getCell("G2").style).toMatchObject({
      border: { left: { style: "thin" } }, alignment: { horizontal: "left", vertical: "middle", wrapText: true }
    });
    const { rows: [saved] } = await readCatalogWorkbook("allowance", {}, attachment(buffer));
    expect(new CatalogIndex([]).prepare("allowance", catalogInput("allowance", saved))).toEqual(item);
  });

  it("preserves salary codes, text, null and grouped amounts, ignores the exported ID", async () => {
    const index = new CatalogIndex([]);
    const item = index.prepare("salary", { name: "=_x0041_", code: "0007", amount: 180019, status: "archived" });
    const second = index.prepare("salary", { name: "Trống", code: "A" });
    const buffer = await writeCatalogWorkbook("salary", [{ id: "qa1", ...item }, { id: "qa2", ...second }]);
    const sheet = await load(buffer);
    expect(sheet.autoFilter).toBe("A1:E3");
    expect(sheet.getRow(1).values).toEqual([undefined, "ID", "Mã hình thức lương", "Tên hình thức lương", "Số tiền", "Trạng thái"]);
    expect(sheet.getRow(2).values).toEqual([undefined, "qa1", "0007", item.name, "180,019", "Không hoạt động"]);
    expect(sheet.getCell("D3").value).toBeNull();
    const { rows: saved } = await readCatalogWorkbook("salary", {}, attachment(buffer));
    const next = new CatalogIndex([]);
    expect(saved.map(row => next.prepare("salary", catalogInput("salary", row)))).toEqual([item, second]);
  });

  it("identifies the missing required field in a contract import", () => {
    const line = { row: 2, values: [] };
    expect(() => catalogInput("salary", { ...line, cells: { name: "Test" } })).toThrow("Mã hình thức lương chưa nhập");
    expect(() => catalogInput("salary", { ...line, cells: { code: "QA", name: "  " } })).toThrow("Tên hình thức lương chưa nhập");
    expect(() => catalogInput("allowance", { ...line, cells: { amount: "13" } })).toThrow("Tên phụ cấp chưa nhập");
    expect(() => catalogInput("allowance", { ...line, cells: { name: "QA" } })).toThrow("Số tiền chưa nhập");
  });

  it("accepts remapped fields, rejects formulas, bad mappings and fractional currency", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Test");
    sheet.addRows([["Số tiền", "Phụ cấp"], ["12.345", "A"], [{ formula: "1+1", result: 2 }, "B"], ["0.123", "C"]]);
    const file = attachment(Buffer.from(await workbook.xlsx.writeBuffer()));
    const { fields, rows: [a, b, c] } = await readCatalogWorkbook("allowance", {
      mapping: JSON.stringify({ amount: "A", name: "B", unit: "C", status: "" })
    }, file);
    expect(fields).toEqual(["amount", "name", "unit"]);
    expect(a.values).toEqual(["12.345", "A", ""]);
    expect(catalogInput("allowance", a)).toMatchObject({ name: "A", amount: 12345, unit: "month" });
    expect(() => catalogInput("allowance", b)).toThrow(BadRequestException);
    expect(() => catalogInput("allowance", c)).toThrow(BadRequestException);
    for (const input of [{ mapping: "{}" }, { mapping: '{"name":"A","amount":"A"}' }, { startRow: "5", endRow: "3" }]) {
      await expect(readCatalogWorkbook("allowance", input, file)).rejects.toThrow(BadRequestException);
    }
  });
});
