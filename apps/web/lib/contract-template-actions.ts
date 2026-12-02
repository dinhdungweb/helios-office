"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

const ID = /^[\w-]+$/;

async function change(path: string, method: "POST" | "PATCH" | "DELETE", data?: FormData | Record<string, string>) {
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập hết hạn." } as const;
  try {
    const multipart = data instanceof FormData;
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      method, cache: "no-store",
      headers: { Authorization: `Bearer ${token}`, ...(data && !multipart ? { "Content-Type": "application/json" } : {}) },
      body: !data || multipart ? data : JSON.stringify(data)
    });
    const body = await response.json().catch(() => null) as { id?: string; message?: string | string[] } | null;
    if (response.ok && body?.id) return { ok: true, id: body.id } as const;
    const message = Array.isArray(body?.message) ? body.message.join(". ") : body?.message;
    return { ok: false, error: response.status === 413 ? "Tệp mẫu lớn hơn 5 MB." : response.status < 500 && message ? message : "Không thực hiện được thao tác." } as const;
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." } as const;
  }
}

export async function saveContractTemplate(id: string | null, data: FormData) {
  if (id && !ID.test(id)) return { ok: false, error: "Mẫu không hợp lệ." } as const;
  const file = data.get("file");
  if (file instanceof File && file.size === 0) data.delete("file");
  const result = await change(id ? `/contract-templates/${id}` : "/contract-templates", id ? "PATCH" : "POST", data);
  if (result.ok) revalidatePath("/apps/personnel-contract-contract/templates");
  return result;
}

export async function deleteContractTemplate(id: string) {
  if (!ID.test(id)) return { ok: false, error: "Mẫu không hợp lệ." } as const;
  const result = await change(`/contract-templates/${id}`, "DELETE");
  if (result.ok) revalidatePath("/apps/personnel-contract-contract/templates");
  return result;
}

export async function renderContractTemplate(contractId: string, templateId: string) {
  if (!ID.test(contractId) || !ID.test(templateId)) return { ok: false, error: "Hợp đồng hoặc mẫu không hợp lệ." } as const;
  const result = await change(`/contracts/${contractId}/render`, "POST", { templateId });
  if (result.ok) revalidatePath("/apps/personnel-contract-contract/view");
  return result;
}
