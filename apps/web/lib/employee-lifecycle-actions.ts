"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

type TerminationAction =
  | { kind: "schedule"; lastWorkingDate: string; reason: string; handover: string }
  | { kind: "cancel"; reason: string }
  | { kind: "lock" };

export async function changeEmployeeTermination(employeeId: string, action: TerminationAction): Promise<{ ok: true } | { ok: false; error: string }> {
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
  const path = action.kind === "schedule" ? "terminate" : action.kind === "cancel" ? "termination" : "lock-account";
  const body = action.kind === "schedule"
    ? { lastWorkingDate: action.lastWorkingDate, reason: action.reason, handover: action.handover || undefined }
    : action.kind === "cancel" ? { reason: action.reason } : undefined;
  try {
    const response = await fetch(`${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/${path}`, {
      method: action.kind === "cancel" ? "DELETE" : "POST",
      headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store"
    });
    if (!response.ok) {
      const result = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
      const message = Array.isArray(result?.message) ? result.message.join(". ") : result?.message;
      return { ok: false, error: response.status >= 500 ? "Máy chủ chưa xử lý được. Vui lòng thử lại." : message || "Không thể cập nhật lịch nghỉ việc." };
    }
    revalidatePath("/user");
    return { ok: true };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}
