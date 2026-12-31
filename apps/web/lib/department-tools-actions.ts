"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { SettingDifference } from "@/lib/personnel-category-types";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
export type DepartmentHistoryEntry = {
  id: string; action: "create" | "update" | "archive" | "restore" | "delete"; createdAt: string;
  actor: string | null; code: string; name: string; details: SettingDifference[];
};
export type DepartmentImportBatch = {
  job: string; actor: string | null; started: string; finished: string; total: number; success: number;
  fields: number[]; columns: string[]; rows?: { cells: string[]; error?: string; skipped?: number[] }[];
};

async function request<T>(path: string, body?: unknown): Promise<Result<T>> {
  try {
    const token = await getSessionAccessToken();
    if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn, hãy đăng nhập lại." };
    const response = await fetch(getApiBaseUrl() + path, {
      method: body === undefined ? "GET" : "POST",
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
