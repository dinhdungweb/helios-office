"use server";
import { revalidatePath } from "next/cache";
import { leaveReportRequest } from "./leave-report-api";
import type { LeaveManualData, LeaveManualRow } from "./leave-report-format";
export async function getLeaveManualAction(id: string, year: number) {
  return leaveReportRequest<LeaveManualData>(
    `/${encodeURIComponent(id)}/entries?year=${year}`,
  );
}
export async function saveLeaveManualAction(
  id: string,
  year: number,
  revision: string,
  rows: LeaveManualRow[],
) {
  const result = await leaveReportRequest<LeaveManualData>(
    `/${encodeURIComponent(id)}/entries`,
    "POST",
    { year, revision, rows },
  );
  if (result.ok) {
    revalidatePath("/user/attendance/leave-balances");
    revalidatePath("/user/requests/balances");
  }
  return result;
}
export async function recalculateLeaveAction(id: string, year: number, month?: number | null) {
  const result = await leaveReportRequest<{ employeeId: string; year: number }>(
    `/${encodeURIComponent(id)}/recalculate`,
    "POST",
    { year, ...(month ? {month} : {}) },
  );
  if (result.ok) {
    revalidatePath("/user/attendance/leave-balances");
    revalidatePath("/user/requests/balances");
  }
  return result;
}

export async function getLeaveEditHistoryAction(id: string, page: number) {
  return leaveReportRequest<{
    items: import("./leave-report-format").LeaveEdit[];
    hasMore: boolean;
  }>(`/${encodeURIComponent(id)}/edit-history?page=${page}`);
}
