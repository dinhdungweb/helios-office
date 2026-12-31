"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { CatalogKind } from "@/lib/org-chart-api";
import type { CategoryHistory, CategoryHistoryQuery, SettingDifference } from "@/lib/personnel-category-types";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
export type DepartmentHistoryEntry = {
  id: string; action: "create" | "update" | "archive" | "restore" | "delete"; createdAt: string;
  actor: string | null; code: string; name: string; details: SettingDifference[];
};
export type DepartmentImportBatch = {
  job: string; actor: string | null; started: string; finished: string; total: number; success: number;
  fields: number[]; columns: string[]; rows?: { cells: string[]; error?: string; skipped?: number[] }[];
};

async function request<T>(path: string, body?: unknown, method = body === undefined ? "GET" : "POST"): Promise<Result<T>> {
  try {
    const token = await getSessionAccessToken();
    if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn, hãy đăng nhập lại." };
    const response = await fetch(getApiBaseUrl() + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store"
    });
    const data = await response.json().catch(() => null);
    if (response.ok) return { ok: true, data };
    if (response.status === 403) return { ok: false, error: "Tài khoản hiện tại không có quyền quản lý phòng ban." };
    const message = Array.isArray(data?.message) ? data.message.join(". ") : data?.message;
    return { ok: false, error: response.status < 500 && message ? message : "Không xử lý được yêu cầu, hãy thử lại." };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ, hãy thử lại." };
  }
}

export async function getDepartmentHistoryAction(page: number) {
  return request<{ entries: DepartmentHistoryEntry[]; nextPage: number | null }>("/departments/history?page=" + page);
}

export async function getDepartmentImportsAction(job?: string) {
  return request<{ labels: string[]; batches: DepartmentImportBatch[] }>("/departments/import-history" + (job ? "?job=" + encodeURIComponent(job) : ""));
}

export async function importDepartmentsAction(body: { fields: number[]; columns: string[]; rows: { cells: string[] }[]; autoCreate: string[] }) {
  const result = await request<{ job: string; total: number; success: number }>("/departments/import", body);
  if (result.ok) revalidatePath("/admin/settings/org-chart");
  return result;
}

export type SavedDepartmentCatalog = { id: string; kind: CatalogKind; name: string; active: boolean };

export async function saveDepartmentCatalogAction(kind: CatalogKind, values: { name: string; active: boolean }, id?: string) {
  const result = id
    ? await request<SavedDepartmentCatalog>("/departments/catalogs/" + encodeURIComponent(id), values, "PATCH")
    : await request<SavedDepartmentCatalog>("/departments/catalogs", { kind, ...values });
  if (result.ok) revalidatePath("/admin/settings/org-chart");
  return result;
}

export async function deleteDepartmentCatalogsAction(ids: string[]) {
  const result = await request<{ deleted: number }>("/departments/catalogs/delete", { ids });
  if (result.ok) revalidatePath("/admin/settings/org-chart");
  return result;
}

export async function getDepartmentCatalogHistoryAction(id: string, query: CategoryHistoryQuery) {
  const params = new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]));
  return request<CategoryHistory>(`/departments/catalogs/${encodeURIComponent(id)}/history?${params}`);
}

// `fields` is the number of profile fields taken from the department; nothing runs when there is none.
export async function syncDepartmentEmployeesAction() {
  return request<{ fields: number }>("/departments/sync-employees", {});
}

const refresh = () => {
  revalidatePath("/admin/settings/org-chart");
  revalidatePath("/apps/personnel-profile-profile/add");
};

export async function moveDepartmentAction(id: string, direction: "up" | "down") {
  const result = await request<{ moved: boolean }>(`/departments/${encodeURIComponent(id)}/move`, { direction });
  if (result.ok) refresh();
  return result;
}

export async function restoreDepartmentRowAction(id: string, values: { code: string; parentId: string | null }) {
  const result = await request<unknown>(`/departments/${encodeURIComponent(id)}/restore`, values);
  if (result.ok) refresh();
  return result.ok ? { ok: true as const } : result;
}

// One at a time: a selection can hold a department and the one above it.
export async function closeOrDeleteDepartmentsAction(ids: string[], mode: "archive" | "delete") {
  let done = 0;
  const errors: string[] = [];
  for (const id of ids) {
    const path = "/departments/" + encodeURIComponent(id);
    const result = mode === "archive" ? await request<unknown>(path + "/archive", {}) : await request<unknown>(path, undefined, "DELETE");
    if (result.ok) done += 1;
    else errors.push(result.error);
  }
  if (done) refresh();
  return { done, errors };
}
