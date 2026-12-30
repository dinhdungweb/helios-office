import { Prisma } from "@prisma/client";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import type { PayrollCycleCalculationSegmentDto } from "./payroll-cycle-calculation.dto";
import type { PayrollFormulaProblem } from "./payroll-template-preview";

const amountField = { table: "PayrollItem", column: "amountsCipher" };
const dataField = { table: "PayrollItem", column: "importedDataCipher" };
const calculationField = { table: "PayrollItem", column: "calculationCipher" };
const notesField = { table: "PayrollItem", column: "fieldNotesCipher" };

export type PayrollFieldNote = { field: string; segment: number; text: string; employeeVisible: boolean };

export function sealPayrollFieldNotes(pii: PiiCipherService, notes: PayrollFieldNote[]) {
  return pii.encrypt(JSON.stringify(notes), notesField);
}

export function openPayrollFieldNotes(pii: PiiCipherService, stored: string | null) {
  return stored ? JSON.parse(pii.decrypt(stored, notesField)) as PayrollFieldNote[] : [];
}

export type PayrollCalculationSnapshot = {
  inputs: PayrollCycleCalculationSegmentDto[];
  segments: Record<string, string>[];
  totals: Record<string, string>;
  problems?: PayrollFormulaProblem[];
};

export function sealPayrollCalculation(pii: PiiCipherService, snapshot: PayrollCalculationSnapshot) {
  return pii.encrypt(JSON.stringify(snapshot), calculationField);
}

export function openPayrollCalculation(pii: PiiCipherService, value: string | null) {
  return value ? JSON.parse(pii.decrypt(value, calculationField)) as PayrollCalculationSnapshot : null;
}

export function sealPayrollImport(pii: PiiCipherService, amounts: { gross: string | null; net: string }, data: Record<string, string>) {
  return {
    amountsCipher: pii.encrypt(JSON.stringify(amounts), amountField),
    importedDataCipher: Object.keys(data).length ? pii.encrypt(JSON.stringify(data), dataField) : null
  };
}

export function payrollAmounts(pii: PiiCipherService, row: {
  amountsCipher: string | null; grossAmount?: Prisma.Decimal | null; netAmount: Prisma.Decimal | null;
}) {
  if (!row.amountsCipher) return { gross: row.grossAmount ?? null, net: row.netAmount! };
  const { gross, net } = JSON.parse(pii.decrypt(row.amountsCipher, amountField)) as { gross: string | null; net: string };
  return { gross: gross === null ? null : new Prisma.Decimal(gross), net: new Prisma.Decimal(net) };
}

export function openPayrollImportData(pii: PiiCipherService, value: string | null) {
  return value ? JSON.parse(pii.decrypt(value, dataField)) as Record<string, string> : {};
}
