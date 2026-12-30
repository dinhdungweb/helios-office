import type { Prisma } from "@prisma/client";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { ConflictException, ForbiddenException } from "@nestjs/common";
import { compilePayrollExpression, payrollSheetKey, type PayrollData, type PayrollSheetRead, type PayrollSheetRow } from "./payroll-expression";
import { openPayrollCalculation, openPayrollImportData, payrollAmounts } from "./payroll-money";
import { isPersonKey, NUMBER_DEPENDENT, PERSON_KEYS, payrollSystemKeys } from "./payroll-system-keys";
import type { PayrollRowContext } from "./payroll-template-preview";
import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";

const rowsField = { table: "PayrollDataset", column: "rowsCipher" };
const mentions = (columns: PayrollPreviewColumnDto[], pattern: RegExp) =>
  columns.some(({ source, value, aggregateFormula }) => (source === "formula" && pattern.test(value ?? "")) || pattern.test(aggregateFormula ?? ""));
const personPattern = new RegExp(`\\b(${PERSON_KEYS.join("|")})\\b`, "i");

export const payrollPersonSelect = { id: true, code: true, fullName: true, position: { select: { name: true } } } satisfies Prisma.EmployeeSelect;
export type PayrollPerson = Prisma.EmployeeGetPayload<{ select: typeof payrollPersonSelect }>;

export function sealPayrollRows(pii: PiiCipherService, rows: string[][]) {
  return pii.encrypt(JSON.stringify(rows), rowsField);
}

export function openPayrollRows(pii: PiiCipherService, stored: string) {
  return JSON.parse(pii.decrypt(stored, rowsField)) as string[][];
}

// Whether the person calculating manages everyone on a payroll.
export type PayrollCoverage = (cycleId: string) => Promise<boolean>;

const sheetReads = (columns: PayrollPreviewColumnDto[]) => columns.flatMap(({ source, value, aggregateFormula }) =>
  [source === "formula" ? value : undefined, aggregateFormula].flatMap((text) => text && /\bSA_/i.test(text) ? compilePayrollExpression(text).payrollReads : []));

// PY-06: the saved lines of the other payrolls that SA_* reads. Totals over a payroll need the right to manage all of it.
async function otherPayrolls(tx: Prisma.TransactionClient, pii: PiiCipherService, cycleId: string, periodEnd: Date,
  columns: PayrollPreviewColumnDto[], covers: PayrollCoverage, employeeId?: string) {
  const reads = new Map<string, PayrollSheetRead>();
  for (const read of sheetReads(columns)) {
    const key = payrollSheetKey(read.alias, read.offset);
    reads.set(key, { ...read, own: read.own && (reads.get(key)?.own ?? true) });
  }
  if (!reads.size) return null;
  const payrolls = new Map<string, PayrollSheetRow[]>();
  for (const [key, { alias, offset, own }] of reads) {
    const month = (step: number) => new Date(Date.UTC(periodEnd.getUTCFullYear(), periodEnd.getUTCMonth() + offset + step, 1));
    const cycles = await tx.payrollCycle.findMany({ where: { deletedAt: null, periodStart: { gte: month(0), lt: month(1) }, OR: [
      { configurationKeyword: { equals: alias, mode: "insensitive" } }, { configurationKeyword: null, importedKeyword: { equals: alias, mode: "insensitive" } }
    ] }, select: { id: true, name: true }, orderBy: [{ createdAt: "desc" }, { id: "asc" }] });
    const rows: PayrollSheetRow[] = [];
    for (const cycle of cycles) {
      if (cycle.id === cycleId) throw new ConflictException(`Công thức đang lấy số từ chính bảng lương này (${alias}). Chọn tháng khác hoặc loại bảng lương khác.`);
      if (!own && !(await covers(cycle.id))) throw new ForbiddenException(`Cần quyền quản lý toàn bộ nhân sự của bảng lương "${cycle.name}" để lấy số tổng.`);
      const items = await tx.payrollItem.findMany({ where: { payrollCycleId: cycle.id, ...(own && employeeId && { employeeId }) }, orderBy: { id: "asc" }, select: {
        employeeId: true, amountsCipher: true, grossAmount: true, netAmount: true, calculationCipher: true, importedDataCipher: true, employee: { select: payrollPersonSelect }
      } });
      rows.push(...items.map((item) => {
        const { gross, net } = payrollAmounts(pii, item);
        const person = payrollPersonContext({}, item.employee).person;
        return { employeeId: item.employeeId, values: { ...person, THUC_LINH: net.toFixed(), TONG_THUNHAP: gross?.toFixed() ?? "0",
          ...openPayrollImportData(pii, item.importedDataCipher), ...openPayrollCalculation(pii, item.calculationCipher)?.totals } };
      }));
    }
    payrolls.set(key, rows);
  }
  return payrolls;
}

// PY-06: the data a formula may read. A dataset imported into the cycle wins over the template's one with the same keyword.
export async function payrollCycleContext(tx: Prisma.TransactionClient, pii: PiiCipherService, cycleId: string, periodEnd: Date,
  columns: PayrollPreviewColumnDto[], covers: PayrollCoverage, employeeId?: string): Promise<PayrollRowContext> {
  const payrolls = await otherPayrolls(tx, pii, cycleId, periodEnd, columns, covers, employeeId);
  const month = periodEnd.toISOString().slice(0, 7);
  const base = { month, ...(payrolls && { payrolls }), ...(employeeId && { employeeId }) };
  if (!mentions(columns, /_DATA_VALUE\b/i)) return base;
  const { templateId } = await tx.payrollCycle.findUniqueOrThrow({ where: { id: cycleId }, select: { templateId: true } });
  const rows = await tx.payrollDataset.findMany({ where: { OR: [{ cycleId }, ...(templateId ? [{ templateId }] : [])] } });
  const data = new Map<string, PayrollData>();
  for (const row of rows.sort((a, b) => Number(Boolean(a.cycleId)) - Number(Boolean(b.cycleId)))) {
    data.set(row.keyword, { columns: row.columns as string[], rows: openPayrollRows(pii, row.rowsCipher) });
  }
  return { ...base, data };
}

export function payrollPersonContext(context: PayrollRowContext, employee: PayrollPerson): PayrollRowContext {
  return { ...context, employeeId: employee.id, person: { PERSONNEL_CODE: employee.code, PERSONNEL_NAME: employee.fullName, JOB_TITLE: employee.position?.name ?? "" } };
}

export async function payrollEmployeeContext(tx: Prisma.TransactionClient, pii: PiiCipherService, cycleId: string, periodEnd: Date,
  columns: PayrollPreviewColumnDto[], employeeId: string, covers: PayrollCoverage) {
  const context = await payrollCycleContext(tx, pii, cycleId, periodEnd, columns, covers, employeeId);
  if (!mentions(columns, personPattern) && !columns.some(({ source, value }) => source === "system" && isPersonKey(value))) return context;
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
