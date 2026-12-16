import { PayrollDecimal, type PayrollScalar } from "../payroll/payroll-expression";
import { compileAttendanceExpression } from "./attendance-template-expression";

const raw = "=WORKHOUR";
const inputs = new Set(["WORKHOUR", "WORKMINUTE", "OVERTIME_MINUTES", "NIGHT", "HOLIDAY", "LEAVEDAY", "WORKHOUR_NB", "DATE", "WEEKDAY"]);

// A DATES table has one row for each date. Only fold lookups proven to select
// the current date. Never copy employee data or unbounded ranges into a job.
function dailyLookups(rows: unknown[]) {
  const available = new Map<string, string>();
  for (const row of rows) {
    if (!row || typeof row !== "object" || !("scope" in row) || row.scope !== "DATES") continue;
    if ("key" in row && typeof row.key === "string" && "expression" in row && typeof row.expression === "string" &&
        !("result" in row && row.result === "text")) available.set(row.key, row.expression);
  }
  const cache = new Map<string, string>();
  const visiting = new Set<string>();
  const dayInputs = new Set(["DATE", "WEEKDAY"]);
  function expand(key: string): string {
    if (dayInputs.has(key)) return key;
    const found = cache.get(key);
    if (found) return found;
    const source = available.get(key);
    if (!source || visiting.has(key)) throw new Error("Unsupported daily dependency");
    visiting.add(key);
    const parsed = compileAttendanceExpression(source);
    if (parsed.tableReferences.length) throw new Error("Dependent table");
    const expr = source.trim().replace(/^=/, "").replace(/"(?:[^"]|"")*"|[A-Z][A-Z0-9_]*/gi, token => {
      const name = token.toUpperCase();
      return parsed.references.has(name) ? expand(name) : token;
    });
    visiting.delete(key);
    if (expr.length > 498) throw new Error("Daily expression too long");
    const value = "(" + expr + ")";
    cache.set(key, value);
    return value;
  }
  return (expression: string) => {
    const parsed = compileAttendanceExpression(expression);
    if (!parsed.tableReferences.length) return expression;
    // Keep the evaluator's Excel comparisons, including ">0" and numeric criteria.
    // A DATE = DATE pair guarantees all matching ranges reduce to the same one row.
    // Unmatched or cross-table lookups retain their references and are rejected below.
    return expression.replace(/"(?:[^"]|"")*"|\b(SUMIFS|AVERAGEIFS|COUNTIFS)\s*\(((?:[^()"]|"(?:[^"]|"")*")*)\)/gi,
      (original, op?: string, body?: string) => {
        if (!op || !body) return original;
        const args = (body.match(/(?:"(?:[^"]|"")*"|[^,;"])+/g) ?? []).map(s => s.trim());
        const start = op.toUpperCase() === "COUNTIFS" ? 0 : 1;
        if (args.length < start + 2 || (args.length - start) % 2) return original;
        let sameDay = false;
        const col = /^DATES\s*!\s*([A-Z][A-Z0-9_]*)$/i;
        for (let i = start; i < args.length; i += 2) {
          const ref = col.exec(args[i]);
          if (!ref) return original;
          if (ref[1].toUpperCase() === "DATE" && args[i+1].toUpperCase() === "DATE") sameDay = true;
        }
        if (!sameDay) return original;
        const range = (arg: string) => {
          const key = col.exec(arg)?.[1];
          if (!key) throw new Error("Unsupported lookup range");
          return expand(key.toUpperCase());
        };
        if (start && args.length === 3) return range(args[0]);
        return op + "(" + args.map((arg, i) =>
          i < start || (i - start) % 2 === 0 ? range(arg) : arg,
        ).join(",") + ")";
      });
  };
}

// A default calculation also supersedes a previous custom formula.
export function reportOvertimeFormula(rows: unknown): string {
  if (!Array.isArray(rows) || rows.length > 100) return raw;
  const available = new Map(rows.filter(row => row?.scope === "OVERTIMES").map(row => [row.key, row]));
  const foldDaily = dailyLookups(rows);
  const used = new Map<string,string>();
  const visiting = new Set<string>();
  function include(key: string): boolean {
    if (inputs.has(key) || used.has(key)) return true;
    const row = available.get(key);
    if (!row || visiting.has(key) || typeof row.expression !== "string" ||
        row.result === "text" || !/^[A-Z][A-Z0-9_]{0,39}$/.test(key)) return false;
    visiting.add(key);
    const expression = foldDaily(row.expression);
    const parsed = compileAttendanceExpression(expression);
    if (parsed.tableReferences.length || ![...parsed.references].every(include)) return false;
    visiting.delete(key);
    used.set(key, expression);
    return true;
  }
  try {
    if (!include("CAL_WORKHOUR")) return raw;
    // Keep simple snapshots backwards compatible. Store each dependency once,
    // without copying unrelated columns, employee data or display labels.
    return used.size === 1 ? used.get("CAL_WORKHOUR")! : JSON.stringify([...used]);
  } catch {
    return raw;
  }
}

type Job = { from: Date; to: Date; employeeIds: unknown; overtimeReportFormula: string | null };
type Window = { start: number; end: number };
type Convert = (windows: Window[], kind: string, fallback: number) => number;

function converter(expression: string, date: string): Convert {
  const formulas = new Map<string, ReturnType<typeof compileAttendanceExpression>>();
  try {
    const entries: unknown = expression.startsWith("[") ? JSON.parse(expression) : [["CAL_WORKHOUR", expression]];
    if (!Array.isArray(entries) || entries.length > 100) throw new Error();
    for (const [key, source] of entries) {
      const parsed = compileAttendanceExpression(source);
      if (parsed.tableReferences.length || [...parsed.references].some(k => !inputs.has(k) && !formulas.has(k)) ||
          inputs.has(key) || formulas.has(key)) throw new Error();
      formulas.set(key, parsed);
    }
    if (!formulas.has("CAL_WORKHOUR")) throw new Error();
  } catch {
    return (_windows, _kind, fallback) => fallback;
  }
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
          const cache = new Map<string,PayrollScalar>();
          function resolve({ key }: {key: string}): PayrollScalar {
            if (key === "DATE") return date;
            if (key === "WEEKDAY") return new PayrollDecimal((new Date(date).getUTCDay() || 7) + 1);
            if (key === "WORKHOUR") return new PayrollDecimal(minutes).div(60);
            if (inputs.has(key)) return new PayrollDecimal(values[key]);
            if (!cache.has(key)) cache.set(key, formulas.get(key)!.evaluate(resolve));
            return cache.get(key)!;
          }
          const hours = resolve({key:"CAL_WORKHOUR"});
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
    const key = /\b(?:DATE|WEEKDAY)\b/i.test(expression) ? date + ":" + expression : expression;
    if (!compiled.has(key)) compiled.set(key, converter(expression, date));
    return compiled.get(key);
  };
}
