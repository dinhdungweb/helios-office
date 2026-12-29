"use server";
import { getSessionAccessToken } from "@/lib/auth-session";
import { getApiBaseUrl } from "@/lib/api-base";
import type { Accounts, Template, History } from "./mail-types";

async function call<T>(path: string, method = "GET", body?: unknown) {
  const token = await getSessionAccessToken();
  if (!token) throw new Error("Bạn cần đăng nhập lại.");
  const response = await fetch(getApiBaseUrl() + path, {
    method,
    body: JSON.stringify(body),
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    cache: "no-store",
  });
  if (response.status === 403) throw new Error("Bạn không có quyền sử dụng chức năng này.");
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      response.status < 500 && typeof error.message === "string"
        ? error.message
        : "Không thể hoàn tất. Vui lòng kiểm tra lại thông tin.",
    );
  }
  return response.json() as Promise<T>;
}
export async function mailAccounts() {
  return call<Accounts>("/mail-accounts");
}
export async function mailTemplates() {
  return call<Template[]>("/message-templates");
}
export async function mailHistory(page: number, filter: string, view?: string) {
  return call<History>(
    "/mail-accounts/history?page=" +
      page +
      "&filter=" +
      encodeURIComponent(filter) +
      (view ? "&view=" + encodeURIComponent(view) : ""),
  );
}
export async function mailAction(
  action: "save" | "send" | "verify" | "remove" | "template" | "deleteTemplate" | "oauth" | "callback" | "retry",
  data: unknown,
  id?: string,
) {
  try {
    if (id && !/^[a-z0-9.-]{1,90}$/i.test(id)) throw new Error("Mã không hợp lệ.");
    const suffix = id ? "/" + id : "";
    const endpoints = {
      save: "/mail-accounts",
      retry: "/mail-accounts/history" + suffix + "/retry",
      send: "/mail-accounts/send",
      verify: "/mail-accounts/verify",
      remove: "/mail-accounts" + suffix,
      template: "/message-templates" + suffix,
      deleteTemplate: "/message-templates" + suffix,
      oauth: "/mail-accounts/oauth",
      callback: "/mail-accounts/callback",
    };
    if (!Object.hasOwn(endpoints, action)) throw new Error("Thao tác không hợp lệ.");
    const method =
      action === "remove" || action === "deleteTemplate" ? "DELETE" : action === "template" && id ? "PATCH" : "POST";
    return {
      ok: true as const,
      ...(await call<{ id?: string; url?: string; queued?: boolean; warning?: string }>(
        endpoints[action],
        method,
        data,
      )),
    };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Không thể hoàn tất." };
  }
}

export async function mailResendSettings(filters?: { from: string; to: string; action: string }) {
  const params = new URLSearchParams();
  if (filters?.from) params.set("from", filters.from);
  if (filters?.to) params.set("to", filters.to);
  if (filters?.action) params.set("action", filters.action);
  return call<import("./mail-types").MailResendSettings & { history: import("./mail-types").ResendHistory }>(
    "/mail-accounts/resend" + (params.size ? "?" + params.toString() : ""),
  );
}
export async function saveResendSettings(dto: import("./mail-types").MailResendSettings) {
  try {
    const { enabled, attempts, delay, hours, batch } = await call<import("./mail-types").MailResendSettings>(
      "/mail-accounts/resend",
      "PATCH",
      dto,
    );
    return { ok: true as const, saved: { enabled, attempts, delay, hours, batch }, message: "Cập nhật thành công" };
  } catch (e) {
    return { ok: false as const, message: e instanceof Error ? e.message : "Không thể lưu cấu hình." };
  }
}
export async function keywordFields() {
  return call<[string, string][]>("/mail-accounts/keywords");
}

// Name and code only. The existing active personnel directory enforces the caller's HR permissions and department scope.
export async function previewPersonnel() {
  try {
    const rows = await call<{ code: string; fullName: string }[]>("/employees?view=managers");
    return { ok: true as const, rows: rows.map(({ code, fullName }) => ({ code, name: fullName })) };
  } catch (error) {
    return { ok: false as const, message: error instanceof Error ? error.message : "Không thể đọc danh sách nhân sự." };
  }
}
