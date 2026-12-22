"use server";
import { revalidatePath } from "next/cache";
import { leaveReportRequest } from "./leave-report-api";

export async function changeCompensation(input: {
  action: "add" | "use" | "close" | "reopen";
  date: string;
  employeeIds: string[];
  hours?: number;
  reasonCode?: string;
  note?: string;
  operationId: string;
}) {
  const result = await leaveReportRequest<{ changed: number }>("/compensatory", "POST", input);
  if (result.ok) revalidatePath("/user/attendance/compensatory");
  return result;
}

export type CompensationImportRow = { code: string; date: string; hours: number; note?: string };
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

type Choice = { id: string; name: string };
export type Rule = {
  departmentIds: string[];
  positionIds: string[];
  jobTitleIds: string[];
  levelIds: string[];
  ratio: number;
  expiry: string;
  advance: boolean;
  maxHours: number;
};
export type FundSettings = {
  enabled: boolean;
  leaveTypeId: string;
  minutesPerDay: number;
  minimum: string;
  automatic: boolean;
  delay: number;
  rules: Rule[];
};
export type SettingsData = {
  admin: boolean;
  types: Choice[];
  departments: Choice[];
  positions: Choice[];
  titles: Choice[];
  levels: Choice[];
  settings: FundSettings;
};
export async function saveCompensationSettings(input: FundSettings) {
  const result = await leaveReportRequest<{ saved: boolean }>("/compensatory/settings", "PUT", input);
  if (result.ok) {
    revalidatePath("/user/attendance/compensatory");
    revalidatePath("/user/attendance/settings/compensatory");
  }
  return result;
}
