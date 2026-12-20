"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { ContractCatalogKind } from "./contract-catalogs";
import { catalogBase, catalogMapping, type CatalogHistoryDetail, type CatalogHistoryEntry, type CatalogImportSummary } from "./contract-catalog-import";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const invalid = { ok: false, error: "Danh mục hoặc mã lần import không hợp lệ." } as const;

async function request<T>(
  kind: ContractCatalogKind, suffix: string, parse: (response: Response) => Promise<T>, body?: FormData | string
): Promise<Result<T>> {
  if (kind !== "salary" && kind !== "allowance") return invalid;
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
  try {
    const response = await fetch(getApiBaseUrl() + "/contract-catalogs/" + kind + "/" + suffix, {
      method: body ? "POST" : "GET", cache: "no-store", body,
      headers: { Authorization: "Bearer " + token, ...(typeof body === "string" && { "Content-Type": "application/json" }) }
    });
    if (response.ok) return { ok: true, data: await parse(response) };
    const result = await response.json().catch(() => null);
    const message = Array.isArray(result?.message) ? result.message.join(". ") : result?.message;
    return { ok: false, error: response.status < 500 && typeof message === "string"
      ? message : "Không thể xử lý tệp Excel của danh mục hợp đồng." };
  } catch {
    return { ok: false, error: suffix === "import" ? "Chưa xác nhận được kết quả. Vui lòng kiểm tra lịch sử import."
      : "Không kết nối được máy chủ." };
  }
}

export async function exportCatalog(kind: ContractCatalogKind) {
  return request(kind, "export", async response => {
    const disposition = response.headers.get("content-disposition");
    const filename = disposition?.match(/filename="?([\w-]+\.xlsx)"?/i)?.[1] ??
      (kind === "salary" ? "hinh_thuc_luong.xlsx" : "loai_phu_cap.xlsx");
    return { filename, content: Buffer.from(await response.arrayBuffer()).toString("base64") };
  }, "{}");
}

async function mappingPreference(kind: ContractCatalogKind, raw?: FormDataEntryValue | null) {
  if (kind !== "salary" && kind !== "allowance") return [];
  try {
    const token = await getSessionAccessToken();
    if (!token) return [];
    const url = getApiBaseUrl() + "/user-preferences/contracts.import." + kind;
    const headers = { Authorization: "Bearer " + token };
    if (raw === undefined) {
      const response = await fetch(url, { headers, cache: "no-store" });
      return response.ok ? catalogMapping(kind, (await response.json()).value) : [];
    }
    if (typeof raw !== "string") return [];
    const entries = Object.entries(JSON.parse(raw)).map(([field, column]) => ({ field, column }));
    const value = catalogMapping(kind, entries).map(({ field, column }) => ({ field, column }));
    if (value.length) await fetch(url, {
      method: "PATCH", headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ value }), signal: AbortSignal.timeout(3000)
    });
  } catch {
    // Preference failures must not turn a committed import into a retry.
  }
  return [];
}

export async function previousCatalogMapping(kind: ContractCatalogKind) {
  return mappingPreference(kind);
}

export async function importCatalog(kind: ContractCatalogKind, body: FormData): Promise<Result<CatalogImportSummary>> {
  if (!(body instanceof FormData)) return invalid;
  const result = await request(kind, "import", async response => {
    const { id, imported, failed, skipped } = await response.json();
    if (typeof id !== "string" || !/^[\w-]{1,128}$/.test(id)) throw new Error("Invalid import ID");
    if (![imported, failed, skipped].every(n => Number.isSafeInteger(n) && n >= 0)) throw new Error("Invalid import counts");
    return { id, imported, failed, skipped };
  }, body);
  if (result.ok) {
    if (result.data.imported > 0) await mappingPreference(kind, body.get("mapping"));
    revalidatePath(catalogBase(kind));
    revalidatePath(catalogBase(kind) + "/import");
    revalidatePath(catalogBase(kind) + "/importhistories");
  }
  return result;
}

export async function catalogImportHistory(kind: ContractCatalogKind) {
  return request<{ items: CatalogHistoryEntry[] }>(kind, "import-history", response => response.json());
}

export async function catalogImportDetail(kind: ContractCatalogKind, id: string) {
  if (typeof id !== "string" || !/^[\w-]{1,128}$/.test(id)) return invalid;
  return request<CatalogHistoryDetail>(kind, "import-history/" + id, response => response.json());
}
