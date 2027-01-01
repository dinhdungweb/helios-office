import { matchesShiftSummary } from "./engine/shift-summary";
import { applyOvernightSources } from "./attendance-template-overnight";
import type {CalculationTrace} from "./calculation-data";
import {shiftMoreLabels} from "./attendance-template-shiftmore";
import {monthSourceLabels} from "./attendance-template-month-sources";
import {profileLabels} from "./attendance-template-profile";
import {isGpsIdKey,isGpsKey} from "./attendance-template-detail";
import {isSalaryKey} from "./attendance-template-finance";
import {TEMPLATE_OT_KINDS} from "./attendance-template-calculated-core";
import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { payrollNumeric, type PayrollScalar } from "../payroll/payroll-expression";
import type { MealSource } from "./attendance-meal-formula";
import { ATTENDANCE_EXPRESSION_LIMIT, compileAttendanceExpression } from "./attendance-template-expression";
import { ATTENDANCE_FORMULA_TABLES, ATTENDANCE_KEYWORDS, CLOCK_TARGETS, isFormulaTarget } from "./attendance-template-keywords";
import {templateCalendarTotals} from "./attendance-template-calendar";
import {compileTemplateConstant,templateConstantIsLiteral} from "./attendance-template-constant";

export const TEMPLATE_FORMULA_SCOPES = ATTENDANCE_FORMULA_TABLES;
export type TemplateFormulaScope = typeof TEMPLATE_FORMULA_SCOPES[number];
export type TemplateFormulaRow = { scope: TemplateFormulaScope; kind: "formula" | "column" | "constant"; key: string; label: string; expression: string; result: "number" | "text"; personal: boolean; company: boolean; description: string; displayLabel?: string };
export type TemplateValues = Record<string, number | string | null>;
type Values = TemplateValues;
export const EXTRA_TEMPLATE_SCOPES = ["MEETINGS", "MISSIONS", "CHECKINOUTS"] as const;
export type ExtraTemplateScope = typeof EXTRA_TEMPLATE_SCOPES[number];
// The calendar log of an overnight exit and the shift that earns the correction
// can be on different days. These work-date facts are not a public formula table.
type PunchCorrection = { edge: "checkIn" | "checkOut"; time: number; reason: string; shiftCode: string | null };
export type TemplateExtraRows = Partial<Record<ExtraTemplateScope, Values[]>> & { corrections?: PunchCorrection[] };
type SourceDay = MealSource & { lateSeconds?: number; earlySeconds?: number; overtimeMinutes: number; flags: string[]; policySnapshot: unknown; outsideMinutes?: number; nightMinutes?: number; holidayType?: string | null; checkIn?: Date | string | null; checkOut?: Date | string | null; templateValues?: Values; overtimeParts?: Values[] };
export const TEMPLATE_SOURCE_KEYWORDS = ATTENDANCE_KEYWORDS;
const aliases = ["WORKED_MINUTES", "WORK_UNITS", "LATE_MINUTES", "EARLY_MINUTES"];
const outputs = ["CAL_WORKDAY", "CAL_WORKHOUR", "CAL_WORKMINUTE", "CAL_MEALDAY"];
const sourceKeys = (scope: TemplateFormulaScope) => [...TEMPLATE_SOURCE_KEYWORDS.filter(x => x.scopes.includes(scope)).map(x => x.key), ...(scope === "SHIFTS" || scope === "DATES" ? aliases : [])];
type Compiled = TemplateFormulaRow & { compiled: ReturnType<typeof compileAttendanceExpression>; ranges: { scope: TemplateFormulaScope; key: string }[] };
const builtins = new Map(ATTENDANCE_KEYWORDS.flatMap(item => Object.entries(item.defaults ?? {}).map(([scope, expression]) => [scope + "!" + item.key, compileAttendanceExpression(expression!)] as const)));
// AT-68. Trip credit normally comes from the minutes inside the shift. Once a template
// replaces a trip field, the credit of recorded days follows the 1Office formulas.
const tripFormula = (asked: string, perDay: string) =>
  `IF(MISSION_ATTENDANCE=1,${asked},IF(MISSIONDAY>0,MISSIONDAY${perDay},0))`;
