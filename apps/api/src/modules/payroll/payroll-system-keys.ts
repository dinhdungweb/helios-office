import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";

export const NUMBER_DEPENDENT = "NUMBER_DEPENDENT";
export const PIECEWORK_AMOUNT = "PIECEWORK_AMOUNT";

// The rule adds up the payroll segments of one employee when a formula reads the keyword without a column of its own.
export const payrollSystemRules: ReadonlyMap<string, "sum" | "last"> = new Map([
  ["SALARY_TYPE_CB", "last"], ["SALARY_TYPE_HQ", "last"], ["SALARY_TYPE_LD", "last"], ["NUMBER_WORKDAY", "last"], ["INSURANCE_SALARY", "last"],
  [NUMBER_DEPENDENT, "last"], ["CAL_WORKDAY", "sum"], ["WORKDAY_ON", "sum"], ["OVERTIME_MINUTES", "sum"], ["PAID_LEAVE_UNITS", "sum"],
  ["CAL_HOUR_OVERTIME_SHIFTDAY", "sum"], ["CAL_HOUR_OVERTIME_LEAVEDAY", "sum"], ["CAL_HOUR_OVERTIME_HOLIDAY", "sum"], ["CONG_PCXANG", "sum"],
  [PIECEWORK_AMOUNT, "sum"]
]);

type FormulaColumn = Pick<PayrollPreviewColumnDto, "key" | "source" | "value" | "aggregateFormula">;

// System keywords that formulas read directly, like on 1Office. A column with the same keyword wins.
export function implicitPayrollSystemKeys(columns: FormulaColumn[]) {
  const own = new Set(columns.map(({ key }) => key.toUpperCase()));
  const names = columns.flatMap(({ source, value, aggregateFormula }) =>
    `${source === "formula" ? value ?? "" : ""} ${aggregateFormula ?? ""}`.replace(/"(?:[^"]|"")*"/g, " ").toUpperCase().match(/[A-Z][A-Z0-9_]*/g) ?? []);
  return [...new Set(names)].filter((name) => payrollSystemRules.has(name) && !own.has(name));
}

export function payrollSystemKeys(columns: FormulaColumn[]) {
  return new Set([...columns.flatMap(({ source, value }) => source === "system" && value ? [value] : []), ...implicitPayrollSystemKeys(columns)]);
}
