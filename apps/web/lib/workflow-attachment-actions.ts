"use server";

import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

// AP-26: a file attached to an email node, stored with purpose workflow_attachment and owned by the
// workflow (presign → PUT to object storage → complete). The API checks type, size and permission.
export async function uploadWorkflowAttachmentAction(formData: FormData): Promise<{ ok: true; data: { fileId: string; fileName: string } } | { ok: false; error: string }> {
  const workflowId = formData.get("workflowId");
  const file = formData.get("file");
  if (typeof workflowId !== "string" || !workflowId || !(file instanceof File) || file.size === 0) return { ok: false, error: "Chưa chọn file hoặc quy trình chưa được lưu." };

  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục." };
  const apiBase = getApiBaseUrl();
  const headers = { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" };

  try {
    const presign = await fetch(`${apiBase}/files/presign`, {
      method: "POST",
      headers,
      body: JSON.stringify({ fileName: file.name, mimeType: file.type || "application/octet-stream", size: file.size, purpose: "workflow_attachment", ownerId: workflowId }),
      cache: "no-store"
    });
    if (!presign.ok) {
      const body = (await presign.json().catch(() => null)) as { message?: string | string[] } | null;
      const message = Array.isArray(body?.message) ? body.message.join(". ") : body?.message;
      return { ok: false, error: presign.status === 403 ? "Không có quyền đính kèm file cho quy trình này." : message || `Không tải lên được ${file.name}.` };
    }
    const upload = (await presign.json()) as { file: { id: string; fileName?: string }; uploadUrl: string; headers: Record<string, string> };
    const stored = await fetch(upload.uploadUrl, { method: "PUT", headers: upload.headers, body: Buffer.from(await file.arrayBuffer()) });
    if (!stored.ok) return { ok: false, error: `Không lưu được ${file.name} vào kho file.` };
    const completed = await fetch(`${apiBase}/files/${upload.file.id}/complete`, { method: "POST", headers: { Authorization: headers.Authorization }, cache: "no-store" });
    if (!completed.ok) return { ok: false, error: `Không hoàn tất được ${file.name}.` };
    return { ok: true, data: { fileId: upload.file.id, fileName: upload.file.fileName ?? file.name } };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Vui lòng thử lại sau." };
  }
}