export const TRIP_FORMULAS: Record<string, string> = {
  CAL_WORKDAY_MISSION: "IF(MISSIONDAY>0,MISSIONDAY,0)",
  CAL_WORKHOUR_MISSION: tripFormula("MISSION_HOUR", "*8"),
  CAL_WORKMINUTE_MISSION: tripFormula("MISSION_MINUTE", "*8*60"),
};
const tripExpressions = Object.entries(TRIP_FORMULAS).map(([key, expression]) => [key, compileAttendanceExpression(expression)] as const);
export const replacedTrips = (has: (id: string) => boolean) => new Map(tripExpressions.filter(([key, expression]) =>
  !has("DATES!" + key) && [...expression.references].some(ref => has("DATES!" + ref))));
const dynamicKey = (scope: TemplateFormulaScope, key: string) => scope==="DATES"&&isGpsKey(key) || ["SHIFTS", "DATES", "MONTH"].includes(scope) && /^LEAVE_TYPE_[A-Z0-9_]+$/.test(key);

export function compileTemplateFormulas(input: unknown): Compiled[] {
  if (input == null) return [];
  if (!Array.isArray(input) || input.length > 100) throw new BadRequestException("Tối đa 100 dòng công thức.");
  const rows = input as TemplateFormulaRow[], ids = new Set<string>();
  for (const row of rows) {
    if (!row || !TEMPLATE_FORMULA_SCOPES.includes(row.scope) || !["formula", "column", "constant"].includes(row.kind) || !/^[A-Z][A-Z0-9_]{0,39}$/.test(row.key) || typeof row.label !== "string" || !row.label.trim() || row.label.length > 200 || typeof row.expression !== "string" || row.expression.length > ATTENDANCE_EXPRESSION_LIMIT + Number(row.expression.trimStart().startsWith("=")) || !["number", "text"].includes(row.result) || typeof row.personal !== "boolean" || typeof row.company !== "boolean" || typeof row.description !== "string" || row.description.length > 1000) throw new BadRequestException("Dòng công thức không hợp lệ.");
    const id = row.scope + "!" + row.key;
    if (row.displayLabel !== undefined && (typeof row.displayLabel !== "string" || row.displayLabel.length > 200)) throw new BadRequestException("Tên hiển thị tối đa 200 ký tự.");
    if (ids.has(id)) throw new BadRequestException(`Trùng từ khóa ${id}.`);
    ids.add(id);
    if (row.kind === "formula" && !isFormulaTarget(row.scope, row.key)) throw new BadRequestException("Chọn đại lượng tính công có sẵn.");
    if (row.kind === "formula" && row.scope !== "MONTH" && row.result !== (row.scope === "SHIFTS" && CLOCK_TARGETS.has(row.key) ? "text" : "number")) throw new BadRequestException("Kiểu kết quả không hợp với đại lượng đã chọn.");
    const localAlias=row.scope==="MONTH"&&(Object.hasOwn(profileLabels,row.key)||Object.hasOwn(monthSourceLabels,row.key))
      ||row.scope==="SHIFTS"&&Object.hasOwn(shiftMoreLabels,row.key);
    if (row.key.startsWith("RANGE_") || row.kind !== "formula" && ((sourceKeys(row.scope).includes(row.key) && !localAlias) || outputs.includes(row.key) || dynamicKey(row.scope, row.key) && (!isGpsKey(row.key) || isGpsIdKey(row.key)))) throw new BadRequestException(`Từ khóa ${row.key} đã được hệ thống sử dụng.`);
  }
  const compiled = rows.map(row => {
    try {
      const parsed = row.kind==="constant"?compileTemplateConstant(row.expression,row.scope):compileAttendanceExpression(row.expression,row.scope);
      const known = (scope: TemplateFormulaScope, key: string) => sourceKeys(scope).includes(key) || scope==="MONTH" && (isSalaryKey(key) || /^DEPART_DEEP[0-6]$/.test(key)) || ids.has(scope + "!" + key) || dynamicKey(scope, key);
      for (const key of parsed.references) if (!known(row.scope, key)) throw new Error(`Từ khóa ${key} không thuộc ${row.scope}.`);
      for (const ref of parsed.tableReferences) if (!TEMPLATE_FORMULA_SCOPES.includes(ref.scope as TemplateFormulaScope) || !known(ref.scope as TemplateFormulaScope, ref.key)) throw new Error(`Không có từ khóa ${ref.scope}!${ref.key}.`);
      return { ...row, compiled: parsed, ranges: parsed.tableReferences.map(ref => ({ scope: ref.scope as TemplateFormulaScope, key: ref.key })) };
    } catch (error) { throw new BadRequestException(`${row.scope}!${row.key}: ${error instanceof Error ? error.message : "Công thức không hợp lệ."}`); }
  });
  // Include system defaults in the graph: a cross-table cycle can pass through a
  // default daily/monthly total even when the user only entered one expression.
  const graph = new Map(builtins);
  replacedTrips(id => ids.has(id)).forEach((expression, key) => graph.set("DATES!" + key, expression));
  compiled.forEach(row => graph.set(row.scope + "!" + row.key, row.compiled));
  const visiting = new Set<string>(), done = new Set<string>();
  function visit(id: string) {
    if (done.has(id)) return;
    if (visiting.has(id)) {
      // Name every line of the loop: a built-in default can close it, so the
      // last keyword alone does not tell which of the entered lines to change.
      const path = [...visiting], loop = [...path.slice(path.indexOf(id)), id];
      throw new BadRequestException(`Công thức phụ thuộc vòng: ${loop.join(" → ")}.`);
    }
    const expression = graph.get(id); if (!expression) return;
    visiting.add(id);
    const scope = id.split("!")[0];
    for (const key of expression.references) visit(scope + "!" + key);
    for (const ref of expression.tableReferences) visit(ref.scope + "!" + ref.key);
    visiting.delete(id); done.add(id);
  }
  compiled.forEach(row => visit(row.scope + "!" + row.key));
  return compiled;
}

