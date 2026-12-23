import * as ExcelJS from "exceljs";
import {
  LEAVE_IMPORT_FIELDS,
  type LeaveColumnMapping,
} from "./leave-report-format";
export async function mapLeaveWorkbook(
  bytes: ArrayBuffer,
  mapping: LeaveColumnMapping[],
  from: number,
  to?: number,
) {
  if (
    !Number.isInteger(from) ||
    from < 2 ||
    from > 1048576 ||
    (to !== undefined &&
      (!Number.isInteger(to) || to < from || to > 1048576)) ||
    !Array.isArray(mapping) ||
    mapping.length > 7 ||
    mapping.some(
      (m) =>
        !m ||
        !LEAVE_IMPORT_FIELDS.some((f) => f.value === m.field) ||
        typeof m.column !== "string" ||
        !/^[A-Z]{1,2}$/.test(m.column),
    )
  )
    throw new Error("Thông tin hàng/cột không hợp lệ.");
  if (
    new Set(mapping.map((m) => m.field)).size !== mapping.length ||
    !["code", "date"].every((f) => mapping.some((m) => m.field === f)) ||
    !mapping.some((m) => !["code", "date"].includes(m.field))
  )
    throw new Error(
      "Chọn mã nhân sự, ngày và ít nhất một trường số phép; mỗi trường chỉ chọn một lần.",
    );
  if (new Set(mapping.map(m => m.column)).size !== mapping.length)
    throw new Error("Mỗi cột Excel chỉ được dùng cho một trường.");
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  const sheet = book.worksheets[0];
  if (!sheet) throw new Error("File không có trang tính.");
  const last = Math.min(to ?? sheet.rowCount, sheet.rowCount);
  if (last < from) throw new Error("Khoảng hàng không có dữ liệu.");
  if (last - from + 1 > 5000) throw new Error("Mỗi lần nhập tối đa 5.000 hàng.");
  const output = new ExcelJS.Workbook(),
    target = output.addWorksheet("Bảng tổng hợp phép");
  target.addRow(
    mapping.map(
      (m) => LEAVE_IMPORT_FIELDS.find((f) => f.value === m.field)!.label,
    ),
  );
  for (let r = from; r <= last; r++)
    target.getRow(r).values = mapping.map((m) => {
      const v = sheet.getRow(r).getCell(m.column).value;
      if (v && typeof v === "object" && !(v instanceof Date)) {
        if ("result" in v) return v.result ?? null;
        if ("richText" in v) return v.richText.map((p) => p.text).join("");
        if ("text" in v) return v.text;
        return null;
      }
      return v;
    });
  return new Uint8Array(await output.xlsx.writeBuffer());
}
