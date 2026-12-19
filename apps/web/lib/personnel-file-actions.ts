"use server";

import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

const purposes = ["employee_avatar", "employee_record_image", "employee_certificate"] as const;

// The file stays private until the corresponding record mutation links its id.
// Never reuse the generic employee_document purpose for a sensitive image.
export async function uploadPersonnelFile(employeeId: string, purpose: typeof purposes[number], file: File) {
  if (!/^[\w-]{1,128}$/.test(employeeId) || !purposes.includes(purpose) ||
      !(file instanceof File) || !file.size || file.size > 5 * 1024 * 1024) {
    return { ok: false, error: "Chọn tệp có dữ liệu, tối đa 5 MB." } as const;
  }
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." } as const;
  const form = new FormData();
  form.set("file", file);
  form.set("purpose", purpose);
  form.set("ownerId", employeeId);
  const res = await fetch(getApiBaseUrl() + "/files", {
    method: "POST", headers: { Authorization: "Bearer " + token }, body: form, cache: "no-store"
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || typeof body?.id !== "string" || !/^[\w-]+$/.test(body.id)) {
    const reason = res.status === 403 ? "Bạn không có quyền tải tệp này." :
      res.status === 400 && typeof body?.message === "string" ? body.message : "Không tải được tệp. Hãy kiểm tra định dạng và dung lượng.";
    return { ok: false, error: file.name + " — " + reason } as const;
  }
  return { ok: true, id: body.id as string } as const;
}
