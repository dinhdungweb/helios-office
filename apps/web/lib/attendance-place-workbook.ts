import { Workbook } from "exceljs";
import { headers, widths, cells, ddnsLabel, parsePlaceRow, mandatory, titles, type PlaceKind } from "./attendance-place-format";
import type { AttendanceLocationRecord, LocationTargets } from "./attendance-location-api";

export async function placeWorkbook(kind: PlaceKind, rows: AttendanceLocationRecord[], targets: LocationTargets) {
  const book = new Workbook();
  const sheet = book.addWorksheet(titles[kind]);
  const columns = headers[kind].map((header, i) => ({ header, width: Math.ceil(widths[kind][i + 1] / 7) }));
  if (kind === "wifi") columns.push({ header: ddnsLabel, width: 36 });
  sheet.columns = columns;
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  for (const row of rows) {
    const values = cells(row, targets, true);
    if (kind === "wifi") values.push(row.ddnsHost ?? "");
    sheet.addRow(values);
  }
  return book.xlsx.writeBuffer();
}

export async function readPlaceWorkbook(bytes: ArrayBuffer) {
  if (!bytes.byteLength || bytes.byteLength > 5 * 1024 * 1024) throw new Error("Chọn tệp Excel .xlsx tối đa 5 MB.");
  const book = new Workbook();
  await book.xlsx.load(bytes);
  const sheet = book.worksheets[0];
  if (!sheet || !sheet.actualRowCount) throw new Error("Tệp trống.");
  return sheet;
}

export function placeImportRows(
  sheet: Awaited<ReturnType<typeof readPlaceWorkbook>>,
  kind: PlaceKind,
  targets: LocationTargets,
  from: number,
  to: number | undefined,
  mapping: number[]
) {
  const end = Math.min(to ?? sheet.rowCount, sheet.rowCount);
  if (!Number.isInteger(from) || from < 1 || !Number.isInteger(end) || end < from || end - from >= 500)
    throw new Error("Chọn từ 1 đến 500 hàng hợp lệ.");
  const cols = mapping.filter(Boolean);
  if (cols.length !== new Set(cols).size) throw new Error("Mỗi cột chỉ dùng cho một trường.");
  for (const i of mandatory[kind]) {
    if (kind === "wifi" && i === 3 && mapping[8]) continue; // DDNS-only IP rows
    if (!mapping[i]) throw new Error("Chọn cột cho " + headers[kind][i] + ".");
  }
  return Array.from({ length: end - from + 1 }, (_, i) => {
    try {
      const row = sheet.getRow(from + i);
      const values = mapping.map((column) => {
        if (!column) return "";
        const cell = row.getCell(column);
        if (cell.formula || (cell.value && typeof cell.value === "object" && "error" in cell.value))
          throw new Error("Hãy chuyển công thức hoặc lỗi Excel thành giá trị trước khi nhập.");
        return cell.text;
      });
      return parsePlaceRow(kind, values, targets);
    } catch (err) {
      return { invalidRow: err instanceof Error ? err.message : "Dữ liệu không hợp lệ." };
    }
  });
}
