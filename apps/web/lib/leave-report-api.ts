import { getApiBaseUrl } from "./api-base";
import { getSessionAccessToken } from "./auth-session";
import type { Loaded } from "./request-api";
import type {
  LeaveReport,
  LeaveReportOptions,
  LeaveImportHistory,
} from "./leave-report-format";
export async function leaveReportRequest<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<Loaded<T>> {
  const token = await getSessionAccessToken();
  if (!token) return { ok: false, error: "Phiên đăng nhập đã hết hạn." };
  try {
    const r = await fetch(`${getApiBaseUrl()}/leave-reports${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    if (!r.ok) {
      const data = await r.json().catch(() => null);
      return {
        ok: false,
        error:
          r.status >= 500
            ? "Không tải được dữ liệu phép. Thử lại sau."
            : Array.isArray(data?.message)
              ? data.message.join(". ")
              : (data?.message ?? "Không thực hiện được thao tác."),
        status: r.status,
      };
    }
    return { ok: true, data: (await r.json()) as T };
  } catch {
    return { ok: false, error: "Không kết nối được máy chủ." };
  }
}
export const getLeaveReport = (params: URLSearchParams) =>
  leaveReportRequest<LeaveReport>(`?${params}`);
export const getLeaveReportOptions = () =>
  leaveReportRequest<LeaveReportOptions>("/options");
export const getLeaveImportHistories = () =>
  leaveReportRequest<LeaveImportHistory[]>("/import-histories");
