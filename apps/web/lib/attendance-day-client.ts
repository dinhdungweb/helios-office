import type { AttendanceActionResult, AttendanceDayDetail } from "./attendance-actions";

const unavailable = "Không tải được chi tiết ngày công. Vui lòng mở lại ô công.";

export async function readAttendanceDay(
  id: string,
  signal: AbortSignal,
): Promise<AttendanceActionResult<AttendanceDayDetail>> {
  try {
    const response = await fetch(`/api/attendance/day?${new URLSearchParams({ id })}`, {
      cache: "no-store",
      credentials: "same-origin",
      redirect: "error",
      signal,
    });
    if (response.status === 401) return { ok: false, error: "Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục." };
    if (response.status === 403) return { ok: false, error: "Bạn không có quyền xem ngày công này." };
    if (response.status === 404) return { ok: false, error: "Không tìm thấy ngày công. Vui lòng kiểm tra lại bảng công." };
    if (!response.ok) return { ok: false, error: unavailable };
    const day = await response.json();
    if (day?.id !== id || !day.employee?.id || !day.workDate ||
        !Array.isArray(day.flags) || !Array.isArray(day.punches) || !Array.isArray(day.adjustments)) {
      return { ok: false, error: unavailable };
    }
    return { ok: true, data: day };
  } catch {
    return { ok: false, error: unavailable };
  }
}
