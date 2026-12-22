import type { CompensationImportRow } from "./compensatory-actions";

function dateOf(value: unknown) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "number" && value > 0 && value <= 73050)
    return new Date((Math.floor(value) - 25569) * 86400000).toISOString().slice(0, 10);
  const text = String(value ?? "").trim();
  const m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? m[3] + "-" + m[2].padStart(2, "0") + "-" + m[1].padStart(2, "0") : text;
}
export async function readRows(form: FormData, year: number) {
  const file = form.get("file") as File;
  if (!file || !file.name.toLowerCase().endsWith(".xlsx") || file.size > 5 * 1024 * 1024)
    throw Error("Chọn tệp .xlsx tối đa 5 MB.");
  const { Workbook } = await import("exceljs");
  const book = new Workbook();
  await book.xlsx.load(await file.arrayBuffer()).catch(() => {
    throw Error("Không đọc được tệp Excel.");
  });
  const sheet = book.worksheets[0];
  const from = Number(form.get("from")),
    to = Number(form.get("to")) || sheet?.rowCount;
  if (
    !sheet ||
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 1 ||
    to < from ||
    to - from >= 200 ||
    to > sheet.rowCount
  )
    throw Error("Chọn từ 1 đến 200 dòng có trong tệp.");
  const [code, date, hours] = ["code", "date", "hours"].map((k) => String(form.get(k)).trim().toUpperCase());
  if (![code, date, hours].every((key) => /^[A-Z]{1,2}$/.test(key)) || new Set([code, date, hours]).size !== 3)
    throw Error("Chọn ba cột khác nhau.");
  const rows: CompensationImportRow[] = [];
  for (let n = from; n <= to; n++) {
    const row = sheet.getRow(n);
    if (!row.hasValues) continue;
    const line = {
      code: row.getCell(code).text.trim(),
      date: dateOf(row.getCell(date).value),
      hours: Number(row.getCell(hours).text.trim().replace(",", ".")),
    };
    if (
      !line.code ||
      !Number.isFinite(Date.parse(line.date)) ||
      new Date(line.date).toISOString().slice(0, 10) !== line.date ||
      !/^\d{4}-\d{2}-\d{2}$/.test(line.date) ||
      !line.date.startsWith(year + "-") ||
      !row.getCell(hours).text.trim() ||
      !Number.isFinite(line.hours)
    )
      throw Error("Kiểm tra mã nhân sự, ngày trong năm " + year + " và số giờ ở dòng " + n + ".");
    rows.push(line);
  }
  if (!rows.length) throw Error("Tệp không có dữ liệu.");
  return { file: file.name, rows, operationId: crypto.randomUUID() };
}
