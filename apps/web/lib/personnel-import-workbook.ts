import type { CellValue } from "exceljs";

// Keep the source local. Only a new, values-only workbook containing the mapped
// cells is sent when the user explicitly opts in for an oversized export.
export async function readPersonnelWorkbook(file: File) {
  if (file.size > 80 * 1024 * 1024)
    throw new Error("File quá lớn để đọc trên trình duyệt. Hãy xuất lại không kèm ảnh.");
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
  const width = Math.max(120, ...Object.keys(headers).map((column) => sheet.getColumn(column).number));
  return { sheet, headers, width, last, records: key ? records : null, expected: named ? Number(named[1]) : null };
}

function plain(value: CellValue): CellValue {
  if (!value || typeof value !== "object" || value instanceof Date) return value;
  if ("text" in value) return value.text;
  if ("richText" in value) return value.richText.map((t) => t.text).join("");
  throw new Error("Cột đã chọn có công thức hoặc ô lỗi. Hãy chuyển thành giá trị trước khi nhập.");
}
export async function mappedWorkbook(file: File, columns: string[], from: number, to: number | null) {
  const { Workbook } = await import("exceljs");
  const { sheet } = await readPersonnelWorkbook(file);
  const result = new Workbook();
  const output = result.addWorksheet("Hồ sơ nhân sự");
  let count = 0;
  sheet.eachRow((row, index) => {
    if (index < from || (to !== null && index > to)) return;
    let populated = false;
    for (const col of columns) {
      if (!/^[A-Z]{1,3}$/.test(col)) throw new Error("Chọn đủ cột Excel.");
      const v = plain(row.getCell(col).value);
      if (v != null && v !== "") {
        output.getCell(col + index).value = v;
        populated = true;
      }
    }
    if (populated && ++count > 5000) throw new Error("File vượt quá 5.000 hồ sơ.");
  });
  if (!count) throw new Error("Không có dữ liệu trong các cột và hàng đã chọn.");
  const data = await result.xlsx.writeBuffer();
  if (data.byteLength >= 24 * 1024 * 1024) throw new Error("Dữ liệu đã chọn quá lớn. Hãy chia nhỏ khoảng hàng.");
  return new File([data], "ho-so-nhan-su.xlsx", {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
