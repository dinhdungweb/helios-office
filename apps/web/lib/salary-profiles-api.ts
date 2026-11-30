import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { SalaryComponent, SalaryHistory } from "@/lib/salary-profiles";

// Server-side loading of salary data (Phase 4 task 4).

async function authHeaders() {
  const accessToken = await getSessionAccessToken();
  return accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
}

// 403 means the viewer may not see this person's salary: the panel is then left out, not shown as an error.
export async function getSalaryHistory(employeeId: string): Promise<{ ok: true; data: SalaryHistory } | { ok: false; hidden: boolean; error: string }> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/salary-profiles`, { headers: await authHeaders(), cache: "no-store" });
    if (response.status === 403 || response.status === 401) return { ok: false, hidden: true, error: "Không có quyền xem lương." };
    if (!response.ok) return { ok: false, hidden: false, error: `Không tải được lịch sử lương (${response.status}).` };
    return { ok: true, data: (await response.json()) as SalaryHistory };
  } catch {
    return { ok: false, hidden: false, error: "Không kết nối được máy chủ." };
  }
}

export async function getSalaryComponents(includeArchived = false): Promise<{ ok: true; data: SalaryComponent[] } | { ok: false; error: string }> {
  try {
    const response = await fetch(`${getApiBaseUrl()}/salary-components${includeArchived ? "?includeArchived=true" : ""}`, { headers: await authHeaders(), cache: "no-store" });
    if (!response.ok) return { ok: false, error: `/salary-components returned ${response.status}` };
    return { ok: true, data: (await response.json()) as SalaryComponent[] };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Cannot reach salary component API" };
  }
}
