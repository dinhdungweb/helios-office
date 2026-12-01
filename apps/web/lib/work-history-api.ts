import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { WorkHistory } from "@/lib/work-history";

export async function getWorkHistory(employeeId: string): Promise<{ ok: true; data: WorkHistory } | { ok: false; error: string }> {
  try {
    const accessToken = await getSessionAccessToken();
    const response = await fetch(`${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/work-history`, { headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {}, cache: "no-store" });
    if (!response.ok) return { ok: false, error: `Không tải được quá trình công tác (${response.status}).` };
    return { ok: true, data: (await response.json()) as WorkHistory };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}
