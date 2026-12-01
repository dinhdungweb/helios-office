"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export async function createEmployeeRewardAction(employeeId: string, form: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  const value = (name: string) => String(form.get(name) ?? "").trim();
  const amount = value("amount");
  const decisionNumber = value("decisionNumber");
  const decisionDate = value("decisionDate");
  const effectiveDate = value("effectiveDate");
  const rewardForm = value("form");
  const payment = value("payment");
  if (!decisionNumber || !decisionDate || !effectiveDate || !rewardForm) {
    return { ok: false, error: "Nhập số quyết định, ngày quyết định, ngày hiệu lực và hình thức." };
  }
  if (amount && (!/^\d+$/.test(amount) || !Number.isSafeInteger(Number(amount)) || Number(amount) < 1)) {
    return { ok: false, error: "Tiền thưởng phải là số nguyên dương, tính bằng đồng." };
  }
  if (Boolean(amount) !== Boolean(payment)) {
    return { ok: false, error: "Nhập cả tiền thưởng và kiểu thanh toán." };
  }
  try {
    const token = await getSessionAccessToken();
    if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
    const result = await fetch(`${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/rewards`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        decisionNumber, decisionDate, effectiveDate, form: rewardForm,
        issuingAuthority: value("issuingAuthority") || undefined,
        reason: value("reason") || undefined,
        ...(amount ? { amount: Number(amount), payment } : {})
      })
    });
    if (!result.ok) {
      const body = await result.json().catch(() => null) as { message?: unknown } | null;
      const error = result.status < 500 && typeof body?.message === "string" ? body.message : "Không lưu được khen thưởng. Kiểm tra lại các trường đã nhập.";
      return { ok: false, error };
    }
    revalidatePath("/user");
    revalidatePath("/user/profile");
    return { ok: true };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}
