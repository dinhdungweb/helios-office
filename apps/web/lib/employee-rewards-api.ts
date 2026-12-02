import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { EmployeeRewards, EmployeeRewardsResult } from "@/lib/employee-rewards";

export async function getEmployeeRewards(employeeId: string): Promise<EmployeeRewardsResult> {
  try {
    const token = await getSessionAccessToken();
    const response = await fetch(`${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/rewards`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store"
    });
    if (!response.ok) return { ok: false, error: "Không tải được khen thưởng của hồ sơ." };
    return { ok: true, data: await response.json() as EmployeeRewards };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}
