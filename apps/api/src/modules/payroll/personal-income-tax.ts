import { PayrollDecimal } from "./payroll-expression";

// [upper bound of the monthly assessable income, rate in percent]
type Bracket = readonly [number, number];
const from2026: readonly Bracket[] = [[10_000_000, 5], [30_000_000, 10], [60_000_000, 20], [100_000_000, 30], [Infinity, 35]];
const before2026: readonly Bracket[] = [
  [5_000_000, 5], [10_000_000, 10], [18_000_000, 15], [32_000_000, 20], [52_000_000, 25], [80_000_000, 30], [Infinity, 35]
];

const brackets = (month: string) => month >= "2026-01" ? from2026 : before2026;

// PY-12: Law 109/2025/QH15 article 9 applies to salary income from the 2026 tax period; earlier months keep the seven brackets.
export function personalIncomeTax(income: InstanceType<typeof PayrollDecimal>, month: string) {
  let tax = new PayrollDecimal(0);
  let lower = 0;
  for (const [upper, rate] of brackets(month)) {
    if (income.lte(lower)) break;
    tax = tax.plus(PayrollDecimal.min(income, upper).minus(lower).times(rate).div(100));
    lower = upper;
  }
  return tax;
}

// The rate in percent of the highest bracket the income reaches, as SA_RATE_TAX returns on 1Office.
export function personalIncomeTaxRate(income: InstanceType<typeof PayrollDecimal>, month: string) {
  return income.lte(0) ? 0 : brackets(month).find(([upper]) => income.lte(upper))![1];
}
