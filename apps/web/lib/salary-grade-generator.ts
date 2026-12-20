import type { SalaryGrade } from "./personnel-grades";

type Level = SalaryGrade["levels"][number];
type DraftRow = { level: number; min: string; max: string; months: string; coefficient?: string };
export type GradeScale = {
  kind: SalaryGrade["kind"];
  method: "even" | "custom";
  count: string;
  min: string;
  max: string;
  coefficient: string;
  increment: string;
  percent: string;
  basis: "increment" | "percent";
  rows: DraftRow[];
};

export function gradeScale(source?: Pick<SalaryGrade, "kind" | "levels" | "baseAmount">): GradeScale {
  const rows = source?.levels.map(({ level, min, max, amount, months, coefficient }, i) => ({
    level, min: String(amount ?? min ?? ""), max: String(max ?? ""),
    coefficient: coefficient == null ? undefined : String(coefficient),
    months: !months && i === source.levels.length - 1 ? "" : String(months)
  })) ?? [];
  return {
    kind: source?.kind ?? "fixed", method: source ? "custom" : "even", count: rows.length ? String(rows.length) : "",
    min: source?.kind === "coefficient" ? String(source.baseAmount ?? "") : rows[0]?.min ?? "",
    max: rows[0]?.max ?? "", coefficient: rows[0]?.coefficient ?? "1", increment: "", percent: "", basis: "increment",
    rows: source ? rows : [{ level: 1, min: "", max: "", months: "12" }]
  };
}

const isAmount = (value: string) => /^\d{1,12}$/.test(value);
const percentOf = (difference: number, base: number) => base ? String(Math.round(difference / base * 1000) / 10) : "";

// A pasted spreadsheet amount may include grouping and zero decimal places.
// Never strip a fractional part into the whole đồng amount.
export function pastedGradeAmount(text: string): string | undefined {
  let whole = text.trim().replace(/[\u00a0\u202f]/g, " ");
  const grouped = /^[1-9]\d{0,2}([., ])\d{3}(?:\1\d{3})*$/;
  if (!grouped.test(whole)) {
    const fraction = whole.match(/[.,]0+$/);
    if (fraction) {
      whole = whole.slice(0, fraction.index);
      if (whole.includes(fraction[0][0])) return;
    }
  }
  if (!/^\d+$/.test(whole) && !grouped.test(whole)) return;
  const digits = whole.replace(/[., ]/g, "").replace(/^0+(?=\d)/, "");
  return isAmount(digits) ? digits : undefined;
}

export function duplicateGradeCode(code: string) {
  // Leave room for the suffix without cutting a Unicode surrogate pair.
  return code.slice(0, 98).replace(/[\uD800-\uDBFF]$/, "") + "-1";
}

// Trial uses a single step calculated from the first amount. It rounds each
// subsequent nominal amount to thousands, not the preceding displayed step.
function projected(first: string, index: number, increment: string) {
  if (!index || !first || increment === "0") return first;
  if (!increment) return "";
  return String(Math.round((Number(first) + index * Number(increment)) / 1000) * 1000);
}

const factorFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 6 });
const isFactor = (value: string) => /^\d{1,6}(?:\.\d{1,6})?$/.test(value);
const roundedFactor = (value: number) => Math.round(value * 1_000_000) / 1_000_000;
function coefficientAmount(base: string, coefficient: string) {
  if (!isAmount(base) || !isFactor(coefficient)) return "";
  const factor = BigInt(Math.round(Number(coefficient) * 1_000_000));
  return String((BigInt(base) * factor + BigInt(500_000)) / BigInt(1_000_000));
}

export function updateGradeScale(previous: GradeScale, patch: Partial<Omit<GradeScale, "rows">>): GradeScale {
  const scale = { ...previous, ...patch };
  // Trial only toggles the increase controls when switching creation methods.
  // Rebuilding here would silently discard edited rows, especially level 1.
  if (patch.method !== undefined && Object.keys(patch).length === 1) return scale;
  // Clearing the count while typing a replacement must not discard manual
  // amounts, coefficients or tenures, including overrides in an even scale.
  const resizing = patch.count !== undefined && Object.keys(patch).length === 1;
  if (resizing && patch.count === "") return scale;
  const byFactor = scale.kind === "coefficient";
  const first = byFactor ? scale.coefficient : scale.min;
  // A VND increment and a coefficient step have different units.
  if (patch.kind && byFactor !== (previous.kind === "coefficient")) {
    scale.increment = patch.increment ?? "";
    scale.percent = patch.percent ?? "";
    // The coefficient base is a generator input, not the pay of level 1.
    // Converting to fixed pay keeps the amounts already shown in the table.
    if (scale.kind === "fixed" && Object.keys(patch).length === 1) {
      return { ...scale, rows: previous.rows.map(({ level, min, max, months }) => ({ level, min, max, months })) };
    }
  }
  if (patch.percent !== undefined) scale.basis = "percent";
  if (patch.increment !== undefined) scale.basis = "increment";
  if (scale.basis === "percent") {
    const step = Number(first) * Number(scale.percent) / 100;
    scale.increment = scale.percent && first ? String(byFactor ? roundedFactor(step) : Math.round(step)) : "";
  } else {
    scale.percent = scale.increment && first ? percentOf(Number(scale.increment), Number(first)) : "";
  }
  const count = scale.count === "" ? Math.max(1, previous.rows.length)
    : /^\d{1,3}$/.test(scale.count) ? Number(scale.count) : 0;
  const custom = scale.method === "custom";
  const rows = Array.from({ length: count }, (_, index) => {
    const prior = previous.rows[index];
    const last = (scale.count !== "" || count > 1) && index === count - 1;
    const wasLast = (previous.count !== "" || previous.rows.length > 1) && index === previous.rows.length - 1;
    const months = last && !wasLast ? "" : (!last && wasLast && !prior?.months) ? "12" : prior?.months ?? (last ? "" : "12");
    if (resizing && prior) return { ...prior, months };
    const line = (key: "min" | "max") => custom && index > 0
      ? prior?.[key] ?? "" : projected(scale[key], index, scale.increment);
    let coefficient = scale.coefficient;
    if (index > 0) {
      if (custom) coefficient = prior?.coefficient ?? "";
      else coefficient = first && scale.increment
        ? String(roundedFactor(Number(first) + index * Number(scale.increment))) : "";
    }
    return {
      level: prior?.level ?? (previous.rows.at(-1)?.level ?? 0) + index - previous.rows.length + 1,
      min: byFactor ? coefficientAmount(scale.min, coefficient) : line("min"),
      max: line("max"), ...(byFactor ? { coefficient } : {}),
      months
    };
  });
  return { ...scale, rows };
}

