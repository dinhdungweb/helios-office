"use server";

import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { CategoryHistoryQuery } from "./personnel-category-types";
import { filterSettingsHistory, type ContractGeneralSettings, type SettingsHistoryItem } from "./contract-general-settings";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

async function request<T>(path: string, body?: ContractGeneralSettings): Promise<Result<T>> {
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
  try {
    const response = await fetch(getApiBaseUrl() + path, {
      method: body ? "PUT" : "GET", cache: "no-store",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json().catch(() => null);
    if (response.ok && data) return { ok: true, data };
    const message = Array.isArray(data?.message) ? data.message.join(". ") : data?.message;
    return { ok: false, error: response.status < 500 && typeof message === "string" ? message : "Không thể xử lý cài đặt hợp đồng." };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}

export async function getContractGeneralSettings() {
  return request<ContractGeneralSettings>("/contract-settings");
}

export async function saveContractGeneralSettings(settings: ContractGeneralSettings) {
  const result = await request<ContractGeneralSettings>("/contract-settings", settings);
  if (result.ok) revalidatePath("/admin/settings/contract-general");
  return result;
}

export async function getContractSettingsHistory(query: CategoryHistoryQuery) {
  const result = await request<{ items: SettingsHistoryItem[] }>("/contract-settings/history");
  if (!result.ok) return result;
  return { ok: true, data: filterSettingsHistory(result.data.items, query) } as const;
}
