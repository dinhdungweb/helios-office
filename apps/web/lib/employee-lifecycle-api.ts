import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export type EmployeeTerminationView = {
  id: string;
  requestId: string | null;
  lastWorkingDate: string;
  reason: string;
  handover: string | null;
  completedAt: string | null;
  accountLockedAt: string | null;
  canCancel: boolean;
  canLockNow: boolean;
};

export async function getEmployeeTermination(employeeId: string): Promise<{ ok: true; termination: EmployeeTerminationView | null } | { ok: false; error: string }> {
  const token = await getSessionAccessToken();
  try {
    const response = await fetch(`${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/termination`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      cache: "no-store"
    });
    if (!response.ok) return { ok: false, error: "Không tải được lịch nghỉ việc." };
    const { termination } = (await response.json()) as { termination: EmployeeTerminationView | null };
    return { ok: true, termination };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}