export function editGradeRow(scale: GradeScale, index: number, field: "min" | "max" | "coefficient" | "months", value: string): GradeScale {
  // Amount overrides leave the generator inputs unchanged, even on the first row.
  if (scale.method === "custom" && index === 0 && field === "coefficient") {
    return updateGradeScale(scale, { [field]: value });
  }
  return { ...scale, rows: scale.rows.map((row, i) => i === index ? {
    ...row, [field]: value, ...(field === "coefficient" ? { min: coefficientAmount(scale.min, value) } : {})
  } : row) };
}

export function removeGradeRow(scale: GradeScale, index: number): GradeScale {
  const rows = scale.rows.filter((_, i) => i !== index).map((row, i) => ({
    ...row, level: i + 1, months: i === scale.rows.length - 2 ? "" : row.months
  }));
  return { ...scale, rows, count: rows.length ? String(rows.length) : "",
    min: scale.kind === "coefficient" ? scale.min : rows[0]?.min ?? "",
    coefficient: rows[0]?.coefficient ?? "1", max: rows[0]?.max ?? "" };
}

export function validatedLevels(scale: GradeScale): { levels: Level[] } | { error: string } {
  if (!scale.rows.length || scale.rows.length > 999 || Number(scale.count) !== scale.rows.length) {
    return { error: "Nhập số bậc từ 1 đến 999." };
  }
  if (scale.kind === "coefficient" && (!isAmount(scale.min) || Number(scale.min) < 1)) {
    return { error: "Nhập Min bậc đầu tiên lớn hơn 0 để tính theo hệ số." };
  }
  const validStep = scale.kind === "coefficient" ? isFactor(scale.increment) : isAmount(scale.increment);
  if (scale.method === "even" && scale.rows.length > 1 && !validStep) {
    return { error: "Nhập mức tăng mỗi bậc hoặc tỷ lệ tăng hợp lệ." };
  }
  const levels: Level[] = [];
  for (const row of scale.rows) {
    const { level, months, min, max } = row;
    if (level > 999) return { error: "Bậc lương không được vượt quá 999." };
    if (scale.kind === "coefficient" && (!isFactor(row.coefficient ?? "") || Number(row.coefficient) <= 0)) {
      return { error: `Hệ số bậc ${level} phải lớn hơn 0 và có tối đa 6 chữ số thập phân.` };
    }
    if (!isAmount(min) || (scale.kind === "range" && !isAmount(max))) {
      return { error: `Nhập đủ mức lương hợp lệ cho bậc ${level} (tối đa 12 chữ số).` };
    }
    if (scale.kind === "range" && Number(min) > Number(max)) {
      return { error: `Bậc ${level} có lương Min lớn hơn lương Max.` };
    }
    if ((months || row !== scale.rows.at(-1)) && (!/^\d{1,4}$/.test(months) || Number(months) > 1200)) {
      return { error: `Thời gian giữ bậc ${level} phải từ 0 đến 1.200 tháng.` };
    }
    const values = scale.kind === "range" ? { min: Number(min), max: Number(max) }
      : scale.kind === "coefficient" ? { amount: Number(min), coefficient: Number(row.coefficient) }
      : { amount: Number(min) };
    levels.push({ level, months: Number(months), ...values });
  }
  return { levels };
}

const vi = new Intl.NumberFormat("vi-VN");
export const gradeMoney = (value: string | number) => value === "" ? "" : vi.format(Number(value));

export function gradeDifference(current: string, prior?: string) {
  if (!current || !prior) return "—";
  const change = Number(current) - Number(prior);
  const sign = change > 0 ? "+" : "";
  const percent = percentOf(change, Number(prior));
  return sign + gradeMoney(change) + "đ" + (percent ? ` (${sign}${percent}%)` : "");
}

// For a salary range, Trial compares midpoints. For coefficient grades it
// shows the coefficient step and the difference in actual monthly pay.
export function gradeStepDifference(scale: GradeScale, index: number) {
  const row = scale.rows[index], prior = scale.rows[index - 1];
  if (!prior || !row.min || !prior.min) return "—";
  if (scale.kind === "coefficient") {
    const step = roundedFactor(Number(row.coefficient) - Number(prior.coefficient));
    const difference = Number(row.min) - Number(prior.min);
    return (step > 0 ? "+" : "") + factorFormat.format(step) +
      " (" + (difference > 0 ? "+" : "") + gradeMoney(difference) + "đ)";
  }
  if (scale.kind === "range") {
    if (!row.max || !prior.max) return "—";
    const midpoint = (r: DraftRow) => String((Number(r.min) + Number(r.max)) / 2);
    return gradeDifference(midpoint(row), midpoint(prior));
  }
  return gradeDifference(row.min, prior.min);
}
