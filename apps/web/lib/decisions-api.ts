import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { DecisionDetail, DecisionSummary } from "@/lib/decisions";

async function load<T>(path: string) {
  const accessToken = await getSessionAccessToken();
  const response = await fetch(`${getApiBaseUrl()}${path}`, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, cache: "no-store" });
  if (!response.ok) throw Object.assign(new Error(`${path} returned ${response.status}`), { status: response.status });
  return (await response.json()) as T;
}

export async function getDecisions(): Promise<{ ok: true; data: DecisionSummary[] } | { ok: false; error: string }> {
  try {
    return { ok: true, data: await load<DecisionSummary[]>("/personnel-decisions?status=all") };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Cannot reach decision API" };
  }
}

export async function getDecision(id: string | undefined): Promise<{ ok: true; data: DecisionDetail } | { ok: false; notFound: boolean; error: string }> {
  if (!id || !/^[\w-]+$/.test(id)) return { ok: false, notFound: true, error: "Không tìm thấy quyết định." };
  try {
    return { ok: true, data: await load<DecisionDetail>(`/personnel-decisions/${id}`) };
  } catch (error) {
    const status = (error as { status?: number }).status;
    return { ok: false, notFound: status === 404, error: status === 404 ? "Không tìm thấy quyết định, hoặc tài khoản hiện tại không có quyền xem." : error instanceof Error ? error.message : "Cannot reach decision API" };
  }
}
