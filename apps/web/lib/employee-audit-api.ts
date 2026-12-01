import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

export type EmployeeAuditEntry = {
  id: string;
  label: string;
  createdAt: string;
  actorName: string | null;
  changes: Array<{ label: string; before: string | null; after: string | null }>;
  updatedFields: string[];
};

type EmployeeAuditPage = {
  items: EmployeeAuditEntry[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
};

export type EmployeeAuditResult =
  | { ok: true; data: EmployeeAuditPage }
  | { ok: false; error: string };

export async function getEmployeeAudit(employeeId: string, page: number): Promise<EmployeeAuditResult> {
  try {
    const token = await getSessionAccessToken();
    const url = `${getApiBaseUrl()}/employees/${encodeURIComponent(employeeId)}/audit?page=${page}&limit=20`;
    const response = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, cache: "no-store" });
    if (response.status === 403 || response.status === 404) {
      return { ok: false, error: "Bạn không có quyền xem lịch sử của hồ sơ này." };
    }
    if (!response.ok) return { ok: false, error: "Không tải được lịch sử thay đổi. Vui lòng thử lại." };
    return { ok: true, data: await response.json() as EmployeeAuditPage };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ. Vui lòng thử lại." };
  }
}
