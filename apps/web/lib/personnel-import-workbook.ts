import { MAX_IMPORT_BYTES } from "./import-size";

// Inspect the first worksheet locally, then upload the original bytes unchanged.
export async function readPersonnelWorkbook(file: File) {
  if (file.size > MAX_IMPORT_BYTES) throw new Error("File vượt quá 100 MB.");
  const { Workbook } = await import("exceljs");
  const book = new Workbook();
  await book.xlsx.load(await file.arrayBuffer());
  const sheet = book.worksheets[0];
  if (!sheet) throw new Error("File không có bảng dữ liệu.");
  const headers: Record<string, string> = {};
  let last = 1;
  sheet.eachRow((row, index) => {
    if (index === 1)
      row.eachCell((cell) => {
        headers[cell.address.replace(/\d+$/, "")] = cell.text.trim();
      });
    else if (row.hasValues) last = index;
  });
  const named = /^(\d+)-ban-ghi-/i.exec(file.name);
  const key = Object.keys(headers).find((column) => headers[column].toLowerCase() === "mã ns");
  let records = 0;
  if (key)
    sheet.eachRow((row, index) => {
      if (index > 1 && row.getCell(key).text.trim()) records++;
    });
  const anchors = new Map<string, { column: string; row: number; count: number }>();
  let width = Math.max(120, sheet.columnCount);
  for (const { range } of sheet.getImages()) {
    const row = range.tl.nativeRow + 1,
      col = range.tl.nativeCol + 1;
    if (row < 2) continue;
    const column = sheet.getColumn(col).letter,
      cell = column + row;
    const anchor = anchors.get(cell) ?? { column, row, count: 0 };
    anchor.count++;
    anchors.set(cell, anchor);
    width = Math.max(width, col);
  }
  const pictures = [...anchors.values()];
  return { pictures, headers, width, last, records: key ? records : null, expected: named ? Number(named[1]) : null };
}
