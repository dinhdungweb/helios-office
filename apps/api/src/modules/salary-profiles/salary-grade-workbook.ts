import { BadRequestException } from "@nestjs/common";
import * as ExcelJS from "exceljs";
import { fromBuffer } from "yauzl";
import { columnNumber, validateMapping } from "../../common/import-export/spreadsheet";
import type { GradeIssue } from "./salary-grade-import";
import type { GradeLevelDto, ImportSalaryGradesDto } from "./salary-grades.dto";

export const MAX_GRADE_FILE_BYTES = 5 * 1024 * 1024;
const maxRows = 10_000;

const columns = [
  ["code", "Mã ngạch", 22], ["name", "Tên ngạch", 30], ["description", "Mô tả", 35],
  ["positions", "Áp dụng cho vị trí", 37], ["kind", "Loại bậc lương", 26],
  ["editable", "Cho phép sửa số tiền trên hợp đồng", 28], ["status", "Trạng thái", 22],
  ["level", "Bậc", 9], ["amount", "Mức lương (đ/tháng)", 24],
  ["min", "Lương Min", 20], ["max", "Lương Max", 20], ["months", "Thời gian giữ bậc", 21],
  ["baseAmount", "Đơn giá lương", 20], ["coefficient", "Hệ số", 15]
] as const;
type Field = (typeof columns)[number][0];
export type GradeSheetRow = { row: number; cells: Partial<Record<Field, string>>; issue?: string };
export type GradePosition = { id: string; name: string };

export function positionLabelKey(text: string) {
  return text.normalize("NFC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("vi-VN");
}

export function gradeUploadName(original: string) {
  // Multipart header parameters without an explicit charset are read as Latin-1.
  const utf8 = Buffer.from(original, "latin1").toString("utf8");
  const name = !utf8.includes("\uFFFD") && Buffer.from(utf8).toString("latin1") === original ? utf8 : original;
  return name.replace(/^.*[\\/]/, "").replace(/\p{Cc}/gu, "").normalize("NFC").slice(0, 250);
}

type Grade = {
  code: string; name: string; description: string | null; positionIds: string[]; kind: string;
  editable: boolean; status: string; levels: GradeLevelDto[]; baseAmount?: number;
};

function readMapping(input: ImportSalaryGradesDto) {
  const fromRow = Number(input.startRow ?? 2);
  const toRow = input.endRow ? Number(input.endRow) : null;
  if (fromRow > 1_048_576 || (toRow && toRow > 1_048_576)) {
    throw new BadRequestException("Số hàng vượt giới hạn của tệp Excel.");
  }
  const fields = columns.map(([key, label]) => ({ key, label, required: ["code", "name", "positions"].includes(key) }));
  const invalid = () => new BadRequestException("Kiểm tra lại ánh xạ cột Excel.");
  let choices: unknown;
  try {
    choices = input.mapping === undefined
      ? Object.fromEntries(fields.map(({ key }, index) => [key, String.fromCharCode(65 + index)]))
      : JSON.parse(input.mapping);
  } catch { throw invalid(); }
  if (!choices || typeof choices !== "object" || Array.isArray(choices)) throw invalid();
  const mapping = Object.entries(choices).filter(([, column]) => column !== "").map(([field, column]) => {
    if (typeof column !== "string" || !fields.some(item => item.key === field) ||
      !columnNumber(column) || columnNumber(column)! > 16384) throw invalid();
    return { field: field as Field, column: column.trim().toUpperCase() };
  });
  const errors = validateMapping({ mapping, fromRow, toRow }, fields);
  if (errors.length) throw new BadRequestException(errors[0]);
  return { fromRow, toRow, fields: mapping.map(({ field, column }) => ({ field, index: columnNumber(column)! })) };
}

// Validate compressed entries as streams before ExcelJS loads the workbook in memory.
async function inspectArchive(buffer: Buffer) {
  const invalid = () => new BadRequestException("Chọn tệp .xlsx hợp lệ, không chứa macro hoặc đối tượng nhúng.");
  await new Promise<void>((resolve, reject) => {
    fromBuffer(buffer, { lazyEntries: true, validateEntrySizes: true }, (error, zip) => {
      if (error || !zip) return reject(invalid());
      const entries = new Set<string>();
      let size = 0;
      const stop = () => { zip.close(); reject(invalid()); };
      zip.on("error", stop);
      zip.on("entry", entry => {
        size += entry.uncompressedSize;
        if (entries.has(entry.fileName) || size > 32 * 1024 * 1024 || entry.uncompressedSize > 16 * 1024 * 1024 ||
          (entry.generalPurposeBitFlag & 1) !== 0 || /(?:vbaProject\.bin|^xl\/(?:activeX|embeddings)\/)/i.test(entry.fileName)) {
          return stop();
        }
        entries.add(entry.fileName);
        if (entry.fileName.endsWith("/")) return zip.readEntry();
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) return stop();
          stream.on("error", stop);
          stream.on("end", () => zip.readEntry());
          stream.resume();
        });
      });
      zip.on("end", () => entries.has("xl/workbook.xml") ? resolve() : reject(invalid()));
      if (zip.entryCount > 512) return stop();
      zip.readEntry();
    });
  });
}

