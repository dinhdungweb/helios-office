export type GradeLevel = {
  level: number; months: number; coefficient?: number; amount?: number; min?: number; max?: number;
};
export type SalaryGrade = {
  id: string; code: string; name: string; description: string | null;
  status: "active" | "archived"; editable: boolean; kind: "fixed" | "range" | "coefficient"; baseAmount?: number;
  levels: GradeLevel[]; positionIds: string[]; updatedAt: string;
};
export type SalaryGradeCatalog = { items: SalaryGrade[]; positions: {id: string; name: string; code: string}[] };
export type GradeChoice = Pick<SalaryGrade, "id" | "code" | "name" | "editable" | "kind" | "levels">;
export type PositionGrades = { items: GradeChoice[]; componentId: string | null };

const digits = new Intl.NumberFormat("vi-VN");
export function gradeOptions(data: PositionGrades) {
  return data.items.flatMap(grade => grade.levels.map(step => {
    const amount = step.amount != null ? digits.format(step.amount) : digits.format(step.min!) + " – " + digits.format(step.max!);
    return {
      value: grade.id + "/" + step.level,
      label: grade.code + " · Bậc " + step.level + " — " + amount,
      searchTerms: [grade.name, String(step.amount ?? step.min), String(step.max ?? "")],
      grade, step
    };
  }));
}

export type GradeImportSummary = {
  id: string; fileName: string; createdBy: string; createdAt: string; finishedAt: string;
  total: number; imported: number; importedGrades: number; skipped: number; failed: number;
};
export type GradeImportDetail = GradeImportSummary & {
  rows: Array<{row: number; values: string[]; messages: string[]; status: "success" | "skipped" | "error"}>;
};
