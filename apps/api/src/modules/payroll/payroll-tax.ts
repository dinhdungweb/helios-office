import { monthlyTaxRelief } from "../attendance/attendance-template-month-sources";
import { PayrollDecimal } from "./payroll-expression";
import { personalIncomeTax } from "./personal-income-tax";

type Decimal = InstanceType<typeof PayrollDecimal>;
export type PayrollTaxView = "month" | "quarter" | "year";
// One payroll row of one person. `values` holds the payroll columns by keyword.
export type PayrollTaxEntry = { month: string; values: Record<string, string>; dependents: number };

// The payroll columns 1Office reads for this report.
export const taxKeywords = {
  gross: "GROSS_INCOME", taxable: "TAXABLE_INCOME", nonTaxable: "NON_TAXABLE_INCOME", insurance: "DEDUCT_INSURANCE",
  deduction: "DEDUCT_TOTAL", assessable: "ASSESSABLE_INCOME", rate: "RATE_TAX", tax: "PIT", dependents: "NUMBER_RELATION"
} as const;

const zero = new PayrollDecimal(0);
const add = (values: Decimal[]) => values.reduce((total, value) => total.plus(value), zero);

function read(entry: PayrollTaxEntry, ...keys: string[]): Decimal | null {
  for (const key of keys) {
    const value = entry.values[key];
    if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)) return new PayrollDecimal(value);
  }
  return null;
}

const readAll = (entries: PayrollTaxEntry[], key: string) => entries.flatMap((entry) => read(entry, key) ?? []);

function monthTotals(month: string, entries: PayrollTaxEntry[]) {
  const relief = monthlyTaxRelief(month);
  const self = new PayrollDecimal(Number(relief.DEDUCT_PRIVATE ?? 0));
  const perDependent = new PayrollDecimal(Number(relief.TAX_PERSON ?? 0));
  // Personal relief and dependents count once a month, however many payrolls the person is on.
  const dependents = PayrollDecimal.max(...entries.map((entry) => read(entry, taxKeywords.dependents, "NUMBER_DEPENDENT") ?? new PayrollDecimal(entry.dependents)));
  const taxable = add(readAll(entries, taxKeywords.taxable));
  const insurance = add(readAll(entries, taxKeywords.insurance));
  const ownDeduction = readAll(entries, taxKeywords.deduction);
  const deduction = ownDeduction.length ? PayrollDecimal.max(...ownDeduction) : self.plus(dependents.times(perDependent)).plus(insurance);
  const ownAssessable = readAll(entries, taxKeywords.assessable);
  return {
    dependents, perDependent, self, insurance, taxable, deduction,
    gross: add(readAll(entries, taxKeywords.gross)), nonTaxable: add(readAll(entries, taxKeywords.nonTaxable)),
    assessable: ownAssessable.length ? add(ownAssessable) : PayrollDecimal.max(0, taxable.minus(deduction)),
    tax: add(readAll(entries, taxKeywords.tax)), rate: readAll(entries, taxKeywords.rate).at(-1) ?? null
  };
}

// PY-12: the figures of one person on "Thuế TNCN". The year view settles the tax again on the income of the whole year.
export function payrollTaxFigures(view: PayrollTaxView, entries: PayrollTaxEntry[]) {
  const names = [...new Set(entries.map(({ month }) => month))].sort();
  const months = names.map((month) => monthTotals(month, entries.filter((entry) => entry.month === month)));
  const sum = (key: "gross" | "taxable" | "nonTaxable" | "dependents" | "self" | "insurance" | "deduction" | "assessable" | "tax") => add(months.map((month) => month[key]));
  const taxable = sum("taxable"), deduction = sum("deduction"), withheld = sum("tax");
  const assessable = view === "year" ? PayrollDecimal.max(0, taxable.minus(deduction)) : sum("assessable");
  // The yearly brackets are twelve times the monthly ones.
  const due = personalIncomeTax(assessable.div(12), names.at(-1)!).times(12).toDecimalPlaces(0);
  const text = (value: Decimal) => value.toFixed();
  return {
    rate: months.flatMap(({ rate }) => rate ?? []).at(-1)?.toFixed() ?? null,
    gross: text(sum("gross")), taxable: text(taxable), nonTaxable: text(sum("nonTaxable")),
    dependents: text(sum("dependents")), perDependent: text(months.at(-1)!.perDependent), self: text(sum("self")), insurance: text(sum("insurance")),
    deduction: text(deduction), assessable: text(assessable), tax: text(withheld),
    ...(view === "year" && { due: text(due), remaining: text(PayrollDecimal.max(0, due.minus(withheld))), overpaid: text(PayrollDecimal.max(0, withheld.minus(due))) })
  };
}

// The closest department marked as a company, going up from the person's own.
export function companyOf(departmentId: string, departments: Map<string, { id: string; name: string; parentId: string | null; permissionStructure: string }>) {
  const visited = new Set<string>();
  let node = departments.get(departmentId);
  while (node && !visited.has(node.id)) {
    if (node.permissionStructure === "company") return { id: node.id, name: node.name };
    visited.add(node.id);
    node = node.parentId ? departments.get(node.parentId) : undefined;
  }
  return null;
}
