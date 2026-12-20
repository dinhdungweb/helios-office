"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { ContractCatalogInput, ContractCatalogKind } from "./contract-catalogs";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
const validId = /^[\w-]{1,128}$/;

async function request<T>(path: string, method = "GET", body?: unknown): Promise<Result<T>> {
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
  try {
    const result = await fetch(getApiBaseUrl() + path, {
      method, cache: "no-store",
      headers: { Authorization: "Bearer " + token, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await result.json().catch(() => null);
    if (result.ok && data) return { ok: true, data };
    const message = Array.isArray(data?.message) ? data.message.join(". ") : data?.message;
    return { ok: false, error: result.status < 500 && typeof message === "string" ? message : "Không thể xử lý danh mục hợp đồng." };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}

type Reference = { id: string; updatedAt: string };
type Change = Partial<ContractCatalogInput> & { updatedAt: string; append?: ContractCatalogInput[] };
const invalid = { ok: false, error: "Danh mục hoặc mã bản ghi không hợp lệ." } as const;

function validKind(kind: ContractCatalogKind) {
  return kind === "salary" || kind === "allowance";
}

export async function getContractCatalog(kind: ContractCatalogKind) {
  if (!validKind(kind)) return invalid;
  return request<{ items: import("./contract-catalogs").ContractCatalogItem[] }>("/contract-catalogs/" + kind);
}

async function change(kind: ContractCatalogKind, suffix: string, method: string, payload: unknown) {
  if (!validKind(kind)) return invalid;
  const result = await request("/contract-catalogs/" + kind + suffix, method, payload);
  if (!result.ok) return result;
  revalidatePath("/admin/settings/" + (kind === "salary" ? "salary-methods" : "allowance-types"));
  return { ok: true } as const;
}

export async function createCatalogItems(kind: ContractCatalogKind, items: ContractCatalogInput[]) {
  return change(kind, "", "POST", { items });
}

export async function updateCatalogItem(kind: ContractCatalogKind, id: string, patch: Change) {
  if (typeof id !== "string" || !validId.test(id)) return invalid;
  return change(kind, "/" + id, "PATCH", patch);
}

export async function deleteCatalogItems(kind: ContractCatalogKind, items: Reference[]) {
  return change(kind, "/delete", "POST", { items });
}
