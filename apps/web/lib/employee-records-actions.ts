"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

// Phase 4 task 3: changes to an employee's records. Only these sub-resources of /employees/:id are
// accepted, so the action cannot be pointed at another route.
const RESOURCES = ["identity-documents", "tax-insurance", "bank-accounts", "dependents", "qualifications", "experiences"] as const;
export type RecordResource = (typeof RESOURCES)[number];

export async function employeeRecordAction(input: {
  employeeId: string;
  resource: RecordResource;
  method: "POST" | "PATCH" | "PUT" | "DELETE";
  itemId?: string;
  body?: unknown;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!RESOURCES.includes(input.resource) || !/^[\w-]+$/.test(input.employeeId) || (input.itemId && !/^[\w-]+$/.test(input.itemId))) return { ok: false, error: "Yêu cầu không hợp lệ." };
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục." };
  const path = `/employees/${input.employeeId}/${input.resource}${input.itemId ? `/${input.itemId}` : ""}`;
  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method: input.method,
      headers: { Authorization: `Bearer ${accessToken}`, ...(input.body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: input.body !== undefined ? JSON.stringify(input.body) : undefined,
      cache: "no-store"
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
      const message = Array.isArray(body?.message) ? body.message.join(". ") : body?.message;
      if (response.status === 403 && !message) return { ok: false, error: "Tài khoản hiện tại không có quyền sửa mục này." };
      return { ok: false, error: response.status >= 500 || !message ? "Không lưu được. Vui lòng thử lại sau." : message };
    }
    revalidatePath("/user");
    return { ok: true };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Vui lòng thử lại sau." };
  }
}
