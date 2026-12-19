"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { SalaryEdit } from "@/lib/personnel-salary-drafts";
import type { RoleSalaryData, RoleSalaryInput, RoleSalaryKind, SalaryComponentKind, SalaryGroupInput } from "@/lib/salary-profiles";

// Phase 4 task 4: salary changes (PY-07) and the salary item catalog (PY-05 minimal).

type Result = { ok: true } | { ok: false; error: string };

async function send(path: string, method: "POST" | "PATCH" | "PUT" | "DELETE", body?: unknown, forbidden = "Tài khoản hiện tại không có quyền quản lý lương."): Promise<Result> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục." };
  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers: { Authorization: `Bearer ${accessToken}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store"
    });
    if (response.ok) return { ok: true };
    const payload = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
    const message = (Array.isArray(payload?.message) ? payload.message : payload?.message ? [payload.message] : []).map((item) => item.replace(/^(?:[A-Za-z]+\.(?:\d+\.)?)+/, "")).join(". ");
    if (response.status === 403) return { ok: false, error: message || forbidden };
    return { ok: false, error: response.status >= 500 || !message ? "Không lưu được. Vui lòng thử lại sau." : message };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Vui lòng thử lại sau." };
  }
}

export async function saveSalaryEditAction(employeeId: string, changes: SalaryEdit): Promise<Result> {
  if (!/^[\w-]{1,128}$/.test(employeeId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  const result = await send(`/employees/${employeeId}/salary-profiles`, "PATCH", changes);
  if (result.ok) revalidatePath("/user");
  return result;
}

export async function addSalaryProfileAction(employeeId: string, group: SalaryGroupInput): Promise<Result> {
  if (!/^[\w-]+$/.test(employeeId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  const result = await send(`/employees/${employeeId}/salary-profiles`, "POST", group);
  if (result.ok) revalidatePath("/user");
  return result;
}

export async function createSalaryComponentsAction(rows: { name: string; kind: SalaryComponentKind; taxable: boolean; insurable: boolean; description?: string }[]): Promise<Result> {
  const valid = rows.filter((row) => row.name.trim().length >= 2);
  if (!valid.length) return { ok: false, error: "Hãy nhập ít nhất một tên khoản (từ 2 ký tự)." };
  for (const row of valid) {
    const result = await send("/salary-components", "POST", { ...row, name: row.name.trim(), description: row.description?.trim() || undefined });
    if (!result.ok) return result;
  }
  revalidatePath("/admin/settings/salary-components");
  return { ok: true };
}

export async function deleteSalaryComponentsAction(ids: string[]): Promise<Result> {
  for (const id of [...new Set(ids)].filter((item) => /^[\w-]+$/.test(item))) {
    const result = await send(`/salary-components/${id}`, "DELETE");
    if (!result.ok) return result;
  }
  revalidatePath("/admin/settings/salary-components");
  return { ok: true };
}

// AT-54: the "Lương lưu động" dialog loads and saves the whole set.
export async function loadRoleSalariesAction(employeeId: string, kind: RoleSalaryKind): Promise<{ ok: true; data: RoleSalaryData } | { ok: false; error: string }> {
  if (!/^[\w-]+$/.test(employeeId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục." };
  try {
    const response = await fetch(`${getApiBaseUrl()}/employees/${employeeId}/role-salaries/${kind}`, { headers: { Authorization: `Bearer ${accessToken}` }, cache: "no-store" });
    if (response.status === 403) return { ok: false, error: "Không có quyền xem lương của nhân sự này." };
    if (!response.ok) return { ok: false, error: `Không tải được lương (${response.status}).` };
    return { ok: true, data: (await response.json()) as RoleSalaryData };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Vui lòng thử lại sau." };
  }
}

export async function saveRoleSalariesAction(employeeId: string, kind: RoleSalaryKind, items: RoleSalaryInput[]): Promise<Result> {
  if (!/^[\w-]+$/.test(employeeId)) return { ok: false, error: "Yêu cầu không hợp lệ." };
  return send(`/employees/${employeeId}/role-salaries/${kind}`, "PUT", { items });
}
