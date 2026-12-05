import * as ExcelJS from "exceljs";
import { DEVICE_IMPORT_FIELDS, type DeviceImportMapping } from "./attendance-device-import-format";

// Convert only the selected cells to the existing importer format. Keep original row numbers
// so validation errors refer to the user's workbook. Formula text is never copied or evaluated.
export async function mapDeviceWorkbook(bytes: ArrayBuffer, mapping: DeviceImportMapping[], from: number, to?: number) {
  if (!Number.isInteger(from) || from < 2 || from > 1_048_576 || to !== undefined && (!Number.isInteger(to) || to < from || to > 1_048_576)) throw new Error("Khoảng hàng không hợp lệ.");
  if (!Array.isArray(mapping) || mapping.length > DEVICE_IMPORT_FIELDS.length || mapping.some(m => !m || typeof m.field !== "string" || typeof m.column !== "string" || !DEVICE_IMPORT_FIELDS.some(f => f.key === m.field) || !/^[A-Z]{1,2}$/.test(m.column))) throw new Error("Ánh xạ cột không hợp lệ.");
  if (new Set(mapping.map(m => m.field)).size !== mapping.length) throw new Error("Mỗi trường dữ liệu chỉ được chọn một lần.");
  for (const field of DEVICE_IMPORT_FIELDS) if ("required" in field && field.required && !mapping.some(m => m.field === field.key)) throw new Error(`Chọn cột cho ${field.header}.`);
  const book = new ExcelJS.Workbook(); await book.xlsx.load(bytes);
  const sheet = book.worksheets[0]; if (!sheet) throw new Error("File không có trang tính.");
  const last = Math.min(to ?? sheet.rowCount, sheet.rowCount);
  if (last < from) throw new Error("Khoảng hàng không có dữ liệu.");
  if (last - from + 1 > 5000) throw new Error("Mỗi lần nhập tối đa 5.000 hàng.");
  const output = new ExcelJS.Workbook(); const target = output.addWorksheet("Máy chấm công");
  const writable = mapping.filter(m => !DEVICE_IMPORT_FIELDS.some(f => f.key === m.field && "computed" in f && f.computed));
  target.addRow(writable.map(m => DEVICE_IMPORT_FIELDS.find(f => f.key === m.field)!.header));
  for (let row = from; row <= last; row++) {
    const values = writable.map(m => {
      const cell = sheet.getRow(row).getCell(m.column); const value = cell.value;
      if (value && typeof value === "object" && !(value instanceof Date)) {
        if ("result" in value) return value.result ?? null;
        if ("richText" in value) return value.richText.map(p => p.text).join("");
        if ("text" in value) return value.text;
        return null;
      }
      return value;
    });
    target.getRow(row).values = values;
  }
  return Buffer.from(await output.xlsx.writeBuffer());
}

export async function deviceImportTemplate() {
  const book = new ExcelJS.Workbook(); const sheet = book.addWorksheet("Máy chấm công");
  sheet.columns = DEVICE_IMPORT_FIELDS.filter(f => "required" in f && f.required).map(f => ({ header: `${f.header} *`, key: f.key, width: 25 }));
  sheet.getRow(1).font = { bold: true }; sheet.views = [{state:"frozen", ySplit:1}];
  return Buffer.from(await book.xlsx.writeBuffer());
}
