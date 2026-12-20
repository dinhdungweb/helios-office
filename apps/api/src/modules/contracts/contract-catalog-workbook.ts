import { BadRequestException } from "@nestjs/common";
import * as ExcelJS from "exceljs";
import { columnNumber, normalizeHeader, validateMapping } from "../../common/import-export/spreadsheet";
import { inspectArchive } from "../salary-profiles/salary-grade-workbook";
import type { CatalogImport, CatalogItemInput, CatalogKind, CatalogUnit } from "./contract-catalogs.dto";
import type { CatalogData } from "./contract-catalog-rules";

export const maxCatalogBytes = 5 * 1024 * 1024;
const columns = {
  allowance: [["name", "Tên phụ cấp"], ["amount", "Số tiền"], ["taxable", "Chịu thuế"], ["unit", "Đơn vị"], ["status", "Trạng thái"]],
  salary: [["code", "Mã hình thức lương"], ["name", "Tên hình thức lương"], ["amount", "Số tiền"], ["status", "Trạng thái"]]
} as const;
type Field = (typeof columns)[CatalogKind][number][0];
type Cells = Partial<Record<Field, string>>;
export type CatalogSheetRow = { row: number; values: string[]; cells: Cells; issue?: string };
export type CatalogResult = { row: number; values: string[]; messages: string[]; status: "success" | "error" | "skipped" };
export function catalogFields(kind: CatalogKind) {
  return columns[kind].map(([field]) => field);
}
const unitNames = { day: "Ngày", month: "Tháng", year: "Năm" } as const;
const exportColumns = {
  salary: ["ID", "Mã hình thức lương", "Tên hình thức lương", "Số tiền", "Trạng thái"],
  allowance: ["ID", "Tên phụ cấp", "Số tiền", "Chịu thuế", "Đơn vị", "Số tiền / Đơn vị", "Trạng thái"]
};
const money = new Intl.NumberFormat("en-US");

export function catalogFileName(kind: CatalogKind) {
  return kind === "allowance" ? "loai_phu_cap.xlsx" : "hinh_thuc_luong.xlsx";
}

function mappingFor(kind: CatalogKind, input: CatalogImport) {
  const fromRow = Number(input.startRow ?? 2);
  const toRow = input.endRow ? Number(input.endRow) : null;
  const fields = columns[kind].map(([key, label]) => ({
    key, label, required: key === "name" || key === "code" || (kind === "allowance" && key === "amount")
  }));
  const invalid = () => new BadRequestException("Kiểm tra lại ánh xạ cột Excel.");
  if (fromRow > 1_048_576 || (toRow && toRow > 1_048_576)) throw new BadRequestException("Số hàng vượt giới hạn Excel.");
  let choices: unknown;
  try {
    choices = input.mapping === undefined
      ? Object.fromEntries(fields.map(({ key }, i) => [key, String.fromCharCode(65 + i)])) : JSON.parse(input.mapping);
  } catch { throw invalid(); }
  if (!choices || typeof choices !== "object" || Array.isArray(choices)) throw invalid();
  const mapping = Object.entries(choices).filter(([, value]) => value !== "").map(([field, value]) => {
    if (typeof value !== "string" || !fields.some(entry => entry.key === field)) throw invalid();
    const column = value.trim().toUpperCase();
    const index = columnNumber(column);
    if (!index || index > 16384) throw invalid();
    return { field: field as Field, column, index };
  });
  const errors = validateMapping({ fromRow, toRow, mapping }, fields);
  if (errors.length) throw new BadRequestException(errors[0]);
  return { fromRow, toRow, mapping };
}

export async function readCatalogWorkbook(kind: CatalogKind, input: CatalogImport, file?: Express.Multer.File) {
  if (!file?.buffer?.length) throw new BadRequestException("Chưa đính kèm file import.");
  if (!/\.xlsx$/i.test(file.originalname) || file.buffer.length > maxCatalogBytes) {
    throw new BadRequestException("Chọn tệp Excel .xlsx tối đa 5 MB.");
  }
  const { fromRow, toRow, mapping } = mappingFor(kind, input);
  await inspectArchive(file.buffer);
  const workbook = new ExcelJS.Workbook();
  try { await workbook.xlsx.load(file.buffer as unknown as ArrayBuffer); }
  catch { throw new BadRequestException("Không đọc được tệp Excel .xlsx."); }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BadRequestException("Không tìm thấy trang dữ liệu trong tệp.");
  // An explicit mapping always wins. Our own export includes two read-only
  // fields (ID and formatted rate), neither of which is an import value.
  const headers = exportColumns[kind];
  if (input.mapping === undefined && headers.every((label, i) => sheet.getRow(1).getCell(i + 1).text === label)) {
    for (const item of mapping) {
      const label = columns[kind].find(([key]) => key === item.field)![1];
      item.index = headers.indexOf(label) + 1;
    }
  }
  const last = Math.min(toRow ?? sheet.rowCount, sheet.rowCount);
  if (last - fromRow + 1 > 10_000) throw new BadRequestException("Chỉ nhập tối đa 10.000 dòng dữ liệu.");
  const fields = mapping.map(item => item.field);
  const result: CatalogSheetRow[] = [];
  let size = 0;
  for (let row = fromRow; row <= last; row++) {
    const line = sheet.findRow(row);
    if (!line?.hasValues) continue;
    const cells: Cells = {};
    let issue: string | undefined;
    for (const { field, index } of mapping) {
      const cell = line.findCell(index);
      if (!cell || cell.value == null) continue;
      if (typeof cell.value === "object" && !("richText" in cell.value)) {
        issue = "Ô " + cell.address + " phải chứa văn bản hoặc số, không dùng công thức.";
        continue;
      }
      if (typeof cell.value === "number" && field === "amount" && !Number.isSafeInteger(cell.value)) {
        issue = "Ô " + cell.address + " phải chứa số tiền nguyên.";
      }
      const text = cell.text.trim().normalize("NFC");
      if (text.includes("\0") || text.length > 32_767) issue = "Ô " + cell.address + " không hợp lệ.";
      size += text.length;
      if (size > 4 * 1024 * 1024) throw new BadRequestException("Tách tệp import thành các nhóm dữ liệu nhỏ hơn.");
      if (text) cells[field] = text;
    }
    if (issue || Object.keys(cells).length) {
      result.push({ row, cells, issue, values: fields.map(field => cells[field] ?? "") });
    }
  }
  if (!result.length) throw new BadRequestException("Không tìm thấy dữ liệu trong khoảng hàng đã chọn.");
  return { fields, rows: result };
}

