import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Prisma, SalaryGradeLevel, SalaryProfileLine } from "@prisma/client";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { grossSalaryCodes } from "../employee-fields/position-salary";
import type { GradeLevelDto } from "./salary-grades.dto";

export const gradeBaseField = { table: "SalaryGrade", column: "baseAmount" };
export const positionSalaryFields = {
  min: { table: "JobPositionSettings", column: "salaryMin" },
  max: { table: "JobPositionSettings", column: "salaryMax" }
};
export const gradeAmountFields = {
  amount: { table: "SalaryGradeLevel", column: "amount" },
  min: { table: "SalaryGradeLevel", column: "min" },
  max: { table: "SalaryGradeLevel", column: "max" }
};

function coefficientAmount(base: number | undefined, coefficient: number | undefined) {
  if (!base || !Number.isSafeInteger(base) || base < 1 || base > 999_999_999_999) {
    throw new BadRequestException("Nhập mức lương cơ sở dương, tối đa 12 chữ số.");
  }
  if (coefficient === undefined || !Number.isFinite(coefficient) || coefficient <= 0 ||
      !/^\d{1,6}(?:\.\d{1,6})?$/.test(String(coefficient))) {
    throw new BadRequestException("Nhập hệ số dương có tối đa 6 chữ số mỗi bên dấu thập phân.");
  }
  // Use millionths so an exact half đồng never rounds down from floating-point error.
  const factor = BigInt(Math.round(coefficient * 1_000_000));
  const derived = Number((BigInt(base) * factor + BigInt(500_000)) / BigInt(1_000_000));
  if (derived > 999_999_999_999) throw new BadRequestException("Mức lương sau khi nhân hệ số vượt quá 12 chữ số.");
  return derived;
}

export function encodeLevels(kind: string, levels: GradeLevelDto[], pii: PiiCipherService, baseAmount?: number) {
  if (new Set(levels.map(row => row.level)).size !== levels.length) {
    throw new BadRequestException("Số bậc trong cùng một ngạch không được trùng nhau.");
  }
  return levels.map(({ level, months, amount, min, max, coefficient }) => {
    if (kind === "coefficient") {
      const derived = coefficientAmount(baseAmount, coefficient);
      if (min !== undefined || max !== undefined || (amount !== undefined && amount !== derived)) {
        throw new BadRequestException("Mức lương phải bằng lương cơ sở nhân hệ số, làm tròn đến đồng.");
      }
      return { level, months, coefficient, amount: pii.encryptAmount(derived, gradeAmountFields.amount) };
    }
    if (coefficient !== undefined) throw new BadRequestException("Chỉ nhập hệ số cho ngạch theo hệ số.");
    if (kind === "fixed") {
      if (amount === undefined || min !== undefined || max !== undefined) {
        throw new BadRequestException("Mỗi bậc cố định cần một mức lương.");
      }
      return { level, months, amount: pii.encryptAmount(amount, gradeAmountFields.amount) };
    }
    if (amount !== undefined || min === undefined || max === undefined || min > max) {
      throw new BadRequestException("Khoảng lương cần đủ hai mức và mức tối thiểu không được vượt quá mức tối đa.");
    }
    return { level, months, min: pii.encryptAmount(min, gradeAmountFields.min), max: pii.encryptAmount(max, gradeAmountFields.max) };
  });
}

export function decodeLevel(row: SalaryGradeLevel, pii: PiiCipherService): GradeLevelDto {
  const { level, months, amount, min, max } = row;
  if (amount !== null && min === null && max === null) {
    return {
      level, months, amount: pii.decryptAmount(amount, gradeAmountFields.amount),
      ...(row.coefficient != null && { coefficient: Number(row.coefficient) })
    };
  }
  if (amount !== null || min === null || max === null) throw new ConflictException("Dữ liệu bậc lương chưa đầy đủ.");
  return { level, months, min: pii.decryptAmount(min, gradeAmountFields.min), max: pii.decryptAmount(max, gradeAmountFields.max) };
}

// Match the gross salary used by AT-26 and the monthly salary formulas. P1,
// net and allowances never become a gross amount via the grade picker.
export async function gradeComponentId(tx: Prisma.TransactionClient) {
  const components = await tx.salaryComponent.findMany({
    where: { kind: "salary", status: "active", code: { in: grossSalaryCodes, mode: "insensitive" } },
    select: { id: true, code: true }, orderBy: { id: "asc" }
  });
  for (const code of grossSalaryCodes) {
    const item = components.find(component => component.code.toLowerCase() === code);
    if (item) return item.id;
  }
  return null;
}

