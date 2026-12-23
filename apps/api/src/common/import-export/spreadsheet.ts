import {collectImages,type ImageOptions} from "./sheet-images";
import * as ExcelJS from "exceljs";
import type { CellValue, ExportSheet, MappingField, MappingOptions, SheetColumn, SheetRow } from "./import-export.types";

export const XLSX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// "Mã vị trí *" and "ma vi tri" match: case, accents, spacing and the required-marker are ignored.
export function normalizeHeader(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/\*/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function cellValue(value: ExcelJS.CellValue): CellValue {
  if (value === null || value === undefined) return null;
  if (value instanceof Date || typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
  if (typeof value === "object") {
    if ("richText" in value) return cellValue(value.richText.map((part) => part.text).join(""));
    if ("text" in value && typeof value.text === "string") return cellValue(value.text);
    if ("result" in value) return cellValue(value.result as ExcelJS.CellValue);
    if ("error" in value) return null;
  }
  return null;
}

export type ParsedSheet = { rows: SheetRow[]; missingColumns: SheetColumn[] };

// "A" → 1, "AB" → 28, as Excel numbers its columns.
export function columnNumber(letters: string) {
  const text = letters.trim().toUpperCase();
  if (!/^[A-Z]{1,3}$/.test(text)) return null;
  return [...text].reduce((total, letter) => total * 26 + (letter.charCodeAt(0) - 64), 0);
}

// Checks what the user chose on a mapping import, so the worker reads a file it can trust.
export function validateMapping(options: MappingOptions, fields: readonly MappingField[]) {
  const errors: string[] = [];
  if (!Number.isInteger(options.fromRow) || options.fromRow < 1) errors.push("Từ hàng phải là số hàng từ 1 trở lên.");
  if (options.toRow !== null && (!Number.isInteger(options.toRow) || options.toRow < options.fromRow)) errors.push("Đến hàng phải là số hàng không nhỏ hơn Từ hàng.");
  const byField = new Map<string, string>();
  const usedColumns = new Map<string, string>();
  for (const pair of options.mapping) {
    const field = fields.find((item) => item.key === pair.field);
    if (!field) { errors.push(`Trường "${pair.field}" không có trong danh sách.`); continue; }
    if (byField.has(pair.field)) { errors.push(`Trường "${field.label}" được chọn hai lần.`); continue; }
    if (!columnNumber(pair.column)) { errors.push(`Cột "${pair.column}" không hợp lệ.`); continue; }
    const taken = usedColumns.get(pair.column.toUpperCase());
    if (taken) { errors.push(`Cột ${pair.column.toUpperCase()} được chọn cho cả "${taken}" và "${field.label}".`); continue; }
    usedColumns.set(pair.column.toUpperCase(), field.label);
    byField.set(pair.field, pair.column);
  }
  for (const field of fields) {
    if (field.required && !byField.has(field.key)) errors.push(`Chưa chọn cột cho trường "${field.label}".`);
  }
  return errors;
}

// Reads the rows the user asked for, each value keyed by the field mapped to that column.
export async function readMappedSheet(buffer: Buffer, options: MappingOptions & ImageOptions): Promise<SheetRow[]> {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  } catch (cause) {
    // The worker displays the message in import history. Keep parser internals out of it.
    throw new Error(
      "Không đọc được tệp Excel. Hãy mở tệp bằng Excel hoặc LibreOffice Calc, lưu lại dưới dạng .xlsx không đặt mật khẩu rồi nhập lại.",
      { cause },
    );
  }
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const columns = options.mapping.map((pair) => ({ field: pair.field, index: columnNumber(pair.column)! }));
  const images=collectImages(workbook,sheet,columns,options.fromRow,options.toRow,options);
  const last = Math.min(options.toRow ?? sheet.rowCount, sheet.rowCount);
  const rows: SheetRow[] = [];
  for (let number = options.fromRow; number <= last; number += 1) {
    const excelRow = sheet.getRow(number);
    const values: Record<string, CellValue> = {};
    for (const column of columns) values[column.field] = cellValue(excelRow.getCell(column.index).value);
    const pictures=images.get(number);
    if (!pictures && Object.values(values).every((value) => value === null)) continue;
    rows.push({ row: number, values,...(pictures?{images:pictures}:{}) });
  }
  return rows;
}

// Reads the first worksheet: row 1 holds headers, data starts at row 2. Blank rows are skipped,
// and so is the template's guidance row (every cell equal to the column's example).
export async function readSheet(buffer: Buffer, columns: readonly SheetColumn[]): Promise<ParsedSheet> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];

  if (!sheet) {
    return { rows: [], missingColumns: columns.filter((column) => column.required) };
  }

  const byHeader = new Map<string, SheetColumn>();
  for (const column of columns) {
    for (const text of [column.header, column.key, ...(column.aliases ?? [])]) {
      byHeader.set(normalizeHeader(text), column);
    }
  }

  const columnAt = new Map<number, SheetColumn>();
  sheet.getRow(1).eachCell((cell, index) => {
    const column = byHeader.get(normalizeHeader(String(cellValue(cell.value) ?? "")));
    if (column && ![...columnAt.values()].includes(column)) columnAt.set(index, column);
  });

  const found = new Set(columnAt.values());
  const missingColumns = columns.filter((column) => column.required && !found.has(column));
  const rows: SheetRow[] = [];

  sheet.eachRow({ includeEmpty: false }, (excelRow, rowNumber) => {
    if (rowNumber === 1) return;
    const values: Record<string, CellValue> = {};
    for (const [index, column] of columnAt) {
      values[column.key] = cellValue(excelRow.getCell(index).value);
    }

    const filled = Object.entries(values).filter(([, value]) => value !== null);
    if (filled.length === 0) return;
    const isGuidance = filled.every(([key, value]) => {
      const example = columns.find((column) => column.key === key)?.example;
      return example !== undefined && String(value) === example;
    });
    if (isGuidance) return;

    rows.push({ row: rowNumber, values });
  });

  return { rows, missingColumns };
}

