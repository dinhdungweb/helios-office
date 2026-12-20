import type { PositionGrades } from "./personnel-grades";

export type ContractStep = { id: string; level: number; min?: number; max?: number; editable: boolean };

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 6 });

export function contractGradeOptions(catalog: PositionGrades) {
  return catalog.items.flatMap(grade => grade.levels.map(step => {
    const factor = step.coefficient == null ? "" : " · HS " + number.format(step.coefficient);
    const rate = step.amount != null ? number.format(step.amount) : number.format(step.min!) + " – " + number.format(step.max!);
    return {
      value: grade.id + "/" + step.level,
      label: grade.code + " · Bậc " + step.level + factor + " — " + rate,
      searchTerms: [grade.name, String(step.amount ?? step.min), String(step.max ?? ""), String(step.coefficient ?? "")],
      amount: step.amount ?? step.min!,
      grade: { id: grade.id, level: step.level, min: step.min, max: step.max, editable: grade.editable }
    };
  }));
}
