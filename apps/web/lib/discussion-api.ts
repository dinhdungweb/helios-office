import "server-only";
import { getApiBaseUrl } from "./api-base";
import { getSessionAccessToken } from "./auth-session";
import type { SavedPostEdit } from "./discussion";

type Channel = "requests" | "contracts" | "contract-appendices" | "posts";
type Reply = { ok: true; data: { id: string }; edit?: SavedPostEdit } | { ok: false; error: string };
type PostChange =
  | { type: "reply"; parentId: string }
  | { type: "edit"; updatedAt: string; removeFileIds: string[] }
  | { type: "delete"; updatedAt: string };

// The channel is selected by the module's server action, never a client-supplied URL.
export async function sendDiscussion(
  channel: Channel, id: string, body: string, bodyHtml?: string, uploads?: FormData, change?: PostChange
): Promise<Reply> {
  if (typeof id !== "string" || !/^[\w-]+$/.test(id) || typeof body !== "string" ||
      (change && channel !== "posts") ||
      (change?.type === "reply" && (typeof change.parentId !== "string" || !/^[\w-]+$/.test(change.parentId))) ||
      (change && change.type !== "reply" && (typeof change.updatedAt !== "string" || !Number.isFinite(Date.parse(change.updatedAt)))) ||
      (change?.type === "edit" && (!Array.isArray(change.removeFileIds) || change.removeFileIds.length > 5 ||
        change.removeFileIds.some(value => typeof value !== "string" || !/^[\w-]+$/.test(value)))) ||
      (bodyHtml !== undefined && typeof bodyHtml !== "string") || (uploads && !(uploads instanceof FormData))) {
    return { ok: false, error: "Dữ liệu thảo luận không hợp lệ." };
  }
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
  const files = uploads?.getAll("files") ?? [];
  const existing = change?.type === "edit" || change?.type === "delete";
  if (!existing && !body.trim() && !bodyHtml && !files.length) return { ok: false, error: "Nhập nội dung hoặc đính kèm tệp." };
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  const path = existing ? `/comments/${encodeURIComponent(id)}` : `/${channel}/${encodeURIComponent(id)}/comments`;
  const method = change?.type === "delete" ? "DELETE" : change?.type === "edit" ? "PATCH" : "POST";
  const fields = {
    body: body || undefined, bodyHtml,
    parentId: change?.type === "reply" ? change.parentId : undefined,
    updatedAt: change?.type === "edit" ? change.updatedAt : undefined,
    removeFileIds: change?.type === "edit" ? change.removeFileIds : undefined
  };
  let payload: string | FormData | undefined;
  let query = "";
  if (change?.type === "delete") {
    query = "?updatedAt=" + encodeURIComponent(change.updatedAt);
  } else if (files.length) {
    payload = new FormData();
    let total = 0;
    for (const file of files) {
      if (!(file instanceof File) || !file.size || files.length > 5 || (total += file.size) > 10 * 1024 * 1024) {
        return { ok: false, error: "Chọn tối đa 5 tệp có nội dung, tổng dung lượng không quá 10 MB." };
      }
      payload.append("files", file);
    }
    for (const [key, value] of Object.entries(fields)) {
      if (Array.isArray(value)) for (const item of value) payload.append(key, item);
      else if (value) payload.set(key, value);
    }
  } else {
    headers.set("Content-Type", "application/json");
    payload = JSON.stringify(fields);
  }
  try {
    const response = await fetch(getApiBaseUrl() + path + query, {
      method, headers, body: payload, cache: "no-store"
    });
    const result = await response.json().catch(() => null);
    if (response.ok && typeof result?.id === "string") {
      const data = { id: result.id };
      if (change?.type === "edit" && result.id === id) {
        const { postId, body, bodyHtml, editedAt, updatedAt, attachments } = result;
        if (typeof postId === "string" && typeof body === "string" && (bodyHtml === null || typeof bodyHtml === "string")
          && typeof editedAt === "string" && Number.isFinite(Date.parse(editedAt))
          && typeof updatedAt === "string" && Number.isFinite(Date.parse(updatedAt)) && Array.isArray(attachments)) {
          return { ok: true, data, edit: { id, postId, body, bodyHtml, editedAt, updatedAt, attachments } };
        }
      }
      return { ok: true, data };
    }
    const message = Array.isArray(result?.message) ? result.message.join(". ") : result?.message;
    if (response.status >= 400 && response.status < 500 && typeof message === "string" && message) {
      return { ok: false, error: message };
    }
  } catch {
    // A timeout can also happen after commit. Do not retry or clear the user's draft.
  }
  return { ok: false, error: "Chưa xác nhận được kết quả. Hãy kiểm tra thảo luận trước khi thử lại." };
}
