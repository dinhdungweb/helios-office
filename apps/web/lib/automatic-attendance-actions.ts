"use server";
import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { AutomaticInput, AutomaticList, AutomaticPerson, AutomaticQuery } from "./automatic-attendance-types";

async function request<T>(path: string, method = "GET", body?: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
  try {
    const response = await fetch(`${getApiBaseUrl()}/automatic-attendance${path}`, { method, headers: { Authorization: `Bearer ${accessToken}`, ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), cache: "no-store" });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      return { ok: false, error: response.status === 403 ? "Bạn không có quyền thực hiện thao tác này." : response.status >= 500 ? "Không xử lý được. Vui lòng tải lại và kiểm tra bản ghi." : Array.isArray(error?.message) ? error.message.join(". ") : error?.message ?? "Yêu cầu không hợp lệ." };
    }
    if (method !== "GET") { revalidatePath("/user/attendance/timesheet/automatic"); revalidatePath("/user/attendance/timesheet"); revalidatePath("/user/attendance"); }
    return { ok: true, data: await response.json() as T };
  } catch { return { ok: false, error: "Không kết nối được máy chủ." }; }
}
export type AutoImportLine = { code:string; startDate?:string; endDate?:string; error?:string };
export type AutoImportBatch = { job:string; started:string; ended:string; name:string; total:number; created:number; rows:(AutoImportLine & { recognizedName?:string })[] };
export async function importAutomaticRows(rows:AutoImportLine[]) {
  return request<{job:string}>("/import","POST",{rows});
}
export async function removeAutomaticBatches(ids:string[]) {
  return request<{count:number}>("/import-history/remove","POST",{ids});
}
export async function getAutomaticBatches(job?:string) {
  return request<AutoImportBatch[]>("/import-history"+(job?"?job="+encodeURIComponent(job):""));
}

export async function listAutomaticAttendance(query: AutomaticQuery) {
  const p = new URLSearchParams({ page: String(query.page ?? 1), limit: "50" });
  if (query.ruleId) p.set("ruleId",query.ruleId);
  if (query.q) p.set("q", query.q);
  if(query.sort)p.set("sort",query.sort);
  if(query.order)p.set("order",query.order);
  if(query.departmentId)p.set("departmentId",query.departmentId);
  if(query.jobTitleId)p.set("jobTitleId",query.jobTitleId);
  if(query.match)p.set("match",query.match);
  if(query.criteria)p.set("criteria",query.criteria);
  if(query.filter)p.set("filter",query.filter);
  if (query.from) p.set("from", query.from);
  if (query.to) p.set("to", query.to);
  return request<AutomaticList>(`?${p}`);
}
export async function automaticAttendanceOptions() { return request<AutomaticPerson[]>("/options"); }
export async function saveAutomaticAttendance(rows: AutomaticInput[], id?: string) {
  if (id) return request(`/${encodeURIComponent(id)}`, "PATCH", { startDate: rows[0]?.startDate, endDate: rows[0]?.endDate });
  return request("", "POST", { rows });
}
export async function removeAutomaticAttendance(ids: string[]) { return request("/bulk-delete","POST",{ids}); }