function sourceValues(day: MealSource & Partial<SourceDay>, date: string): Values {
  const units = Number(day.workUnits), paid = Number(day.paidLeaveUnits), minutes = day.workedMinutes;
  const check = (value: Date | string | null | undefined) => value instanceof Date ? value.toISOString() : value ?? "";
  return {
    DATE: date, WEEKDAY: (new Date(date).getUTCDay() || 7) + 1,
    WORKDAY: units + paid, WORKHOUR: minutes / 60, WORKMINUTE: minutes, REAL_WORKHOUR: minutes / 60, REAL_WORKMINUTE: minutes,
    PAID_LEAVE_UNITS: paid, LEAVE_P: paid, LEAVE_WORKDAY: paid, LEAVE_WORKHOUR: paid * 8,
    LATE_MINUTE: day.lateMinutes, SOON_MINUTE: day.earlyMinutes, LATE_SECOND: day.lateSeconds ?? day.lateMinutes * 60, SOON_SECOND: day.earlySeconds ?? day.earlyMinutes * 60,
    OUTSIDE_MINUTE: day.outsideMinutes ?? 0, WORKHOUR_NIGHT: day.nightMinutes == null ? null : day.nightMinutes / 60,
    WORKHOUR_LIGHT: day.nightMinutes == null ? null : (minutes - day.nightMinutes) / 60,
    STATUS: day.status, WORKED_MINUTES: minutes, WORK_UNITS: units, LATE_MINUTES: day.lateMinutes, EARLY_MINUTES: day.earlyMinutes,
    SHIFTMORE_ID:0, SHIFTMORE_DETAIL_ID:0, TYPE_NB:0, IS_TIMECHANGE_LEAVE:0,
    IS_MAIN: 1, IS_MANUAL: day.flags?.includes("manual") ? 1 : 0, IS_MANUAL_DATE: day.flags?.includes("manual") ? 1 : 0,
    SHIFT_ID: day.shiftId, CHECKIN: check(day.checkIn), CHECKOUT: check(day.checkOut),
    WORKDAY_BONUS: !day.shiftId ? units + paid : 0, WORKHOUR_BONUS: 0, WORKMINUTE_BONUS: 0,
    CAL_WORKDAY_MISSION: 0, CAL_WORKHOUR_MISSION: 0, CAL_WORKMINUTE_MISSION: 0,
    CAL_FINE_LATE: 0, CAL_FINE_SOON: 0, CAL_FINE_LEAVE_NOREASON: 0, CAL_FINE_NO_CHECKINOUT: 0,
    CAL_WORKDAY_LATE: 0, CAL_WORKDAY_SOON: 0, CAL_WORKDAY_LEAVE_NOREASON: 0, CAL_WORKDAY_NO_CHECKINOUT: 0,
    ...day.templateValues,
  };
}

