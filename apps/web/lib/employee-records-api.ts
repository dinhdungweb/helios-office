import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { EmployeeRecords } from "@/lib/employee-records";

// Server-side loading of an employee's personal records (Phase 4 task 3).
export async function getEmployeeRecords(employeeId: string): Promise<{ ok: true; data: EmployeeRecords } | { ok: false; error: string }> {
  const accessToken = await getSessionAccessToken();
  try {
    const response = await fetch(`${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/records`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      cache: "no-store"
    });
    if (!response.ok) return { ok: false, error: response.status === 404 ? "Không xem được hồ sơ này." : `Không tải được hồ sơ (${response.status}).` };
    return { ok: true, data: (await response.json()) as EmployeeRecords };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}
