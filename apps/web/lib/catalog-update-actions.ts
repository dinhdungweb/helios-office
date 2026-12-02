"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

// HR-12 → HR-16: PATCH one item of a personnel catalog. Only these resources are accepted, so the
// action cannot be pointed at another route.
const CATALOGS = {
  "job-levels": "/admin/settings/job-levels",
  workplaces: "/admin/settings/workplaces",
  "internal-penalties": "/admin/settings/internal-penalties",
  "welfare-benefits": "/admin/settings/welfare-benefits",
  "welfare-packages": "/admin/settings/welfare-packages",
  "salary-components": "/admin/settings/salary-components",
  "contract-types": "/admin/settings/contract-types"
} as const;

export type CatalogResource = keyof typeof CATALOGS;

export async function updateCatalogItemAction(resource: CatalogResource, id: string, payload: Record<string, unknown>): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!(resource in CATALOGS)) return { ok: false, error: "Danh mục không hợp lệ." };
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục." };
  try {
    const response = await fetch(`${getApiBaseUrl()}/${resource}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store"
    });
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
      const message = Array.isArray(body?.message) ? body.message.join(". ") : body?.message;
      if (response.status === 403) return { ok: false, error: "Tài khoản hiện tại không có quyền sửa danh mục này." };
      if (response.status === 409) return { ok: false, error: "Tên đã tồn tại, hãy chọn tên khác." };
      return { ok: false, error: response.status >= 500 || !message ? "Không lưu được. Vui lòng thử lại sau." : message };
    }
    revalidatePath(CATALOGS[resource]);
    return { ok: true };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Vui lòng thử lại sau." };
  }
}
