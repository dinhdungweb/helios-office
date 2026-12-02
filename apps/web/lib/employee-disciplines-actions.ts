"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export async function createEmployeeDisciplineAction(employeeId: string, form: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  const value = (name: string) => String(form.get(name) ?? "").trim();
  const decisionNumber = value("decisionNumber");
  const decisionDate = value("decisionDate");
  const effectiveDate = value("effectiveDate");
  const penaltyId = value("penaltyId");
  const compensation = value("compensation");
  const execution = value("execution");
  if (!decisionNumber || !decisionDate || !effectiveDate || !penaltyId) {
    return { ok: false, error: "Nhập số quyết định, ngày quyết định, ngày hiệu lực và hình thức kỷ luật." };
  }
  if (compensation && (!/^\d+$/.test(compensation) || !Number.isSafeInteger(Number(compensation)) || Number(compensation) < 1)) {
    return { ok: false, error: "Mức bồi hoàn phải là số nguyên dương, tính bằng đồng." };
  }
  if (Boolean(compensation) !== Boolean(execution)) {
    return { ok: false, error: "Nhập cả mức bồi hoàn và hình thức thực thi." };
  }

  try {
    const token = await getSessionAccessToken();
    if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
    const response = await fetch(`${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/disciplines`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        decisionNumber, decisionDate, effectiveDate, penaltyId,
        issuingAuthority: value("issuingAuthority") || undefined,
        reason: value("reason") || undefined,
        ...(compensation ? { compensation: Number(compensation), execution } : {})
      })
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { message?: unknown } | null;
      const error = response.status < 500 && typeof body?.message === "string" ? body.message : "Không lưu được kỷ luật. Kiểm tra lại các trường đã nhập.";
      return { ok: false, error };
    }
    revalidatePath("/user");
    revalidatePath("/user/profile");
    return { ok: true };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}
