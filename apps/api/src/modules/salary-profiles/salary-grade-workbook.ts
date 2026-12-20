import { BadRequestException } from "@nestjs/common";
import * as ExcelJS from "exceljs";
import { fromBuffer } from "yauzl";
import { columnNumber, validateMapping } from "../../common/import-export/spreadsheet";
import type { GradeIssue } from "./salary-grade-import";
import type { GradeLevelDto, ImportSalaryGradesDto } from "./salary-grades.dto";

export const MAX_GRADE_FILE_BYTES = 5 * 1024 * 1024;
const maxRows = 10_000;

const columns = [
  ["code", "Mã ngạch"], ["name", "Tên ngạch"], ["description", "Mô tả"],
  ["positions", "Áp dụng cho vị trí"], ["kind", "Loại bậc lương"],
  ["editable", "Cho phép sửa số tiền trên hợp đồng"], ["status", "Trạng thái"],
  ["level", "Bậc"], ["amount", "Mức lương (đ/tháng)"],
  ["min", "Lương Min"], ["max", "Lương Max"], ["months", "Thời gian giữ bậc"],
  ["baseAmount", "Đơn giá lương"], ["coefficient", "Hệ số"]
] as const;
type Field = (typeof columns)[number][0];
export type GradeSheetRow = { row: number; cells: Partial<Record<Field, string>>; issue?: string };
export type GradePosition = { id: string; name: string; status?: "active" | "archived" };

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
export async function inspectArchive(buffer: Buffer) {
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

function positionList(selected: string[], labels: Set<string>) {
  if (selected.length < 2) return selected[0] ?? "";
  // The importer resolves a complete position name first. Use another
  // separator when a joined list would look like a single existing position.
  for (const separator of [", ", "\n", "; ", " | "]) {
    if (separator === ", " && selected.some(name => /[,;|]/.test(name))) continue;
    if (separator !== "\n" && selected.some(name => /[;|]/.test(name))) continue;
    const joined = selected.join(separator);
    if (!labels.has(positionLabelKey(joined))) return joined;
  }
  throw new BadRequestException("Không thể phân biệt danh sách vị trí với tên một vị trí. Hãy kiểm tra lại tên vị trí.");
}

export async function writeGradeWorkbook(grades: Grade[], positions: GradePosition[]) {
  const names = new Map(positions.map(position => [position.id, position.name.replace(/[\r\n]+/g, " ")]));
  const positionLabels = new Set(positions.map(position => positionLabelKey(position.name)));
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sheet1", { properties: { defaultRowHeight: 18 } });
  sheet.columns = columns.map(([key, header]) => ({ key, header }));
  for (const grade of grades) {
    const selected = grade.positionIds.map(id => names.get(id) ?? "");
    const common = {
      code: grade.code, name: grade.name, description: grade.description,
      positions: positionList(selected, positionLabels),
      kind: kinds[grade.kind], editable: grade.editable ? "Có" : "Không",
      status: grade.status === "active" ? "Hoạt động" : "Không hoạt động",
      baseAmount: grade.baseAmount
    };
    for (const step of grade.levels) {
      sheet.addRow({ ...common, ...step, months: step.months || undefined });
    }
  }
  // Trial sizes columns from the text, with borders even on the empty cells.
  const edge = { style: "thin" } as const;
  const border = { left: edge, right: edge, top: edge, bottom: edge };
  const font = { name: "Arial", size: 11, family: 2, color: { theme: 1 } };
  const widths = columns.map(() => 5);
  sheet.eachRow((row, index) => {
    for (let column = 1; column <= columns.length; column++) {
      const cell = row.getCell(column);
      cell.font = index === 1 ? { ...font, bold: true } : font;
      cell.border = border;
      cell.alignment = { vertical: "middle", horizontal: index === 1 ? "center" : "left", wrapText: true };
      const width = Math.min(255, [...cell.text].length * 12 / 10);
      widths[column - 1] = Math.max(widths[column - 1], width);
      // A literal _xHHHH_ in a name/code otherwise decodes as a Unicode
      // escape when the XLSX shared string is opened in Excel or ExcelJS.
      if (typeof cell.value === "string") cell.value = cell.value.replace(/_(?=x[0-9A-F]{4}_)/g, "_x005F_");
    }
  });
  widths.forEach((width, i) => { sheet.getColumn(i + 1).width = width; });
  sheet.autoFilter = { from: "A1", to: { row: sheet.rowCount, column: columns.length } };
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
