import { BadRequestException } from "@nestjs/common";
import { columnNumber, readPayrollWorkbookSheet, valueOf, workbookAmount } from "./payroll-workbook";

const column = /^[A-Z]{1,2}$/;
const key = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;

type Mapping = { field: string; column: string; split: "all" | "first" | "last"; write: "overwrite" | "empty"; employeeVisible?: boolean };
type Options = { firstRow: number; lastRow?: number; codeColumn: string; mappings: Mapping[] };
export type FieldValue = Pick<Mapping, "field" | "split" | "write"> & { value: string; numeric: string | null; employeeVisible: boolean };
export type PayrollFieldImportRow = { line: number; code: string; values: FieldValue[] };

export async function readPayrollFieldImport(file: Buffer, encoded: string | undefined): Promise<PayrollFieldImportRow[]> {
  let options: Options;
  try {
    options = JSON.parse(encoded ?? "");
    if (!options || typeof options.codeColumn !== "string" || !column.test(options.codeColumn) || !Number.isInteger(options.firstRow) || options.firstRow < 2 ||
      (options.lastRow !== undefined && (!Number.isInteger(options.lastRow) || options.lastRow < options.firstRow)) ||
      !Array.isArray(options.mappings) || !options.mappings.length || options.mappings.length > 32 ||
      options.mappings.some((map) => !map || typeof map.field !== "string" || typeof map.column !== "string" ||
        !key.test(map.field) || !column.test(map.column) ||
        !["all", "first", "last"].includes(map.split) || !["overwrite", "empty"].includes(map.write) ||
        (map.employeeVisible !== undefined && typeof map.employeeVisible !== "boolean"))) throw new Error();
  } catch {
    throw new BadRequestException("Kiểm tra thông tin hàng và ánh xạ cột Excel.");
  }
  const { mappings, firstRow } = options;
  const sheet = await readPayrollWorkbookSheet(file);
  const lastRow = options.lastRow ?? sheet.rowCount;
  const indexes = [columnNumber(options.codeColumn), ...mappings.map((map) => columnNumber(map.column))];
  if (lastRow > sheet.rowCount || lastRow < firstRow || lastRow - firstRow >= 1000 ||
    indexes.some((index) => index > sheet.columnCount || !valueOf(sheet.getRow(1).getCell(index).value)) ||
    new Set(mappings.map((map) => map.field)).size !== mappings.length || indexes.slice(1).includes(indexes[0])) {
    throw new BadRequestException("Mỗi trường chỉ được chọn một lần. Kiểm tra tiêu đề cột và khoảng tối đa 1.000 hàng.");
  }
  const seen = new Set<string>();
  const rows: PayrollFieldImportRow[] = [];
  for (let line = firstRow; line <= lastRow; line += 1) {
    const row = sheet.getRow(line);
    if (!row.hasValues) continue;
    const code = valueOf(row.getCell(indexes[0]).value).toUpperCase();
    if (!code || code.length > 80 || seen.has(code)) throw new BadRequestException(`Hàng ${line} thiếu mã nhân sự hoặc trùng mã.`);
    seen.add(code);
    const values = mappings.flatMap(({ field, split, write, employeeVisible = false }, index) => {
      const cell = row.getCell(indexes[index + 1]).value;
      const value = valueOf(cell);
      if (value.length > 500) throw new BadRequestException(`Giá trị tại hàng ${line} vượt quá 500 ký tự.`);
      return value ? [{ field, split, write, value, numeric: workbookAmount(cell), employeeVisible }] : [];
    });
    if (values.length) rows.push({ line, code, values });
  }
  if (!rows.length) throw new BadRequestException("Không tìm thấy giá trị để nhập.");
  return rows;
}