export async function readGradeWorkbook(file: Express.Multer.File | undefined, input: ImportSalaryGradesDto) {
  if (!file?.buffer?.length) throw new BadRequestException("Chưa đính kèm file import.");
  if (!/\.xlsx$/i.test(file.originalname) || file.buffer.length > MAX_GRADE_FILE_BYTES) {
    throw new BadRequestException("Chọn tệp Excel .xlsx tối đa 5 MB.");
  }
  const { fromRow, toRow, fields } = readMapping(input);
  await inspectArchive(file.buffer);
  const workbook = new ExcelJS.Workbook();
  try { await workbook.xlsx.load(file.buffer as unknown as ArrayBuffer); }
  catch { throw new BadRequestException("Không đọc được tệp Excel .xlsx."); }
  const sheet = workbook.worksheets[0];
  if (!sheet) throw new BadRequestException("Không tìm thấy trang dữ liệu trong tệp.");
  const last = Math.min(toRow ?? sheet.rowCount, sheet.rowCount);
  if (last - fromRow + 1 > maxRows) throw new BadRequestException("Chỉ nhập tối đa 10.000 dòng dữ liệu.");
  const rows: GradeSheetRow[] = [];
  let textSize = 0;
  for (let row = fromRow; row <= last; row++) {
    const line = sheet.findRow(row);
    if (!line?.hasValues) continue;
    const cells: GradeSheetRow["cells"] = {};
    let issue: string | undefined;
    for (const { field, index } of fields) {
      const cell = line.findCell(index);
      if (!cell || cell.value == null) continue;
      const value = cell.value;
      if (typeof value === "object" && !("richText" in value)) {
        issue = "Ô " + cell.address + " phải chứa văn bản hoặc số, không dùng công thức.";
        continue;
      }
      const text = cell.text.trim().normalize("NFC");
      textSize += text.length;
      if (textSize > 4 * 1024 * 1024) throw new BadRequestException("Tách tệp import thành các nhóm dữ liệu nhỏ hơn.");
      if (typeof value === "number" && ["amount", "min", "max", "baseAmount"].includes(field) && !Number.isSafeInteger(value)) {
        issue = "Ô " + cell.address + " phải chứa số tiền nguyên.";
      }
      if (text && (text.length > 32_767 || text.includes("\0"))) issue = "Ô " + cell.address + " không hợp lệ.";
      if (text) cells[field] = text;
    }
    if (issue || Object.keys(cells).length) rows.push({ row, cells, issue });
  }
  if (!rows.length) throw new BadRequestException("Không tìm thấy dữ liệu ngạch lương trong khoảng hàng đã chọn.");
  return rows;
}

export function gradeImportRows(rows: GradeSheetRow[], issues: GradeIssue[]) {
  const byRow = new Map(issues.map(issue => [issue.row, issue]));
  return rows.map(({ row, cells }) => {
    const issue = byRow.get(row);
    return {
      row, status: issue ? "error" : "success", values: columns.map(([field]) => cells[field] ?? ""),
      messages: issue ? [issue.message] : []
    };
  });
}

const kinds: Record<string, string> = {
  fixed: "Mức lương cố định", range: "Dải lương (Min – Max)", coefficient: "Theo hệ số"
};

export async function writeGradeWorkbook(grades: Grade[], positions: GradePosition[]) {
  const names = new Map(positions.map(position => [position.id, position.name]));
  const positionLabels = new Set(positions.map(position => positionLabelKey(position.name)));
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Ngạch bậc lương", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.columns = columns.map(([key, header, width]) => ({ key, header, width }));
  const header = sheet.getRow(1);
  header.height = 36;
  header.eachCell(cell => {
    cell.font = { name: "Arial", size: 10, bold: true };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE9EFF9" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  for (const grade of grades) {
    const selected = grade.positionIds.map(id => names.get(id) ?? "");
    const joined = selected.join(", ");
    const useLines = selected.length > 1 &&
      (selected.some(item => /[,;|]/.test(item)) || positionLabels.has(positionLabelKey(joined)));
    const common = {
      code: grade.code, name: grade.name, description: grade.description,
      positions: useLines ? selected.join("\n") : joined,
      kind: kinds[grade.kind], editable: grade.editable ? "Có" : "Không",
      status: grade.status === "active" ? "Hoạt động" : "Không hoạt động",
      baseAmount: grade.baseAmount
    };
    for (const step of grade.levels) {
      const row = sheet.addRow({ ...common, ...step });
      if (useLines) row.getCell("positions").alignment = { wrapText: true };
      for (const key of ["amount", "min", "max", "baseAmount"]) row.getCell(key).numFmt = "#,##0";
    }
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
