import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { EmployeeDisciplines, EmployeeDisciplinesResult } from "@/lib/employee-disciplines";

export async function getEmployeeDisciplines(employeeId: string): Promise<EmployeeDisciplinesResult | undefined> {
  try {
    const token = await getSessionAccessToken();
    const response = await fetch(`${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/disciplines`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store"
    });
    if (response.status === 403 || response.status === 404) return undefined;
    if (!response.ok) return { ok: false, error: "Không tải được kỷ luật của hồ sơ." };
    return { ok: true, data: await response.json() as EmployeeDisciplines };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}
