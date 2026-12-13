"use server";
import { getApiBaseUrl } from "./api-base";
import { getSessionAccessToken } from "./auth-session";
import { getAttendanceTemplateExport, getAttendanceTemplateReport } from "./attendance-template-actions";
import { projectSharedBoard, type SharedBoard } from "./shared-attendance";

export async function getSharedAttendance(month: string): Promise<{ items: SharedBoard[]; error?: string }> {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(month)) return { items: [], error: "Tháng không hợp lệ." };
  const token = await getSessionAccessToken();
  if (!token) return { items: [], error: "Phiên đăng nhập đã hết hạn." };
  try {
    const response = await fetch(getApiBaseUrl() + "/attendance-template-shares?month=" + month, {
      headers: { Authorization: "Bearer " + token }, cache: "no-store"
    });
    if (response.status === 403) return { items: [] };
    if (response.ok) return { items: (await response.json()).items };
  } catch {
    return { items: [], error: "Không kết nối được máy chủ." };
  }
  return { items: [], error: "Không tải được danh sách bảng chấm công." };
}

export async function readSharedBoard(id: string, month: string, page: number, exporting = false) {
  if (!Number.isSafeInteger(page) || page < 1 || typeof month !== "string" || typeof id !== "string") {
    return { ok: false as const, error: "Yêu cầu không hợp lệ." };
  }
  const shares = await getSharedAttendance(month);
  if (!shares.items.some(item => item.id === id)) {
    return { ok: false as const, error: shares.error ?? "Bạn không còn quyền xem bảng chấm công này trong tháng đã chọn." };
  }
  const response = exporting
    ? await getAttendanceTemplateExport(id, month, "", "", true)
    : await getAttendanceTemplateReport(id, month, page, "", "", true);
  if (!response.ok) return response;
  return { ok: true as const, data: projectSharedBoard(response.data, exporting) };
}