// A reason belongs to a particular work shift, not every row of a multi-shift day.
// Prefer the actual edge, then an unambiguous explained part (e.g. auto checkout).
function correctionsByShift(parts: Array<MealSource & Partial<SourceDay>>, corrections: PunchCorrection[]) {
  const result = parts.map(() => [] as string[]);
  const explained = parts.flatMap((part, i) => part.flags?.includes("explained") ? [i] : []);
  for (const { edge, time, reason, shiftCode } of corrections) {
    let index = parts.length === 1 ? 0 : parts.findIndex(part => {
      const punch = part[edge];
      return punch != null && +new Date(punch) === time;
    });
    if (index < 0 && explained.length === 1) index = explained[0];
    if (index < 0 && shiftCode) index = parts.findIndex(part => part.templateValues?.CODE === shiftCode);
    if (index >= 0) result[index].push(reason);
  }
  return result;
}

type RecordContext = { values: Values; date: string; source: boolean; extension?:boolean };
export function evaluateTemplateFormulas(rows: Compiled[], cells: { date: string; source: SourceDay | null; values?: Values; extensions?:Values[] }[], dates: string[], legacy?: { shift: (input: Record<string, number | string>) => number; overtime: (input: Record<string, number | string>) => number }, monthInputs: Values = {}, extras: ReadonlyMap<string, TemplateExtraRows> = new Map(), capture?:(trace:CalculationTrace)=>void) {
  const issues: string[] = [], tables = Object.fromEntries(TEMPLATE_FORMULA_SCOPES.map(scope => [scope, []])) as unknown as Record<TemplateFormulaScope, RecordContext[]>;
  const rowMap = new Map(rows.map(row => [row.scope + "!" + row.key, row]));
  const unsplit = new Set<Values>();
  const trips = replacedTrips(id => rowMap.has(id));
  // A new extension column must not change the range of unrelated formulas.
  // Follow references to derived shift columns as well as direct cross-table references.
  const extensionKeys=new Set(["SHIFTMORE_ID","SHIFTMORE_DETAIL_ID","TYPE_NB","IS_MAIN"].filter(k=>!rowMap.has("SHIFTS!"+k)));
  const extensionRows=new Set<Compiled>();
  if(cells.some(cell=>cell.extensions?.length)){
    let changed=true;
    while(changed){
      changed=false;
      for(const row of rows){
        if(extensionRows.has(row))continue;
        if(row.ranges.some(r=>r.scope==="SHIFTS"&&extensionKeys.has(r.key))||
          row.scope==="SHIFTS"&&Array.from(row.compiled.references).some(key=>extensionKeys.has(key))){
          extensionRows.add(row);
          if(row.scope==="SHIFTS"){extensionKeys.add(row.key);changed=true;}
        }
      }
    }
  }
  const memo = new Map<string, number | string | Error>(), running = new Set<string>();
  const meal = (scope: "shift" | "overtime", values: Values) => { try { return legacy?.[scope](values as Record<string, number | string>) ?? 0; } catch { return null; } };
  for (const cell of cells) {
    for (const scope of EXTRA_TEMPLATE_SCOPES) for (const values of extras.get(cell.date)?.[scope] ?? []) tables[scope].push({ values: { DATE: cell.date, ROW_COUNT: 1, ...values }, date: cell.date, source: true });
    const day = cell.source;
    const corrections = extras.get(cell.date)?.corrections;
    const context: Values = { DATE: cell.date, WEEKDAY: (new Date(cell.date).getUTCDay() || 7) + 1, ...cell.values };
    if (day) {
      const snapshot = day.policySnapshot as { shiftParts?: Array<MealSource & Partial<SourceDay>>; shiftCode?: string } | null;
      const ambiguous = day.flags.includes("multiple_shifts") || snapshot?.shiftCode?.includes(" + ");
      const parts = snapshot?.shiftParts;
      const unreliable = parts && parts.length > 1
        ? day.flags.includes("manual") && !matchesShiftSummary(day, parts)
        : ambiguous;
      const sources = !day.shiftId ? [] : unreliable ? null : parts?.length ? parts : [day];
      if (sources === null) {
        tables.SHIFTS.push({ values: { ...context, ...Object.fromEntries(sourceKeys("SHIFTS").filter(key => key !== "DATE").map(key => [key, null])) }, date: cell.date, source: true });
        issues.push(`${cell.date}: Chưa có dữ liệu riêng từng ca; cần tính lại kỳ mở.`);
      } else {
        const reasons = corrections && correctionsByShift(sources, corrections);
        for (const [i, part] of sources.entries()) {
          const values = { ...context, ...sourceValues(part, cell.date) };
          const snapshot = part as { templateShiftSource?: { mode?: string } | null };
          if (values.IS_OVERDAY === 1 && !day.flags.includes("manual") && snapshot.templateShiftSource?.mode === "none") {
            unsplit.add(values);
          }
          if (reasons) {
            // Trial 553: an approved NO_FINGER counts even when its fine is zero.
            // Explicit template formulas still override these source values.
            values.CHECKINOUT_REASON = [...new Set(reasons[i])].join(",");
            values.NO_CHECKINOUT_NUMBER = reasons[i].filter(code => code === "NO_FINGER").length;
          }
          values.CAL_MEALDAY = meal("shift", values);
          tables.SHIFTS.push({ values, date: cell.date, source: true });
        }
      }
      if (day.overtimeMinutes > 0 || day.overtimeParts?.length) {
        const parts = day.overtimeParts?.length ? day.overtimeParts : [{ WORKHOUR: day.overtimeMinutes / 60, WORKMINUTE: day.overtimeMinutes, WORKDAY: 0, NIGHT: 0 }];
        for (const part of parts) {
          const values: Values = { ...context, OVERTIME_MINUTES: day.overtimeMinutes, ...part };
          // Trial 568 computes actual units separately from calculated units.
          // A shift ratio in the source must not shadow the OVERTIMES default.
          delete values.WORKDAY;
          values.CAL_MEALDAY = meal("overtime", values);
          tables.OVERTIMES.push({ values, date: cell.date, source: true });
        }
      }
    }
    // Trial 572 excludes holiday extensions. Their payable minutes already
    // flow through OVERTIMES, so do not duplicate them in the shift totals.
    if(context.HOLIDAY!==1&&day?.holidayType!=="holiday")for(const extra of cell.extensions??[]){
      tables.SHIFTS.push({date:cell.date,source:true,extension:true,values:{
        ...context, ...extra, ...(corrections ? { CHECKINOUT_REASON: "" } : {}), WORKDAY:0,WORKHOUR:0,WORKMINUTE:0,REAL_WORKHOUR:0,REAL_WORKMINUTE:0,
        TOTAL_WORKDAY:0,CAL_WORKDAY:0,CAL_WORKHOUR:0,CAL_WORKMINUTE:0,CAL_MEALDAY:0
      }});
    }
    const values: Values = day ? { ...context, ...sourceValues(day, cell.date), OVERTIME_MINUTES: day.overtimeMinutes } : { ...context, OVERTIME_MINUTES: 0 };
    if (corrections) values.CHECKINOUT_REASON = [...new Set(corrections.map(item => item.reason))].join(",");
    // Derived daily fields must read actual shift rows, including formula changes.
    for (const keyword of ATTENDANCE_KEYWORDS) if (keyword.defaults?.DATES) delete values[keyword.key];
    tables.DATES.push({ values, date: cell.date, source: Boolean(day) });
  }
  applyOvernightSources(tables, unsplit, rowMap);
  const month: Values = {
    ...templateCalendarTotals(dates), UNIT_BLOCK: 0, DATE_START: dates[0] ?? "", DATE_END: dates[dates.length - 1] ?? "",
    ...monthInputs,
  };
  tables.MONTH.push({ values: month, date: "", source: true });
  function resolve(scope: TemplateFormulaScope, index: number, key: string): PayrollScalar {
    const id = scope + ":" + index + "!" + key, record = tables[scope][index];
    if (!record) throw new Error(`Thiếu dữ liệu ${scope}!${key}.`);
    if (memo.has(id)) { const value = memo.get(id)!; if (value instanceof Error) throw value; return typeof value === "number" ? new Prisma.Decimal(value) : value; }
    if (running.has(id)) throw new Error(`Công thức phụ thuộc vòng tại ${scope}!${key}.`);
    running.add(id);
    try {
      const custom = rowMap.get(scope + "!" + key);
      const dynamic = !isGpsKey(key) && dynamicKey(scope,key) && !Object.hasOwn(record.values,key) && scope!=="SHIFTS" ? compileAttendanceExpression(scope==="MONTH"?`SUM(DATES!${key})`:`SUMIFS(SHIFTS!${key},SHIFTS!DATE,DATE,SHIFTS!IS_MAIN,1)`) : undefined;
      const expression = custom?.compiled ?? (scope === "DATES" && record.source ? trips.get(key) : undefined) ?? (Object.hasOwn(record.values, key) ? undefined : builtins.get(scope + "!" + key) ?? dynamic);
      let result: PayrollScalar;
      // Trial 585 evaluates an explicit meal formula on every calendar day, including future dates.
      if (scope === "DATES" && key !== "CAL_MEALDAY" && !record.source && custom && !cells[index]?.extensions?.length && !EXTRA_TEMPLATE_SCOPES.some(scope => (extras.get(record.date)?.[scope]?.length ?? 0) > 0)) result = new Prisma.Decimal(0);
      else if (expression) result = expression.evaluate((ref, single) => {
        if (!ref.scope || single && ref.scope === scope) return resolve(scope, index, ref.key);
        const target = ref.scope as TemplateFormulaScope;
        if (target === "MONTH") return resolve("MONTH", 0, ref.key);
        // Built-in attendance and meal totals already include approved
        // overtime. Keep those ranges unchanged when a user adds an ID column.
        return tables[target].flatMap((item,i)=>item.extension&&(!custom||!extensionRows.has(custom))?[]:[resolve(target,i,ref.key)]);
      });
      else {
        let value = record.values[key];
        // A missing AttendanceDay contributes no numeric attendance, but calendar
        // facts and approved requests remain available for cross-table matching.
        if (value === undefined && scope === "DATES" && !record.source && key !== "DATE") value = 0;
        // Trial 575: direct bank fields retain their display text (read
        // below), but canonical numeric codes are numbers in expressions.
        if(scope==="MONTH" && (key==="BANK_ID"||key==="BANK_CODE") &&
          typeof value==="string" && /^(0|[1-9]\d{0,11})$/.test(value)) value=Number(value);
        // An explicitly missing salary compares like an empty monthly cell.
        // An absent input (undefined) remains an error, as does arithmetic.
        if(scope==="MONTH" && key==="SALARY_REAL" && value===null)value="";
        if (value == null) throw new Error(`Thiếu dữ liệu ${scope}!${key}.`);
        result = typeof value === "number" ? new Prisma.Decimal(value) : value;
      }
      // "Text" on a built-in quantity accepts either type, so its totals can still read a number.
      const value = custom?.result === "text" && custom.kind !== "formula" ? result.toString() : typeof result === "string" ? result : payrollNumeric(result).toNumber();
      if (custom?.result === "number" && typeof value !== "number" && !(custom.kind==="constant"&&templateConstantIsLiteral(custom.expression))) throw new Error("Kết quả cần là kiểu số.");
      if (typeof value === "number" && (!Number.isFinite(value) || Math.abs(value) > 1e12 || key === "CAL_MEALDAY" && (value < 0 || value > 1000))) throw new Error("Kết quả ngoài giới hạn.");
      memo.set(id, value); return typeof value === "number" ? new Prisma.Decimal(value) : value;
    } catch (error) {
      // Display and totals may both read the same failed formula. Replay
      // the original diagnostic so it is shown once and IFERROR stays lazy.
      const failure = new Error(`${scope}!${key}: ${error instanceof Error ? error.message : "Lỗi tính công thức."}`);
      memo.set(id, failure);
      // Only evaluated dependencies report an error; unused unavailable keywords
      // never make a report fail and IFERROR can explicitly recover a dependency.
      throw failure;
    } finally { running.delete(id); }
  }
  const read = (scope: TemplateFormulaScope, index: number, key: string) => {
    // An empty monthly cell is valid for a direct display. Arithmetic must
    // still surface missing dependencies instead of silently substituting 0.
    if(scope==="MONTH"){
      const row=rowMap.get("MONTH!"+key);
      // Trial 570 displays direct profile fields even in a numeric column.
      const direct=row?.expression.trim().toUpperCase().match(/^=?\s*(?:MONTH!)?([A-Z_]+)$/)?.[1];
      if(direct&&direct!=="COEFFICIENT"&&(Object.hasOwn(profileLabels,direct)||Object.hasOwn(monthSourceLabels,direct))&&!rowMap.has("MONTH!"+direct)
        &&Object.hasOwn(monthInputs,direct)&&!(row?.kind==="constant"&&templateConstantIsLiteral(row.expression)))return monthInputs[direct];
      // Trial 560 preserves an ISO allowance date in either display type.
      // Only direct references qualify. Expressions still use typed evaluation.
      const dateKey=row?.expression.trim().toUpperCase().match(/^=?\s*(?:MONTH!)?(ALLOW_CHANGE_[A-Z0-9_]+|CONTRACT_(?:TITLE|DURATION|HOUR|DATE_START|DATE_FINISH|WORK_TYPE)|DATE_JOIN|DATE_REAL|JOB_DATE_OUT|RELDATE_JOIN|DATE_END_PROBATION|DEPARTMENT_MAIN)$/)?.[1];
      if(dateKey&&Object.hasOwn(monthInputs,dateKey)&&!(row?.kind==="constant"&&templateConstantIsLiteral(row.expression)))return monthInputs[dateKey];
      const source=row?.expression.trim().toUpperCase().match(/^=?\s*(?:MONTH!)?(NUMBER_DEPENDENT|SALARY_[A-Z0-9_]+|FURLOUGH_(?:YEAR_)?(?:OPEN|USED|CLOSED)|DATE_CHANGE_SALARY|BONUS_MONEY|PENALTY_MONEY|WELFARE_MONEY|COMPENSATORY_(?:BEGIN|ADD|USE|REST))$/)?.[1];
      if(source&&!rowMap.has("MONTH!"+source)&&monthInputs[source]===null&&!(row?.kind==="constant"&&templateConstantIsLiteral(row.expression)))return null;
    }
    try { const result = resolve(scope, index, key); return typeof result === "string" ? result : Math.round(result.toNumber() * 1e6) / 1e6; }
    catch (error) { issues.push(error instanceof Error ? error.message : "Lỗi tính công thức."); return null; }
  };
  // Optional downstream figures must not invalidate an unrelated attendance formula.
  // Explicit references still go through read() above and retain their normal error reporting.
  const supplemental=(scope:TemplateFormulaScope,index:number,key:string)=>{
    try{const result=resolve(scope,index,key);return typeof result==="string"?null:Math.round(result.toNumber()*1e6)/1e6;}catch{return null;}
  };
  const dayResults = cells.map((cell, index) => {
    const columns: Values = {};
    for (const row of rows.filter(row => row.scope !== "MONTH")) {
      const values = tables[row.scope].flatMap((record, i) => record.date === cell.date && (!record.extension||extensionRows.has(row)) ? [read(row.scope, i, row.key)] : []);
      columns[row.scope + "!" + row.key] = values.some(value => value == null) ? null : values.length === 1 ? values[0] : values.join(" | ");
    }
    if (!cell.source) {
      const dailyMeal = rowMap.has("DATES!CAL_MEALDAY")
        ? { shift: 0, overtime: 0, total: read("DATES", index, "CAL_MEALDAY") as number | null }
        : undefined;
      return { date: cell.date, values: null, columns, meal: dailyMeal };
    }
    const values: Values = { ...tables.DATES[index].values };
    const breakdown=["WORKDAY","WORKHOUR","WORKMINUTE"].flatMap(unit=>["SHIFT","HOLIDAY","MISSION","OVERTIME"].map(kind=>`CAL_${unit}_${kind}`));
    for (const key of new Set([...outputs,...breakdown, ...rows.filter(row => row.scope === "DATES").map(row => row.key)])) values[key] = read("DATES", index, key);
    values.OUTSIDE_MINUTE = read("DATES", index, "OUTSIDE_MINUTE");
    for(const kind of TEMPLATE_OT_KINDS)values["HOUR_OVERTIME_"+kind]=supplemental("DATES",index,"HOUR_OVERTIME_"+kind);
    const sumMeal = (scope: "SHIFTS" | "OVERTIMES") => {
      const values = tables[scope].flatMap((record, i) => record.date === cell.date && !record.extension ? [read(scope, i, "CAL_MEALDAY")] : []);
      return values.some(value => value == null) ? null : values.reduce<number>((sum, value) => sum + Number(value), 0);
    };
    return { date: cell.date, values, columns, meal: { shift: sumMeal("SHIFTS"), overtime: sumMeal("OVERTIMES"), total: values.CAL_MEALDAY as number | null } };
  });
  const breakdown=["WORKDAY","WORKHOUR","WORKMINUTE"].flatMap(unit=>["SHIFT","HOLIDAY","MISSION","OVERTIME"].map(kind=>`CAL_${unit}_${kind}`));
  for (const key of new Set([...outputs,...breakdown,"CAL_MEALDAY_SHIFT","CAL_MEALDAY_OVERTIME","NO_CHECKINOUT", ...rows.filter(row => row.scope === "MONTH").map(row => row.key)])) month[key] = read("MONTH", 0, key);
  for(const kind of TEMPLATE_OT_KINDS)month["CAL_HOUR_OVERTIME_"+kind]=supplemental("MONTH",0,"CAL_HOUR_OVERTIME_"+kind);
  const columnTotals:Values={};
  for(const row of rows){
    const values=tables[row.scope].flatMap((record,index)=>record.extension&&!extensionRows.has(row)?[]:[read(row.scope,index,row.key)]);
    columnTotals[row.scope+"!"+row.key]=values.some(value=>value===null)?null:row.result==="text"?values.map(value=>String(value)).join(" | "):values.every(value=>typeof value==="number")?values.reduce<number>((sum,value)=>sum+Number(value),0):null;
  }
  // Only the one-person XLSX path requests this transient view. Capture after
  // evaluation so optional columns never change report values or formula issues.
  const report = { days: dayResults, month, columnTotals, issues: [...new Set(issues)] };
  if (capture) capture({
    tables, rows, monthInputs, read,
    includesExtensions:(scope,key)=>{const row=rowMap.get(scope+"!"+key);return !!row&&extensionRows.has(row);},
    skipCustom:index=>!cells[index].source&&!cells[index].extensions?.length&&
      !EXTRA_TEMPLATE_SCOPES.some(scope=>extras.get(cells[index].date)?.[scope]?.length)
  });
  // Reads one more monthly figure without adding its error to the report.
  return { ...report, figure: (key: string) => supplemental("MONTH", 0, key) };
}