export function catalogInput(kind: CatalogKind, { cells, issue }: CatalogSheetRow): CatalogItemInput {
  if (issue) throw new BadRequestException(issue);
  if (kind === "salary" && !cells.code?.trim()) throw new BadRequestException("Mã hình thức lương chưa nhập");
  if (!cells.name?.trim()) {
    throw new BadRequestException(kind === "salary" ? "Tên hình thức lương chưa nhập" : "Tên phụ cấp chưa nhập");
  }
  const amount = cells.amount;
  if (kind === "allowance" && !amount?.trim()) throw new BadRequestException("Số tiền chưa nhập");
  const raw = amount && /^[1-9]\d{0,2}([., ])\d{3}(?:\1\d{3})*$/.test(amount) ? amount.replace(/[., ]/g, "") : amount;
  if (raw && !/^\d{1,12}$/.test(raw)) throw new BadRequestException("Số tiền phải là số nguyên không âm, tối đa 12 chữ số.");
  const status = normalizeHeader(cells.status ?? "");
  const active = ["", "hoat dong", "1", "active"].includes(status);
  if (!active && !["khong hoat dong", "0", "archived", "inactive"].includes(status)) {
    throw new BadRequestException("Trạng thái không hợp lệ.");
  }
  const tax = normalizeHeader(cells.taxable ?? "");
  const taxable = ["co", "1", "true"].includes(tax);
  if (tax && !taxable && !["khong", "0", "false"].includes(tax)) throw new BadRequestException("Chịu thuế không hợp lệ.");
  const unit = (Object.keys(unitNames) as CatalogUnit[]).find(key =>
    normalizeHeader(unitNames[key]) === normalizeHeader(cells.unit ?? ""));
  if (cells.unit && !unit) throw new BadRequestException("Đơn vị phải là Ngày, Tháng hoặc Năm.");
  return {
    code: cells.code, name: cells.name ?? "", amount: raw ? Number(raw) : null,
    taxable: tax ? taxable : null, unit: unit ?? (kind === "allowance" ? "month" : null),
    status: active ? "active" : "archived"
  };
}

export async function writeCatalogWorkbook(kind: CatalogKind, items: (CatalogData & { id: string; catalogNumber?: number })[]) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sheet1", { properties: { defaultRowHeight: 18 } });
  const headers = exportColumns[kind];
  sheet.addRow(headers);
  for (const item of items) {
    const formatted = item.amount == null ? null : money.format(item.amount);
    const unit = item.unit ? unitNames[item.unit] : null;
    const status = item.status === "active" ? "Hoạt động" : "Không hoạt động";
    const tax = item.taxable == null ? null : item.taxable ? "Có" : "Không";
    const rate = formatted && unit ? formatted + " / " + unit : formatted;
    const number = item.catalogNumber ?? item.id;
    sheet.addRow(kind === "allowance"
      ? [number, item.name, item.amount, tax, unit, rate, status]
      : [number, item.displayCode ?? item.code, item.name, formatted, status]);
  }
  const edge = { style: "thin" } as const;
  const font = { name: "Arial", size: 11, family: 2, color: { theme: 1 } };
  const widths = headers.map(() => 5);
  sheet.eachRow((row, index) => {
    for (let i = 1; i <= headers.length; i++) {
      const cell = row.getCell(i);
      cell.font = index === 1 ? { ...font, bold: true } : font;
      cell.border = { left: edge, right: edge, top: edge, bottom: edge };
      cell.alignment = { vertical: "middle", horizontal: index === 1 ? "center" : "left", wrapText: true };
      widths[i - 1] = Math.max(widths[i - 1], Math.min(255, [...cell.text].length * 1.2));
      if (typeof cell.value === "string") cell.value = cell.value.replace(/_(?=x[0-9A-F]{4}_)/g, "_x005F_");
    }
  });
  widths.forEach((width, i) => { sheet.getColumn(i + 1).width = width; });
  sheet.autoFilter = { from: "A1", to: { row: sheet.rowCount, column: headers.length } };
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
