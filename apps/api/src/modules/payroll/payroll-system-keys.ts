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

// Taken from the employee profile; every payroll row carries them, so formulas may also use them without a column.
export const PERSON_KEYS = ["PERSONNEL_CODE", "PERSONNEL_NAME", "JOB_TITLE"] as const;
export const isPersonKey = (value?: string) => (PERSON_KEYS as readonly string[]).includes(value ?? "");

// The payroll table and its Excel file already start with the code and name.
export const repeatsEmployee = ({ source, value }: { source: string; value?: string }) => source === "system" && (value === "PERSONNEL_CODE" || value === "PERSONNEL_NAME");

// Keywords inside SA_* belong to another payroll.
const withoutOtherPayrolls = (text: string) => text.replace(/\bSA_(?:SUM|AVG|MIN|MAX|COUNT|VALUE)\s*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)/g, " ");

type FormulaColumn = Pick<PayrollPreviewColumnDto, "key" | "source" | "value" | "aggregateFormula">;

// System keywords that formulas read directly, like on 1Office. A column with the same keyword wins.
export function implicitPayrollSystemKeys(columns: FormulaColumn[]) {
  const own = new Set(columns.map(({ key }) => key.toUpperCase()));
  const names = columns.flatMap(({ source, value, aggregateFormula }) =>
    withoutOtherPayrolls(`${source === "formula" ? value ?? "" : ""} ${aggregateFormula ?? ""}`.replace(/"(?:[^"]|"")*"/g, " ").toUpperCase()).match(/[A-Z][A-Z0-9_]*/g) ?? []);
  return [...new Set(names)].filter((name) => payrollSystemRules.has(name) && !own.has(name));
}

export function payrollSystemKeys(columns: FormulaColumn[]) {
  return new Set([...columns.flatMap(({ source, value }) => source === "system" && value && !isPersonKey(value) ? [value] : []), ...implicitPayrollSystemKeys(columns)]);
}
