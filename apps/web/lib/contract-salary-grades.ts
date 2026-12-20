import type { PositionGrades } from "./personnel-grades";

export type ContractStep = { id: string; level: number; min?: number; max?: number; editable: boolean };

// An empty scale with a real gross component is the Trial manual-entry case.
// A missing component also marks a pending change of position, which stays locked.
export function contractGradeAmount(catalog: PositionGrades, selected?: ContractStep) {
  const manualGross = !selected && !catalog.items.length && catalog.componentId ? catalog.componentId : null;
  return { manualGross, readOnly: !manualGross && !(catalog.componentId && catalog.items.length && selected?.editable) };
}

const number = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 6 });

export function contractSalaryDateError(groups: readonly { effectiveFrom: string }[]) {
  const days = new Set<string>();
  for (const { effectiveFrom } of groups) {
    const date = new Date(effectiveFrom + "T00:00:00Z");
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== effectiveFrom) return "Ngày áp dụng lương không hợp lệ.";
    if (days.has(effectiveFrom)) return "Các nhóm lương không được trùng ngày áp dụng.";
    days.add(effectiveFrom);
  }
  return null;
}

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
