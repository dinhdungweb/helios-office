"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { DecisionKind } from "@/lib/decisions";

// HR-19: create a personnel decision (sent for approval right away).
export type DecisionInput = {
  kind: DecisionKind;
  number?: string;
  decidedDate: string;
  effectiveDate: string;
  issuer?: string;
  reason?: string;
  note?: string;
  items: { employeeId: string; departmentId?: string; positionId?: string; jobTitleId?: string; managerId?: string; salary?: { lines: { componentId: string; amount: number }[]; insuranceSalary?: number } }[];
};

export async function createDecisionAction(input: DecisionInput): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục." };
  const clean = <T extends Record<string, unknown>>(value: T) => Object.fromEntries(Object.entries(value).filter(([, item]) => item !== "" && item !== undefined)) as T;
  const body = { ...clean({ ...input, items: undefined }), items: input.items.map((item) => clean(item)) };
  try {
    const response = await fetch(`${getApiBaseUrl()}/personnel-decisions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store"
    });
    const payload = (await response.json().catch(() => null)) as { id?: string; message?: string | string[] } | null;
    if (!response.ok) {
      const message = (Array.isArray(payload?.message) ? payload.message : payload?.message ? [payload.message] : []).map((item) => item.replace(/^(?:[A-Za-z]+\.(?:\d+\.)?)+/, "")).join(". ");
      return { ok: false, error: response.status >= 500 || !message ? "Không lưu được. Vui lòng thử lại sau." : message };
    }
    revalidatePath("/apps/personnel-decision");
    return { ok: true, id: payload!.id! };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Vui lòng thử lại sau." };
  }
}
