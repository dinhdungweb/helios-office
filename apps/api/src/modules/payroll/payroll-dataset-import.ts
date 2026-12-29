import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Transform, Type } from "class-transformer";
import { IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength } from "class-validator";
import type * as ExcelJS from "exceljs";
import { readPayrollWorkbookSheet, valueOf, workbookAmount } from "./payroll-workbook";

const maxLine = 1000;
const blankToUndefined = ({ value }: { value: unknown }) => value === "" ? undefined : value;
const trimmed = ({ value }: { value: unknown }) => typeof value === "string" ? value.trim() : value;

export class ImportPayrollDatasetDto {
  // The dataset picked in DATA; its content is replaced.
  @Transform(blankToUndefined) @IsOptional() @IsUUID() datasetId?: string;
  @Transform(trimmed) @IsString() @MinLength(1) @MaxLength(120) name!: string;
  @Transform(trimmed) @IsString() @Matches(/^[A-Za-z_][A-Za-z0-9_]{0,63}$/, { message: "Từ khóa đại diện chỉ gồm chữ không dấu, số và dấu gạch dưới." }) keyword!: string;
  @Type(() => Number) @IsInt() @Min(2) @Max(5000) firstRow!: number;
  @Transform(({ value }) => value === "" || value === undefined ? undefined : Number(value)) @IsOptional() @IsInt() @Min(2) @Max(5000) lastRow?: number;
}

function cellText(cell: ExcelJS.CellValue) {
  const value = cell && typeof cell === "object" && "result" in cell ? cell.result : cell;
  // Excel stores 0.1 + 0.2 style noise; ten decimals is plenty for money and rates.
  if (typeof value === "number") return new Prisma.Decimal(value).toDecimalPlaces(10).toFixed();
  const text = valueOf(cell);
  // Amounts typed as text (1,000,000). Codes such as 0012 keep their exact text.
  return /,|\..*\./.test(text) ? workbookAmount(text) ?? text : text;
}

export async function readPayrollDataset(file: Buffer, { firstRow, lastRow }: Pick<ImportPayrollDatasetDto, "firstRow" | "lastRow">) {
  if (lastRow !== undefined && lastRow < firstRow) throw new BadRequestException("Kiểm tra lại khoảng hàng dữ liệu.");
  const sheet = await readPayrollWorkbookSheet(file);
  const headers: { index: number; label: string }[] = [];
  sheet.getRow(1).eachCell((cell, index) => {
    const label = valueOf(cell.value).replace(/\s+/g, " ");
    if (!label) return;
    if (label.length > 200) throw new BadRequestException("Tiêu đề cột trong tệp tối đa 200 ký tự.");
    if (headers.some((header) => header.label.toUpperCase() === label.toUpperCase())) throw new BadRequestException(`Tiêu đề cột "${label}" bị trùng trong tệp.`);
    headers.push({ index, label });
  });
  if (!headers.length) throw new BadRequestException("Hàng đầu tiên của tệp phải là tiêu đề cột.");
  const rows: string[][] = [];
  for (let line = firstRow; line <= Math.min(lastRow ?? sheet.rowCount, sheet.rowCount, maxLine); line += 1) {
    const row = sheet.getRow(line);
    const cells = headers.map(({ index }) => cellText(row.getCell(index).value));
    if (cells.some((cell) => cell.length > 500)) throw new BadRequestException(`Giá trị tại hàng ${line} vượt quá 500 ký tự.`);
    if (cells.some(Boolean)) rows.push(cells);
  }
  if (!rows.length) throw new BadRequestException("Không tìm thấy dòng dữ liệu để nhập.");
  return { columns: headers.map(({ label }) => label), rows };
}
