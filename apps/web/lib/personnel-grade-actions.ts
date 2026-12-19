"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { PositionGrades, SalaryGrade, SalaryGradeCatalog } from "./personnel-grades";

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
