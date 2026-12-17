import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type { AttendanceDayStatus } from "@/lib/attendance-api";

// Monthly timesheet (AT-16) as GET /attendance/timesheets returns it.

export type TimesheetCell = {
  date: string;
  employed?: boolean;
  id: string | null;
  status: AttendanceDayStatus | null;
  shiftCode: string | null;
  shiftColor: string | null;
  checkIn: string | null;
  checkOut: string | null;
  workedMinutes: number;
  workUnits: number;
  paidLeaveUnits: number;
  holidayUnits?: number;
  leavePaidUnits?: number;
  leaveUnpaidUnits?: number;
  leave?: Array<{ code: string; name: string; paid: boolean; symbol?: string; units: number }>;
  lateMinutes: number;
  earlyMinutes: number;
  outsideShiftMinutes: number;
  // AT-41: for "Tổng … (bao gồm làm thêm)" on the board.
  overtimeMinutes?: number;
  overtimeUnits?: number;
  adjusted: boolean;
  needsExplanation: boolean;
};

export type TimesheetTotals = {
  lateCount: number;
  lateMinutes: number;
  earlyCount: number;
  earlyMinutes: number;
  missingPunchCount: number;
  absentDays: number;
  shiftUnits: number;
  holidayUnits: number;
  paidLeaveUnits?: number;
  unpaidLeaveUnits?: number;
  nightHours: number;
  outsideHours: number;
  overtimeHours?: number;
  // AT-59: those hours by day type and day / night, as 1Office's "Làm thêm" group shows them.
  overtimeByKind?: { normalDay: number; normalNight: number; restDay: number; restNight: number; holidayDay: number; holidayNight: number };
  standardUnits: number;
  standardMode: "schedule" | "auto" | "fixed";
  standardRule: string | null;
  standardHours: number;
  workedHours: number;
  totalUnits: number;
  workingDays: number;
};

export type TimesheetConfirmation = {
  status: "confirmed" | "feedback";
  feedback: string | null;
  respondedAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolution: string | null;
};

export type TimesheetRow = {
  employee: { id: string; code: string; fullName: string; position?: { id: string; name: string } | null; department: { id: string; name: string }; level?: { id: string; name: string } | null };
  confirmation: TimesheetConfirmation | null;
  leavePeriod?: { opening: number; granted: number; used: number; expired: number; closing: number };
  leaveTotals?: Record<string, number>;
  // AT-41 Tách dòng: the days this row covers; null = the whole month.
  segment?: { from: string; to: string } | null;
  cells: TimesheetCell[];
  totals: TimesheetTotals;
};

export type AttendancePeriod = {
  month: string;
  status: "open" | "locked";
  lockedAt: string | null;
  lockedBy: string | null;
  note: string | null;
  unlockedAt: string | null;
  unlockedBy: string | null;
  unlockReason: string | null;
  confirmationOpen: boolean;
  // AT-40 "Chốt đơn": set while new requests for the month are refused.
  requestsLockedAt?: string | null;
  requestsLockedBy?: string | null;
};

export type TimesheetDisplaySetting = "total_units" | "total_hours" | "total_minutes" | "shift_units" | "shift_hours" | "shift_minutes";

export type Timesheet = {
  month: string;
  from: string;
  to: string;
  today: string;
  // AT-41 "Hiển thị trên bảng chấm công" from the attendance policy.
  display?: TimesheetDisplaySetting;
  // AT-50 Định dạng thời gian.
  timeFormat?: "24h" | "12h";
  // AT-41: whether this viewer may edit days (permission, or an allowed department head).
  access?: { edit: boolean };
  split?: import("./shift-format").AttendancePolicy["timesheetSplit"];
  // AT-57: "Tiến trình tính công: x%".
  progress?: number | null;
  period: AttendancePeriod;
  confirmations: { people: number; confirmed: number; feedback: number; pending: number };
  departments?: Array<{ id: string; name: string }>;
  dates: Array<{ date: string; weekday: number; holiday: { name: string; type: string } | null }>;
  leaveReasons?: Array<{ code: string; name: string; paid: boolean; symbol?: string }>;
  items: TimesheetRow[];
  total: number;
  page: number;
  limit: number;
  pageCount: number;
};

export type TimesheetData =
  | { source: "api"; sheet: Timesheet; departments: Array<{ id: string; name: string }> }
  | { source: "unavailable"; error: string };

async function requestJson<T>(path: string) {
  const accessToken = await getSessionAccessToken();
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    cache: "no-store"
  });
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response.json() as Promise<T>;
}

export async function getTimesheetData(input: { month: string; departmentId?: string; mealDepartmentId?: string; positionId?: string; q?: string; page?: number; filter?: string; sort?: string; order?: "asc" | "desc"; limit?: 100 }): Promise<TimesheetData> {
  const params = new URLSearchParams({ month: input.month, limit: input.limit === 100 ? "100" : "30", page: String(input.page ?? 1) });
  if (input.sort) {
    params.set("sort", input.sort);
    params.set("order", input.order ?? "asc");
  }
  if (input.mealDepartmentId) params.set("mealDepartmentId", input.mealDepartmentId);
  if (input.positionId) params.set("positionId", input.positionId);
  if (input.departmentId) params.set("departmentId", input.departmentId);
  if (input.filter) params.set("filter", input.filter);
  if (input.q) params.set("q", input.q);
  try {
    const [sheet, departments] = await Promise.all([
      requestJson<Timesheet>(`/attendance/timesheets?${params.toString()}`),
      requestJson<Array<{ id: string; name: string }>>("/departments").catch(() => [])
    ]);
    return {
      source: "api",
      sheet,
      departments: (sheet.departments ?? departments).map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "vi"))
    };
  } catch (error) {
    const forbidden = error instanceof Error && error.message.endsWith("returned 403");
    return { source: "unavailable", error: forbidden ? "Tài khoản của bạn không có quyền xem bảng chấm công." : "Không tải được bảng chấm công. Thử tải lại trang." };
  }
}
