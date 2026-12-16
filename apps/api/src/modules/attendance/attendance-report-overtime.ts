import { PayrollDecimal } from "../payroll/payroll-expression";
import { compileAttendanceExpression } from "./attendance-template-expression";

const raw = "=WORKHOUR";
const inputs = new Set(["WORKHOUR", "WORKMINUTE", "OVERTIME_MINUTES", "NIGHT", "HOLIDAY", "LEAVEDAY", "WORKHOUR_NB"]);

// A default calculation also supersedes a previous custom formula. Never copy
// salary, profile or cross-table expressions into the general report pipeline.
export function reportOvertimeFormula(rows: unknown): string {
  const row = Array.isArray(rows) && rows.find(r => r?.scope === "OVERTIMES" && r.key === "CAL_WORKHOUR");
  if (!row || typeof row.expression !== "string") return raw;
  try {
    const parsed = compileAttendanceExpression(row.expression);
    if (parsed.tableReferences.length || [...parsed.references].some(key => !inputs.has(key))) return raw;
    return row.expression;
  } catch {
    return raw;
  }
}

type Job = { from: Date; to: Date; employeeIds: unknown; overtimeReportFormula: string | null };
type Window = { start: number; end: number };
type Convert = (windows: Window[], kind: string, fallback: number) => number;

function converter(expression: string): Convert {
  const parsed = compileAttendanceExpression(expression);
  return (windows, kind, fallback) => {
    if (!fallback) return 0;
    let total = new PayrollDecimal(0);
    let covered = 0;
    try {
      for (const { start, end } of windows) {
        // Same local day/night boundaries as template overtime rows, including
        // work after midnight. Breaks and punch clipping happen before this.
        if (start < 0 || end > 4320 || !Number.isInteger(start) || !Number.isInteger(end)) return fallback;
        for (let at = start; at < end;) {
          const time = at % 1440;
          const next = Math.min(end, at - time + (time < 360 ? 360 : time < 1320 ? 1320 : 1800));
          const minutes = next - at;
          const values: Record<string, number> = {
            WORKMINUTE: minutes, OVERTIME_MINUTES: minutes, WORKHOUR_NB: 0,
            HOLIDAY: Number(kind === "holiday"), LEAVEDAY: Number(kind === "day_off"),
            NIGHT: Number(time < 360 || time >= 1320),
          };
          const hours = parsed.evaluate(({ key }) => key === "WORKHOUR"
            ? new PayrollDecimal(minutes).div(60) : new PayrollDecimal(values[key]));
          if (typeof hours === "string" || !hours.isFinite() || hours.isNegative()) return fallback;
          total = total.plus(hours.times(60));
          covered += minutes;
          at = next;
        }
      }
      const value = total.toNumber();
      return covered === fallback && Number.isFinite(value) ? value : fallback;
    } catch {
      return fallback;
    }
  };
}

// Jobs are newest first. Match the employee AND date so overlapping templates
// or recalculation of one month cannot replace the rest of the year's figures.
export function reportOvertimeIndex(jobs: Job[], ids: Set<string>) {
  const byEmployee = new Map<string, Job[]>();
  const compiled = new Map<string, Convert>();
  for (const job of jobs) {
    if (!Array.isArray(job.employeeIds)) continue;
    for (const id of job.employeeIds) {
      if (!ids.has(id)) continue;
      const list = byEmployee.get(id) ?? [];
      list.push(job);
      byEmployee.set(id, list);
    }
  }
  return (id: string, date: string) => {
    const day = new Date(date);
    const expression = byEmployee.get(id)?.find(j => j.from <= day && day <= j.to)?.overtimeReportFormula;
    if (!expression || expression === raw) return undefined;
    if (!compiled.has(expression)) compiled.set(expression, converter(expression));
    return compiled.get(expression);
  };
}