// Header row (bold, frozen), then one row per record. `withExamples` adds the guidance row used by
// import templates.
export async function writeSheet(
  title: string,
  columns: readonly SheetColumn[],
  rows: Array<Record<string, CellValue>>,
  options: { withExamples?: boolean } = {}
) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Helios Office";
  addSheet(workbook, title, columns, rows, options);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

// Machine and automatic attendance lists size only values visible in the export.
export function attendanceListColumns(
  fields: readonly SheetColumn[],
  rows: Array<Record<string, CellValue>>,
) {
  return fields.map(field => {
    // Preserve the UUID in the cell but size the ID column like Trial's short numeric identifier.
    const size = field.key === "employeeId" ? field.header.length : rows.reduce(
      (max, row) => Math.max(max, String(row[field.key] ?? "").length), field.header.length,
    );
    return { ...field, width: Math.min(60, Math.max(10, (size * 12 + 20) / 10)) };
  });
}

// Several sheets in one workbook (exports whose columns depend on the data).
export async function writeWorkbook(sheets: ExportSheet[]) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Helios Office";
  for (const sheet of sheets) {
    if (!sheet.headerGroups?.length) {
      addSheet(workbook, sheet.title, sheet.columns, sheet.rows);
      if (sheet.layout === "attendance-list") {
        const tab = workbook.worksheets[workbook.worksheets.length - 1];
        tab.columns.forEach(column => {
          column.font = { name: "Arial", size: 11 };
          column.alignment = { wrapText: true };
        });
        tab.getRow(1).font = { name: "Arial", size: 11, bold: true };
      }
      continue;
    }
    const leaveReport = sheet.layout === "leave-report";
    const tab = workbook.addWorksheet(sheet.title.slice(0,31), leaveReport ? {} : {views:[{state:"frozen",ySplit:2}]});
    tab.columns = sheet.columns.map(c=>({key:c.key,width:c.width ?? Math.max(14,c.header.length+4)}));
    for (let col=1; col<=sheet.columns.length; col++) {
      const group=sheet.headerGroups.find(g=>g.first<=col && col<=g.last);
      const header=sheet.columns[col-1].header;
      if (group) {
        if (group.first===col) {
          tab.mergeCells(1,col,1,group.last);
          tab.getCell(1,col).value=group.title;
        }
        tab.getCell(2,col).value=header;
      } else {
        tab.mergeCells(1,col,2,col);
        tab.getCell(1,col).value=header;
      }
    }
    tab.addRows(sheet.rows);
    if (leaveReport) {
      const edge = { style: "thin" } as const;
      const border = { left: edge, right: edge, top: edge, bottom: edge };
      tab.columns.forEach(column => {
        column.font = { name: "Arial", size: 11 };
        column.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
        column.border = border;
      });
    }
    for(const i of [1,2]) {
      const row=tab.getRow(i);
      row.font=leaveReport ? {name:"Arial",size:11,bold:true} : {bold:true};
      row.alignment={horizontal:"center",vertical:"middle",wrapText:true};
      if (!leaveReport) row.height=24;
    }
    for(const col of sheet.columns)
      if(sheet.rows.some(r=>r[col.key] instanceof Date)) tab.getColumn(col.key).numFmt="dd/mm/yyyy";
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

function addSheet(
  workbook: ExcelJS.Workbook,
  title: string,
  columns: readonly SheetColumn[],
  rows: Array<Record<string, CellValue>>,
  options: { withExamples?: boolean } = {}
) {
  const sheet = workbook.addWorksheet(title.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });

  sheet.columns = columns.map((column) => ({
    header: column.required ? `${column.header} *` : column.header,
    key: column.key,
    width: column.width ?? Math.max(14, column.header.length + 4)
  }));
  sheet.getRow(1).font = { bold: true };

  if (options.withExamples) {
    const guidance = sheet.addRow(Object.fromEntries(columns.map((column) => [column.key, column.example ?? null])));
    guidance.font = { italic: true, color: { argb: "FF808080" } };
  }
  for (const row of rows) {
    sheet.addRow(row);
  }
  for (const column of columns) {
    if (rows.some((row) => row[column.key] instanceof Date)) {
      sheet.getColumn(column.key).numFmt = "dd/mm/yyyy";
    }
  }
}

// Cell helpers for handlers' validate().
export function textCell(value: CellValue) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).trim() || null;
}

export function dateCell(value: CellValue): Date | null | "invalid" {
  if (value === null) return null;
  if (value instanceof Date) return value;
  const text = String(value).trim();
  const vn = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const [year, month, day] = vn ? [vn[3], vn[2], vn[1]] : iso ? [iso[1], iso[2], iso[3]] : [];
  if (!year) return "invalid";
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return date.getUTCMonth() === Number(month) - 1 ? date : "invalid";
}
