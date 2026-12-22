"use server";
import { revalidatePath } from "next/cache";
import { leaveReportRequest } from "./leave-report-api";

export async function changeCompensation(input: {
  action: "add" | "use" | "close" | "reopen";
  date: string;
  employeeIds: string[];
  hours?: number;
  note?: string;
  operationId: string;
}) {
  const result = await leaveReportRequest<{ changed: number }>("/compensatory", "POST", input);
  if (result.ok) revalidatePath("/user/attendance/compensatory");
  return result;
}

export type CompensationImportRow = { code: string; date: string; hours: number };
export async function importCompensation(input: {
  year: number;
  file: string;
  opening: boolean;
  operationId: string;
  rows: CompensationImportRow[];
}) {
  const result = await leaveReportRequest<{ changed: number }>("/compensatory/imports", "POST", input);
  if (result.ok) revalidatePath("/user/attendance/compensatory");
  return result;
}
export async function compensationImports() {
  return leaveReportRequest<
    Array<{
      id: string;
      createdAt: string;
      actorAccount: { displayName: string } | null;
      afterValue: { year: number; opening: boolean; file: string; count: number; changed: number };
    }>
  >("/compensatory/imports");
}
