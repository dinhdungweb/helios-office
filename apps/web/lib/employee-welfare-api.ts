import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { EmployeeWelfare, EmployeeWelfareResult } from "@/lib/employee-welfare";

export async function getEmployeeWelfare(employeeId: string): Promise<EmployeeWelfareResult | undefined> {
  try {
    const token = await getSessionAccessToken();
    const response = await fetch(`${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/welfare`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store"
    });
    if (response.status === 403 || response.status === 404) return undefined;
    if (!response.ok) return { ok: false, error: "Không tải được chế độ phúc lợi." };
    return { ok: true, data: await response.json() as EmployeeWelfare };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}
