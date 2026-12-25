"use server";
import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "./api-base";
import { getSessionAccessToken } from "./auth-session";
type Result<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

async function request<T>(path: string, method = "GET", body?: unknown): Promise<Result<T>> {
  try {
    const token = await getSessionAccessToken();
    const response = await fetch(getApiBaseUrl() + path, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
      cache: "no-store",
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      return {
        ok: false,
        status: response.status,
        error: Array.isArray(data.message)
          ? data.message.join(" ")
          : (data.message ?? `Không thực hiện được thao tác (${response.status}).`)
      };
    return { ok: true, data: data as T };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Thử lại sau." };
  }
}
import { warningsPath, type Choices, type WarningRecord, type WarningInput, type WarningResult } from "./contract-warnings";
export async function warningList() {
  return request<WarningRecord[]>("/contract-warnings");
}
export async function warningOptions() {
  return request<Choices>("/contract-warnings/options");
}
export async function warningMenu() {
  return request<{ id: string; title: string }[]>("/contract-warnings/menu");
}
export async function warningResults() {
  return request<WarningResult[]>("/contract-warnings/results");
}
export async function saveWarning(id: string | null, dto: WarningInput) {
  const r = await request<{ id: string }>(
    "/contract-warnings" + (id ? "/" + encodeURIComponent(id) : ""),
    id ? "PUT" : "POST",
    dto
  );
  if (r.ok) revalidatePath(warningsPath);
  return r;
}
export async function removeWarning(id: string) {
  const r = await request<{ id: string }>("/contract-warnings/" + encodeURIComponent(id), "DELETE");
  if (r.ok) revalidatePath(warningsPath);
  return r;
}
