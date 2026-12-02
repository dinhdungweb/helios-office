"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export async function assignEmployeeWelfareAction(employeeId: string, form: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  const value = (key: string) => String(form.get(key) ?? "").trim();
  const benefitId = value("benefitId");
  const packageId = value("packageId");
  const effectiveDate = value("effectiveDate");
  const amount = value("amount");
  const paymentMethod = value("paymentMethod");

  if ((!benefitId && !packageId) || !effectiveDate) return { ok: false, error: "Chọn phúc lợi hoặc gói phúc lợi và ngày hưởng." };
  if (benefitId && !paymentMethod) return { ok: false, error: "Hãy chọn hình thức hưởng." };
  if (amount && (!/^\d+$/.test(amount) || !Number.isSafeInteger(Number(amount)))) {
    return { ok: false, error: "Số tiền phải là số nguyên không âm, tính bằng đồng." };
  }

  try {
    const token = await getSessionAccessToken();
    if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
    const response = await fetch(`${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/welfare`, {
      method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ effectiveDate, ...(packageId ? { packageId } : { benefitId, paymentMethod, ...(amount ? { amount: Number(amount) } : {}) }) })
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { message?: unknown } | null;
      const error = response.status < 500 && typeof body?.message === "string" ? body.message : "Không gán được phúc lợi.";
      return { ok: false, error };
    }
    revalidatePath("/user");
    revalidatePath("/user/profile");
    return { ok: true };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}
