import "server-only";
import { getApiBaseUrl } from "./api-base";
import { getSessionAccessToken } from "./auth-session";

type Channel = "requests" | "contracts" | "contract-appendices" | "posts";
type Reply = { ok: true; data: { id: string } } | { ok: false; error: string };

// The channel is selected by the module's server action, never a client-supplied URL.
export async function sendDiscussion(
  channel: Channel, id: string, body: string, bodyHtml?: string, uploads?: FormData
): Promise<Reply> {
  if (typeof id !== "string" || !/^[\w-]+$/.test(id) || typeof body !== "string" ||
      (bodyHtml !== undefined && typeof bodyHtml !== "string") || (uploads && !(uploads instanceof FormData))) {
    return { ok: false, error: "Dữ liệu thảo luận không hợp lệ." };
  }
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
  const files = uploads?.getAll("files") ?? [];
  if (!body.trim() && !bodyHtml && !files.length) return { ok: false, error: "Nhập nội dung hoặc đính kèm tệp." };
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  let payload: string | FormData;
  if (files.length) {
    payload = new FormData();
    let total = 0;
    for (const file of files) {
      if (!(file instanceof File) || !file.size || files.length > 5 || (total += file.size) > 10 * 1024 * 1024) {
        return { ok: false, error: "Chọn tối đa 5 tệp có nội dung, tổng dung lượng không quá 10 MB." };
      }
      payload.append("files", file);
    }
    if (body) payload.set("body", body);
    if (bodyHtml) payload.set("bodyHtml", bodyHtml);
  } else {
    headers.set("Content-Type", "application/json");
    payload = JSON.stringify({ body: body || undefined, bodyHtml });
  }
  try {
    const response = await fetch(`${getApiBaseUrl()}/${channel}/${encodeURIComponent(id)}/comments`, {
      method: "POST", headers, body: payload, cache: "no-store"
    });
    const result = await response.json().catch(() => null);
    if (response.ok && typeof result?.id === "string") return { ok: true, data: { id: result.id } };
    const message = Array.isArray(result?.message) ? result.message.join(". ") : result?.message;
    if (response.status >= 400 && response.status < 500 && typeof message === "string" && message) {
      return { ok: false, error: message };
    }
  } catch {
    // A timeout can also happen after commit. Do not retry or clear the user's draft.
  }
  return { ok: false, error: "Chưa xác nhận được kết quả gửi. Hãy kiểm tra thảo luận trước khi thử lại." };
}
