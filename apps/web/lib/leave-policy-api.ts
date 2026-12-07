import { getApiBaseUrl } from "./api-base";
import { getSessionAccessToken } from "./auth-session";
import type { Loaded } from "./request-api";
export async function leavePolicyRequest<T>(
  path = "",
  method = "GET",
  body?: unknown,
): Promise<Loaded<T>> {
  const token = await getSessionAccessToken();
  try {
    const r = await fetch(`${getApiBaseUrl()}/leave-policy${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    if (!r.ok) {
      const error = await r.json().catch(() => null);
      return {
        ok: false,
        status: r.status,
        error:
          r.status >= 500
            ? "Không tải được cài đặt phép. Thử lại sau."
            : Array.isArray(error?.message)
              ? error.message.join(". ")
              : (error?.message ?? "Không thực hiện được thao tác."),
      };
    }
    return { ok: true, data: (await r.json()) as T };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}