type Fields = Pick<SalaryProfileLine, "gradeId" | "gradeName" | "gradeCode" | "gradeLevel" | "gradePositionId">;
export function gradeSnapshot({ gradeId, gradeLevel, gradeName, gradeCode, gradePositionId }: Fields) {
  return gradeId ? { gradeId, gradeLevel, gradeName, gradeCode, gradePositionId } : undefined;
}

export const gradeColumns = {
  gradeId: true, gradeLevel: true, gradeName: true, gradeCode: true, gradePositionId: true
} as const;

export type GradeBinding = { componentId: string; snapshot: Fields };
type Employee = { positionId: string | null; salaryForm: string | null };
type DraftLine = { componentId: string; amount: number; gradeId?: string; gradeLevel?: number };
type Original = { effectiveFrom: Date; lines: (Fields & { componentId: string; amount: string })[] };

// Only authenticated catalogue values or a prior snapshot from this employee
// may be attached to a new line. The client never supplies grade names/codes.
export async function resolveSalaryGrade(
  tx: Prisma.TransactionClient, pii: PiiCipherService, employee: Employee,
  group: { effectiveFrom: string; lines: DraftLine[] }, previous?: Original
): Promise<GradeBinding | undefined> {
  const selected = group.lines.filter(line => line.gradeId !== undefined || line.gradeLevel !== undefined);
  if (selected.length > 1) throw new BadRequestException("Mỗi kỳ chỉ chọn một bậc lương vị trí.");
  const line = selected[0];
  const { positionId, salaryForm } = employee;
  if (!line && (salaryForm !== "grade" || !positionId)) return;

  // Do not reprice an unchanged historical gross line when HR revises a note
  // or allowance, even if the original grade is now inactive or was renamed.
  const sameDate = previous?.effectiveFrom.toISOString().slice(0, 10) === group.effectiveFrom;
  const unchanged = (draft: DraftLine) => sameDate && previous?.lines.find(prior =>
    prior.componentId === draft.componentId && (prior.gradeId ?? undefined) === draft.gradeId &&
    (prior.gradeLevel ?? undefined) === draft.gradeLevel &&
    pii.decryptAmount(prior.amount, { table: "SalaryProfileLine", column: "amount" }) === draft.amount);
  const gross = await tx.salaryComponent.findMany({
    where: { kind: "salary", status: "active", code: { in: grossSalaryCodes, mode: "insensitive" } }, select: { id: true }
  });
  const grossLines = group.lines.filter(item => gross.some(component => component.id === item.componentId));
  if (!line && (!grossLines.length || (grossLines.length === 1 && unchanged(grossLines[0])))) return;
  if (line && (grossLines.length !== 1 || grossLines[0] !== line)) {
    throw new BadRequestException("Bậc lương chỉ áp dụng cho một dòng lương cơ bản gross.");
  }
  const prior = line && unchanged(line);
  if (prior && prior.gradeId) {
    return { componentId: line.componentId, snapshot: gradeSnapshot(prior)! };
  }
  if (salaryForm !== "grade" || !positionId || (line && (!line.gradeId || !line.gradeLevel))) {
    throw new ConflictException("Kiểm tra lại vị trí và hình thức lương của nhân sự.");
  }
  const where = { status: "active" as const, positions: { some: { positionId, position: { status: "active" as const } } } };
  if (!line) {
    if (await tx.salaryGrade.findFirst({ where, select: { id: true } })) {
      throw new BadRequestException("Vui lòng chọn ngạch và bậc cho vị trí này.");
    }
    return;
  }
  // Serialize selection with settings changes. The editor already holds the
  // employee row lock, so a competing transfer cannot change the position.
  await tx.$queryRaw`SELECT "id" FROM "SalaryGrade" WHERE "id" = ${line.gradeId} FOR SHARE`;
  const grade = await tx.salaryGrade.findFirst({
    where: { ...where, id: line.gradeId }, select: {
      id: true, code: true, name: true, kind: true, editable: true, levels: { where: { level: line.gradeLevel } }
    }
  });
  if (!grade?.levels[0]) throw new ConflictException("Ngạch bậc không còn áp dụng cho vị trí này. Vui lòng tải lại.");
  const step = decodeLevel(grade.levels[0], pii);
  if (!grade.editable && line.amount !== (step.amount ?? step.min)) {
    throw new ConflictException("Số tiền phải khớp mức lương của bậc đã chọn.");
  }
  if (grade.kind === "range" && (line.amount < step.min! || line.amount > step.max!)) {
    throw new BadRequestException("Số tiền nằm ngoài khoảng của bậc lương đã chọn.");
  }
  return {
    componentId: line.componentId, snapshot: {
      gradeId: grade.id, gradeCode: grade.code, gradeName: grade.name, gradeLevel: step.level, gradePositionId: positionId
    }
  };
}
