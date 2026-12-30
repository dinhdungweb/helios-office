import type { PayrollCycleItems } from "./payroll-cycle";

export const payrollFormulaErrorSlot = "payroll-formula-errors";

// The table behind the warning next to the payroll name: one line per column and error.
export function payrollFormulaErrors(items: PayrollCycleItems["items"]) {
  const errors = new Map<string, { key: string; message: string; count: number; code: string }>();
  for (const { code, calculation } of items) {
    for (const { key, message } of calculation?.problems ?? []) {
      const id = `${key}\n${message}`;
      const known = errors.get(id);
      if (known) known.count++;
      else errors.set(id, { key, message, count: 1, code });
    }
  }
  return [...errors.values()];
}
