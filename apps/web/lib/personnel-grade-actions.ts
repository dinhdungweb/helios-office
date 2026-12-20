"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { GradeImportDetail, GradeImportSummary, PositionGrades, SalaryGrade, SalaryGradeCatalog } from "./personnel-grades";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const validId = /^[\w-]{1,128}$/;

async function request<T>(path: string, method = "GET", body?: unknown): Promise<Result<T>> {
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
  try {
    const result = await fetch(getApiBaseUrl() + path, {
      method, cache: "no-store",
      headers: { Authorization: "Bearer " + token, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await result.json().catch(() => null);
    if (result.ok && data) return { ok: true, data };
    const message = Array.isArray(data?.message) ? data.message.join(". ") : data?.message;
    return { ok: false, error: result.status < 500 && typeof message === "string" ? message : "Không thể xử lý ngạch bậc lương." };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}

export async function getSalaryGradeCatalog() {
  return request<SalaryGradeCatalog>("/salary-grades");
}

export async function getPositionGrades(employeeId: string, positionId: string): Promise<Result<PositionGrades>> {
  if (!validId.test(employeeId) || !validId.test(positionId)) return { ok: false, error: "Vị trí không hợp lệ." };
  return request<PositionGrades>("/employees/" + employeeId + "/salary-grades?positionId=" + positionId);
}

export async function saveSalaryGrade(input: Omit<SalaryGrade, "id" | "updatedAt">, existing?: Pick<SalaryGrade, "id" | "updatedAt">) {
  if (existing && !validId.test(existing.id)) return { ok: false, error: "Mã định danh không hợp lệ." } as const;
  const result = existing
    ? await request<SalaryGrade>("/salary-grades/" + existing.id, "PATCH", { ...input, updatedAt: existing.updatedAt })
    : await request<SalaryGrade>("/salary-grades", "POST", input);
  if (!result.ok) return result;
  revalidatePath("/admin/settings/salary-grades");
  return { ok: true, grade: result.data } as const;
}

export async function updateSalaryGradeStatus(existing: Pick<SalaryGrade, "id" | "updatedAt">, status: SalaryGrade["status"]) {
  if (!validId.test(existing.id)) return { ok: false, error: "Mã định danh không hợp lệ." } as const;
  const result = await request<SalaryGrade>("/salary-grades/" + existing.id, "PATCH", { status, updatedAt: existing.updatedAt });
  if (!result.ok) return result;
  revalidatePath("/admin/settings/salary-grades");
  return { ok: true, grade: result.data } as const;
}

export async function deleteSalaryGrade(existing: Pick<SalaryGrade, "id" | "updatedAt">) {
  if (!validId.test(existing.id)) return { ok: false, error: "Mã định danh không hợp lệ." } as const;
  const result = await request<{ id: string }>("/salary-grades/" + existing.id, "DELETE", { updatedAt: existing.updatedAt });
  if (result.ok) revalidatePath("/admin/settings/salary-grades");
  return result;
}

export async function getGradeHistory() {
  return request<{items: GradeImportSummary[]}>("/salary-grades/import-history");
}

export async function getGradeDetail(id: string) {
  if (!id || !validId.test(id)) return { ok: false, error: "Lần import không hợp lệ." } as const;
  return request<GradeImportDetail>("/salary-grades/import-history/" + id);
}

export async function importGrades(data: FormData): Promise<Result<string>> {
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
  try {
    const response = await fetch(getApiBaseUrl() + "/salary-grades/import", {
      method: "POST", headers: { Authorization: "Bearer " + token }, body: data, cache: "no-store"
    });
    const record = await response.json().catch(() => null);
    if (response.ok && record?.id) {
      revalidatePath("/admin/settings/salary-grades", "layout");
      return { ok: true, data: record.id };
    }
    const message = Array.isArray(record?.message) ? record.message.join(". ") : record?.message;
    return { ok: false, error: response.status < 500 && typeof message === "string" ? message : "Không nhập được tệp Excel." };
  } catch {
    return { ok: false, error: "Mất kết nối. Hãy kiểm tra lịch sử import trước khi thử lại." };
  }
}

export async function exportGrades(ids: string[]): Promise<Result<string>> {
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
  try {
    const response = await fetch(getApiBaseUrl() + "/salary-grades/export", {
      method: "POST", cache: "no-store", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify(ids.length ? { ids } : {})
    });
    if (response.ok) return { ok: true, data: Buffer.from(await response.arrayBuffer()).toString("base64") };
    const record = await response.json().catch(() => null);
    return { ok: false, error: response.status < 500 && typeof record?.message === "string" ? record.message : "Không xuất được tệp Excel." };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}

export async function deleteSalaryGrades(items: Pick<SalaryGrade, "id" | "updatedAt">[]) {
  const result = await request<{count: number}>("/salary-grades/delete", "POST", { items });
  if (result.ok) revalidatePath("/admin/settings/salary-grades");
  return result;
}

type GradePositionOptions = {
  titles: { id: string; name: string }[];
  groups: { id: string; name: string }[];
  parents: { id: string; parentId: string | null }[];
};

export async function getGradePositionOptions() {
  return request<GradePositionOptions>("/salary-grades/position-options");
}

export async function createGradePosition(input: {
  code?: string; name: string; parentId?: string; titleId?: string; permissionGroupId?: string;
  salaryMin?: number; salaryMax?: number; description?: string;
}) {
  const result = await request<{ id: string; code: string; name: string }>("/salary-grades/positions", "POST", input);
  if (result.ok) {
    revalidatePath("/admin/settings/job-positions");
    revalidatePath("/admin/settings/salary-grades");
  }
  return result;
}
