"use server";
import { revalidatePath } from "next/cache";
import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { AttendanceReportCatalog, AttendanceReportData, AttendanceReportFilters, AttendanceReportPerson } from "./attendance-report-types";

type Result<T> = { ok: true; data: T } | { ok: false; error: string; status?: number };

async function request<T>(path: string, method = "GET", body?: unknown): Promise<Result<T>> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { ok: false, error: "Phiên đăng nhập đã hết hạn.", status: 401 };
  try {
    const response = await fetch(`${getApiBaseUrl()}/attendance-reports${path}`, {
      method, cache: "no-store",
      headers: { Authorization: `Bearer ${accessToken}`, ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      const message = Array.isArray(error?.message) ? error.message.join(", ") : typeof error?.message === "string" ? error.message : null;
      return { ok: false, status: response.status, error: response.status >= 500 ? "Không tải được báo cáo. Vui lòng thử lại." : message ?? (response.status === 403 ? "Bạn không có quyền xem báo cáo này." : "Yêu cầu không hợp lệ.") };
    }
    return { ok: true, data: await response.json() as T };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}

// AT-39: list of attendance reports the user may open.
export async function getAttendanceReportCatalog() {
  return request<AttendanceReportCatalog>("");
}

export async function getAttendanceReport(key: string, filters: AttendanceReportFilters) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(filters)) if (value) params.set(name, String(value));
  return request<AttendanceReportData>(`/${encodeURIComponent(key)}${params.size ? `?${params}` : ""}`);
}

export async function saveAttendanceReportViewers(key: string, employeeIds: string[]) {
  const groupIds = employeeIds.filter(id => id.startsWith("@"));
  const result = await request<{ key: string; viewers: AttendanceReportPerson[] }>(`/${encodeURIComponent(key)}/viewers`, "PUT", { employeeIds: employeeIds.filter(id => !id.startsWith("@")), groupIds });
  if (result.ok) {
    revalidatePath("/user/attendance/reports");
    revalidatePath(`/user/attendance/reports/${key}`);
  }
  return result;
}
