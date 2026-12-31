export type AccountImportField = "username" | "employee";
export type AccountImportLine = Record<AccountImportField, string>;
export type AccountImportMapping = { field: AccountImportField | ""; column: string };

type Sheet = { rowCount: number; getRow(row: number): { getCell(column: string): { text: string } } };

export const maxAccountImportRows = 500;

// Reads the mapped columns from `from` to `to` (blank: the last row), skipping rows with neither value.
export function readAccountRows(sheet: Sheet, mapping: AccountImportMapping[], from: string, to: string): AccountImportLine[] {
  const columns = new Map(mapping.map(({ field, column }) => [field, column]));
  if (!columns.get("username") || !columns.get("employee") || columns.get("username") === columns.get("employee")) {
    throw new Error("Chọn cột khác nhau cho Tên đăng nhập và Email hoặc mã nhân sự.");
  }
  const first = Number(from);
  const last = Math.min(Number(to || sheet.rowCount), sheet.rowCount);
  if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first) throw new Error("Không tìm thấy dòng dữ liệu.");
  const rows: AccountImportLine[] = [];
  for (let index = first; index <= last; index++) {
    const row = sheet.getRow(index);
    const text = (field: AccountImportField) => String(row.getCell(columns.get(field)!).text ?? "").trim();
    const line = { username: text("username"), employee: text("employee") };
    if (line.username || line.employee) rows.push(line);
  }
  if (!rows.length) throw new Error("Không tìm thấy dòng dữ liệu.");
  if (rows.length > maxAccountImportRows) throw new Error(`Mỗi lần import tối đa ${maxAccountImportRows} dòng.`);
  return rows;
}

export function isStrongPassword(value: string) {
  return value.length >= 8 && [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z\d]/].filter((kind) => kind.test(value)).length >= 3;
}
