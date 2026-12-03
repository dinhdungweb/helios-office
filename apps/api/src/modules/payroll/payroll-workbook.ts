import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import * as ExcelJS from "exceljs";
import type { PayrollWorkbookDto } from "./payroll-workbook.dto";

export const PAYROLL_IMPORT_MAX_BYTES = 4 * 1024 * 1024;
const maxColumns = 64;
const maxRows = 5000;

type WorkbookRow = { row: number; code: string; name: string; gross: string | null; net: string; data: Record<string, string> };
export type ImportColumn = { key: string; label: string };
export type WorkbookIssue = { row: number; message: string };

export function columnNumber(address: string) {
  return [...address].reduce((result, letter) => result * 26 + letter.charCodeAt(0) - 64, 0);
}

export function valueOf(value: ExcelJS.CellValue): string {
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "string") return String(value).trim();
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (value && "result" in value) return valueOf(value.result);
  if (value && "richText" in value) return value.richText.map((part) => part.text).join("").trim();
  if (value && "text" in value) return value.text.trim();
  return "";
}

export function workbookAmount(value: ExcelJS.CellValue): string | null {
  const raw = valueOf(value);
  let plain = raw;
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(raw)) plain = raw.replaceAll(",", "");
  else if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(raw) || /^-?\d{1,3}(\.\d{3}){2,}$/.test(raw)) {
    plain = raw.replaceAll(".", "").replace(",", ".");
  } else if (/^-?\d+,\d+$/.test(raw)) plain = raw.replace(",", ".");
  if (!/^-?\d{1,15}(\.\d{1,4})?$/.test(plain)) return null;
  return new Prisma.Decimal(plain).toFixed();
}

export async function readPayrollWorkbookSheet(file: Buffer) {
  if (!file.length || file.length > PAYROLL_IMPORT_MAX_BYTES) throw new BadRequestException("Chọn tệp Excel .xlsx tối đa 4 MB.");
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(file as unknown as ArrayBuffer);
  } catch {
    throw new BadRequestException("Không đọc được tệp Excel .xlsx.");
  }
  const sheet = workbook.worksheets[0];
  if (!sheet || sheet.rowCount > maxRows || sheet.columnCount > maxColumns) {
    throw new BadRequestException("Trang đầu của tệp phải có tối đa 5.000 hàng và 64 cột.");
  }
  return sheet;
}

export async function parsePayrollWorkbook(file: Buffer, input: PayrollWorkbookDto) {
  const sheet = await readPayrollWorkbookSheet(file);
  const last = input.lastRow ?? sheet.rowCount;
  if (input.headerRow >= input.firstRow || last < input.firstRow || last > sheet.rowCount) {
    throw new BadRequestException("Kiểm tra lại hàng tiêu đề và khoảng hàng dữ liệu.");
  }
  const code = columnNumber(input.codeColumn);
  const name = columnNumber(input.nameColumn);
  const net = columnNumber(input.amountColumn);
  const gross = input.grossColumn ? columnNumber(input.grossColumn) : null;
  const mapped = [code, name, net, ...(gross ? [gross] : [])];
  const header = sheet.getRow(input.headerRow);
  if (new Set(mapped).size !== mapped.length || mapped.some((index) => index > maxColumns || !valueOf(header.getCell(index).value))) {
    throw new BadRequestException("Mỗi trường cần một cột riêng có tiêu đề trong tệp.");
  }

  const extraColumns: (ImportColumn & { index: number })[] = [];
  header.eachCell((cell, index) => {
    const label = valueOf(cell.value);
    if (label && !mapped.includes(index)) extraColumns.push({ key: `excel_${index}`, label: label.slice(0, 120), index });
  });
  const rows: WorkbookRow[] = [];
  const issues: WorkbookIssue[] = [];
  const seen = new Set<string>();
  for (let row = input.firstRow; row <= last; row += 1) {
    const excel = sheet.getRow(row);
    const codeText = valueOf(excel.getCell(code).value).toUpperCase();
    const nameText = valueOf(excel.getCell(name).value);
    const netValue = excel.getCell(net).value;
    if (!excel.hasValues) continue;
    const netAmount = workbookAmount(netValue);
    const grossAmount = gross ? workbookAmount(excel.getCell(gross).value) : null;
    if (!codeText || codeText.length > 80 || !nameText || nameText.length > 180 || netAmount === null || (gross && grossAmount === null)) {
      issues.push({ row, message: "Kiểm tra mã nhân sự, họ tên và các cột tiền dạng số." });
      continue;
    }
    if (seen.has(codeText)) {
      issues.push({ row, message: "Mã nhân sự trùng trong tệp." });
      continue;
    }
    seen.add(codeText);
    rows.push({
      row, code: codeText, name: nameText, gross: grossAmount, net: netAmount,
      data: Object.fromEntries(extraColumns.map(({ key, index }) => [key, valueOf(excel.getCell(index).value).slice(0, 500)]))
    });
  }
  if (!rows.length && !issues.length) throw new BadRequestException("Không tìm thấy dòng dữ liệu lương.");
  return { rows, issues, columns: extraColumns.map(({ key, label }) => ({ key, label })) };
}
