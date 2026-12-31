type Sheet = { rowCount: number; getRow(row: number): { getCell(column: string): { text: string } } };
export type ColumnMapping = { field: string; column: string };

export const maxDepartmentRows = 100;
// Only this field carries 1Office's red star. A row without a title is reported in the result instead.
export const requiredDepartmentField = "Cấu trúc quyền";

// Reads the mapped columns from `from` to `to` (blank: the last row), skipping empty rows.
export function readDepartmentRows(sheet: Sheet, labels: string[], mapping: ColumnMapping[], from: string, to: string) {
  const fields = mapping.map(({ field }) => labels.indexOf(field));
  const columns = mapping.map(({ column }) => column);
  if (fields.includes(-1) || columns.some((column) => !column)) throw new Error("Chọn đủ trường dữ liệu và cột.");
  if (new Set(fields).size !== fields.length || new Set(columns).size !== columns.length) throw new Error("Không chọn trùng trường dữ liệu hoặc cột.");
  if (!fields.includes(labels.indexOf(requiredDepartmentField))) throw new Error(`Cần chọn trường ${requiredDepartmentField}.`);
  const first = Number(from);
  const last = Math.min(Number(to || sheet.rowCount), sheet.rowCount);
  if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first) throw new Error("Không tìm thấy dòng dữ liệu.");
  const rows: { cells: string[] }[] = [];
  for (let index = first; index <= last; index++) {
    const row = sheet.getRow(index);
    const cells = columns.map((column) => String(row.getCell(column).text ?? "").trim());
    if (cells.some(Boolean)) rows.push({ cells });
  }
  if (!rows.length) throw new Error("Không tìm thấy dòng dữ liệu.");
  if (rows.length > maxDepartmentRows) throw new Error(`Mỗi lần import tối đa ${maxDepartmentRows} dòng.`);
  return { fields, columns, rows };
}
