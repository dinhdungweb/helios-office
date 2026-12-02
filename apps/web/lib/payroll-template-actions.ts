"use server";

import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { PayrollPreview, PayrollPreviewInput } from "@/lib/payroll-template";
import { getTwoFactorStatus, type TwoFactorStatus } from "@/lib/two-factor-actions";

type PreviewResult =
  | { ok: true; data: PayrollPreview }
  | { ok: false; error: string; verification?: TwoFactorStatus };

export async function previewPayrollAction(input: PayrollPreviewInput): Promise<PreviewResult> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };

  const fallback = "Không tính thử được. Vui lòng thử lại sau.";
  try {
    const response = await fetch(`${getApiBaseUrl()}/payroll-templates/preview`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(input),
      cache: "no-store"
    });
    if (response.ok) return { ok: true, data: (await response.json()) as PayrollPreview };

    const body = (await response.json().catch(() => null)) as { code?: string; message?: string | string[] } | null;
    if (body?.code === "two_factor_step_up_required") {
      const status = await getTwoFactorStatus();
      return status.ok
        ? { ok: false, error: "Xác thực bảo mật 2 lớp để tính thử lương.", verification: status.data }
        : { ok: false, error: status.error };
    }
    if (response.status === 403) return { ok: false, error: "Tài khoản hiện tại không có quyền quản lý bảng lương." };
    if (response.status === 401) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." };
    const message = Array.isArray(body?.message) ? body.message.join(". ") : body?.message;
    return { ok: false, error: response.status === 400 && message ? message : fallback };
  } catch {
    return { ok: false, error: fallback };
  }
}
