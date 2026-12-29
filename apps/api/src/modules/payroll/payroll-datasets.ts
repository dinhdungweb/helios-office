import type { Prisma } from "@prisma/client";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import type { PayrollData } from "./payroll-expression";
import { NUMBER_DEPENDENT, payrollSystemKeys } from "./payroll-system-keys";
import { PERSON_KEYS, type PayrollRowContext } from "./payroll-template-preview";
import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";

const rowsField = { table: "PayrollDataset", column: "rowsCipher" };
const mentions = (columns: PayrollPreviewColumnDto[], pattern: RegExp) =>
  columns.some(({ source, value, aggregateFormula }) => (source === "formula" && pattern.test(value ?? "")) || pattern.test(aggregateFormula ?? ""));
const personPattern = new RegExp(`\\b(${PERSON_KEYS.join("|")})\\b`, "i");

export const payrollPersonSelect = { code: true, fullName: true, position: { select: { name: true } } } satisfies Prisma.EmployeeSelect;
export type PayrollPerson = Prisma.EmployeeGetPayload<{ select: typeof payrollPersonSelect }>;

export function sealPayrollRows(pii: PiiCipherService, rows: string[][]) {
  return pii.encrypt(JSON.stringify(rows), rowsField);
}

export function openPayrollRows(pii: PiiCipherService, stored: string) {
  return JSON.parse(pii.decrypt(stored, rowsField)) as string[][];
}

// PY-06: the data a formula may read. A dataset imported into the cycle wins over the template's one with the same keyword.
export async function payrollCycleContext(tx: Prisma.TransactionClient, pii: PiiCipherService, cycleId: string, periodEnd: Date,
  columns: PayrollPreviewColumnDto[]): Promise<PayrollRowContext> {
  const month = periodEnd.toISOString().slice(0, 7);
  if (!mentions(columns, /_DATA_VALUE\b/i)) return { month };
  const { templateId } = await tx.payrollCycle.findUniqueOrThrow({ where: { id: cycleId }, select: { templateId: true } });
  const rows = await tx.payrollDataset.findMany({ where: { OR: [{ cycleId }, ...(templateId ? [{ templateId }] : [])] } });
  const data = new Map<string, PayrollData>();
  for (const row of rows.sort((a, b) => Number(Boolean(a.cycleId)) - Number(Boolean(b.cycleId)))) {
    data.set(row.keyword, { columns: row.columns as string[], rows: openPayrollRows(pii, row.rowsCipher) });
  }
  return { month, data };
}

export function payrollPersonContext(context: PayrollRowContext, employee: PayrollPerson): PayrollRowContext {
  return { ...context, person: { PERSONNEL_CODE: employee.code, PERSONNEL_NAME: employee.fullName, JOB_TITLE: employee.position?.name ?? "" } };
}

export async function payrollEmployeeContext(tx: Prisma.TransactionClient, pii: PiiCipherService, cycleId: string, periodEnd: Date,
  columns: PayrollPreviewColumnDto[], employeeId: string) {
  const context = await payrollCycleContext(tx, pii, cycleId, periodEnd, columns);
  if (!mentions(columns, personPattern)) return context;
  return payrollPersonContext(context, await tx.employee.findUniqueOrThrow({ where: { id: employeeId }, select: payrollPersonSelect }));
}

export function usesDependents(columns: PayrollPreviewColumnDto[]) {
  return payrollSystemKeys(columns).has(NUMBER_DEPENDENT);
}

// PY-12: a dependent counts for the whole period when registered on any day of it.
export function payrollDependents(tx: Prisma.TransactionClient, employeeId: string, period: { periodStart: Date; periodEnd: Date }) {
  return tx.employeeRelative.count({ where: {
    employeeId, isDependent: true,
    AND: [{ OR: [{ dependentFrom: null }, { dependentFrom: { lte: period.periodEnd } }] },
      { OR: [{ dependentTo: null }, { dependentTo: { gte: period.periodStart } }] }]
  } });
}
