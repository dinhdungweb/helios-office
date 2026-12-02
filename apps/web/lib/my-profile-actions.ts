"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

async function send(path: string, method: "POST" | "PATCH", body: Record<string, string>) {
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." } as const;

  try {
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store"
    });
    const data = await response.json().catch(() => null) as { id?: string; message?: string | string[] } | null;
    if (!response.ok || !data?.id) {
      const message = Array.isArray(data?.message) ? data.message.join(". ") : data?.message;
      return { ok: false, error: (response.status < 500 && message) || "Không lưu được. Vui lòng thử lại." } as const;
    }
    revalidatePath("/user");
    revalidatePath("/user/profile");
    return { ok: true, id: data.id } as const;
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." } as const;
  }
}

export async function saveMyContact(input: Partial<Record<"phone" | "personalEmail" | "currentAddress", string>>) {
  return send("/employees/me", "PATCH", input);
}

export async function requestMyProfileChange(input: { field: string; value: string; recordId?: string; reason: string }) {
  return send("/employees/me/change-requests", "POST", input);
}
