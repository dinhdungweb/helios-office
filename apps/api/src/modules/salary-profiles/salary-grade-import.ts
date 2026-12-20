import { BadRequestException, PayloadTooLargeException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { encodeLevels, gradeBaseField } from "./salary-grade-rules";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";
import { normalizeHeader } from "../../common/import-export/spreadsheet";
import { CreateSalaryGradeDto, missingGradeLevel, type GradeLevelDto } from "./salary-grades.dto";
import { positionLabelKey, type GradePosition, type GradeSheetRow } from "./salary-grade-workbook";

export type GradeIssue = { row: number; message: string; kind: "skipped" | "error" };
export const duplicateGradeCode = "Mã ngạch đã tồn tại, hãy chọn mã khác.";
export type GradeCandidate = { codeKey: string; lines: number[]; dto: CreateSalaryGradeDto };
type Cells = GradeSheetRow["cells"];

const clean = (text: string) => text.normalize("NFC").trim().replace(/\s+/gu, " ");
const key = (text: string) => clean(text).toLocaleLowerCase("vi-VN");
const invalid = (message: string): never => { throw new BadRequestException(message); };

function positionResolver(positions: GradePosition[]) {
  const ids = new Map<string, string | null>();
  for (const position of positions) {
    const normalized = positionLabelKey(position.name);
    const ambiguous = ids.has(normalized) && ids.get(normalized) !== position.id;
    ids.set(normalized, ambiguous || position.status === "archived" ? null : position.id);
  }
  return (text = "") => {
    // Reserve a complete label even when inactive or ambiguous. Falling back
    // to splitting it can attach an entirely different set of positions.
    const entries = ids.has(positionLabelKey(text)) ? [text] :
      /[\r\n]/.test(text) ? text.split(/[\r\n]+/) : /[;|]/.test(text) ? text.split(/[;|]/) : text.split(",");
    const names = entries.map(positionLabelKey).filter(Boolean);
    if (!names.length) invalid("Chưa chọn vị trí áp dụng.");
    return [...new Set(names.map(name => ids.get(name) ||
      invalid("Không tìm thấy vị trí “" + name.slice(0, 200) + "”.")))];
  };
}

function amount(value?: string) {
  if (!value) return undefined;
  const raw = /^[1-9]\d{0,2}([., ])\d{3}(?:\1\d{3})*$/.test(value) ? value.replace(/[., ]/g, "") : value;
  if (!/^\d{1,12}$/.test(raw)) invalid("Mức lương phải là số nguyên không âm có tối đa 12 chữ số.");
  return Number(raw);
}

function toggle(value: string | undefined, active: boolean) {
  if (!value) return active;
  const text = normalizeHeader(value);
  if (["1", "yes", "true", "co", ...(active ? ["hoat dong", "active"] : [])].includes(text)) return true;
  if (["0", "no", "false", "khong", ...(active ? ["khong hoat dong", "archived", "inactive"] : [])].includes(text)) return false;
  return invalid(active ? "Trạng thái không hợp lệ." : "Quyền sửa số tiền trên hợp đồng không hợp lệ.");
}

function gradeKind(value?: string): CreateSalaryGradeDto["kind"] {
  const text = normalizeHeader(value ?? "").replace(/[–—]/g, "-");
  if (["", "fixed", "muc luong co dinh", "co dinh"].includes(text)) return "fixed";
  if (["range", "dai luong", "dai luong (min - max)", "dai luong (min-max)"].includes(text)) return "range";
  if (["coefficient", "theo he so", "he so"].includes(text)) return "coefficient";
  return invalid("Loại bậc lương không hợp lệ.");
}

function step(cells: Cells, index: number): GradeLevelDto {
  const { level, months, coefficient } = cells;
  if (level && !/^\d{1,3}$/.test(level)) invalid("Số bậc không hợp lệ.");
  if (months && !/^\d{1,4}$/.test(months)) invalid("Thời gian giữ bậc phải là số tháng.");
  if (coefficient && !/^\d{1,6}(?:[.,]\d{1,6})?$/.test(coefficient)) invalid("Hệ số không hợp lệ.");
  return {
    level: level ? Number(level) : index + 1, months: Number(months ?? 0),
    amount: amount(cells.amount), min: amount(cells.min), max: amount(cells.max),
    coefficient: coefficient ? Number(coefficient.replace(",", ".")) : undefined
  };
}

class InvalidGradeRow extends BadRequestException {
  constructor(readonly row: number, message: string) {
    super(message);
  }
}

function atRow<T>(row: number, check: () => T) {
  try {
    return check();
  } catch (error) {
    if (!(error instanceof BadRequestException)) throw error;
    throw new InvalidGradeRow(row, error.message);
  }
}

function rejectGrade(issues: GradeIssue[], lines: number[], error: unknown) {
  if (!(error instanceof BadRequestException)) throw error;
  for (const row of lines) {
    const message = error instanceof InvalidGradeRow && row !== error.row
      ? "Không nhập ngạch do lỗi ở hàng Excel " + error.row + "." : error.message;
    issues.push({ row, message, kind: "error" });
  }
}

function combined(rows: GradeSheetRow[], lookup: ReturnType<typeof positionResolver>) {
  const first = rows[0].cells;
  const name = clean(first.name ?? "");
  if (!first.code) invalid("Chưa nhập mã ngạch.");
  if (!name) invalid("Chưa nhập tên ngạch.");
  const positionIds = lookup(first.positions).sort();
  const kind = gradeKind(first.kind);
  const editable = toggle(first.editable, false);
  const active = toggle(first.status, true);
  const baseAmount = amount(first.baseAmount);
  if (!rows.some(({ cells }) => cells.level || cells.amount || cells.min || cells.max || cells.coefficient)) {
    invalid(missingGradeLevel);
  }
  const levels = rows.map(({ row, cells }, index) => atRow(row, () => {
    if (index && ((cells.name && clean(cells.name) !== name) ||
      (cells.description && cells.description !== first.description) ||
      (cells.positions && lookup(cells.positions).sort().join() !== positionIds.join()) ||
      (cells.kind && gradeKind(cells.kind) !== kind) || (cells.editable && toggle(cells.editable, false) !== editable) ||
      (cells.status && toggle(cells.status, true) !== active) || (cells.baseAmount && amount(cells.baseAmount) !== baseAmount))) {
      invalid("Các dòng cùng mã ngạch phải có cùng thông tin chung.");
    }
    return step(cells, index);
  }));
  if (kind !== "coefficient" && baseAmount != null) invalid("Chỉ nhập đơn giá cho ngạch theo hệ số.");
  const dto = plainToInstance(CreateSalaryGradeDto, {
    code: clean(first.code!), name, description: first.description ?? null, positionIds, kind, editable,
    status: active ? "active" : "archived", baseAmount, levels
  });
  const errors = validateSync(dto);
  if (errors.length) {
    const stepIndex = errors.find(error => error.property === "levels")?.children?.[0]?.property;
    if (stepIndex !== undefined && rows[Number(stepIndex)]) {
      throw new InvalidGradeRow(rows[Number(stepIndex)].row, "Kiểm tra số bậc, mức lương, hệ số và thời gian giữ bậc.");
    }
    invalid("Kiểm tra độ dài thông tin ngạch, số bậc, đơn giá và thời gian giữ bậc.");
  }
  return dto;
}

// A grade is indivisible. A malformed row cannot silently remove one level
// from a scale while leaving its other levels available for salary selection.
export function groupGradeRows(rows: GradeSheetRow[], positions: GradePosition[], existing: Set<string>) {
  const lookup = positionResolver(positions);
  const groups = new Map<string, GradeSheetRow[]>();
  const issues: GradeIssue[] = [];
  const candidates: GradeCandidate[] = [];
  for (const row of rows) {
    const codeKey = key(row.cells.code ?? "");
    if (!codeKey) {
      issues.push({ row: row.row, message: row.issue || "Chưa nhập mã ngạch.", kind: "error" });
      continue;
    }
    if (existing.has(codeKey)) {
      issues.push({ row: row.row, message: duplicateGradeCode, kind: "skipped" });
      continue;
    }
    const group = groups.get(codeKey);
    if (group) group.push(row);
    else groups.set(codeKey, [row]);
  }
  for (const [codeKey, group] of groups) {
    const lines = group.map(item => item.row);
    try {
      const invalidRow = group.find(item => item.issue);
      if (invalidRow?.issue) throw new InvalidGradeRow(invalidRow.row, invalidRow.issue);
      candidates.push({ codeKey, lines, dto: combined(group, lookup) });
    } catch (error) {
      rejectGrade(issues, lines, error);
    }
  }
  return { candidates, issues };
}

type PreparedGrade = {
  data: Prisma.SalaryGradeCreateManyInput;
  lines: number[];
  positionIds: string[];
  levels: Omit<Prisma.SalaryGradeLevelCreateManyInput, "gradeId">[];
};

export function prepareGradeImport(
  rows: GradeSheetRow[], positions: GradePosition[], existing: Set<string>, actor: string, pii: PiiCipherService
) {
  const { candidates, issues } = groupGradeRows(rows, positions, existing);
  const groups = new Map<string, PreparedGrade>();
  let relationCount = 0;
  for (const { codeKey, dto, lines } of candidates) {
    const { levels, positionIds, baseAmount, ...fields } = dto;
    try {
      // Reuse the salary rules for each individual step, retaining the source
      // row for its diagnostic. Reserve each level only once within this grade.
      const seen = new Set<number>();
      const encoded = levels.flatMap((level, index) => atRow(lines[index], () => {
        if (seen.has(level.level)) invalid("Số bậc trong cùng một ngạch không được trùng nhau.");
        seen.add(level.level);
        return encodeLevels(dto.kind, [level], pii, baseAmount);
      }));
      relationCount += positionIds.length;
      if (relationCount > 100_000) throw new PayloadTooLargeException("Tách tệp import thành các nhóm vị trí nhỏ hơn.");
      groups.set(codeKey, {
        data: {
          ...fields, codeKey, createdById: actor,
          baseAmount: baseAmount !== undefined ? pii.encryptAmount(baseAmount, gradeBaseField) : null
        }, lines, positionIds, levels: encoded
      });
    } catch (error) {
      rejectGrade(issues, lines, error);
    }
  }
  return { groups, issues };
}
