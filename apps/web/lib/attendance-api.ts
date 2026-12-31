import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";

// AT-03: one calculated attendance day (engine result), as GET /attendance/me returns it.
export type AttendanceDayStatus =
  | "on_time"
  | "late"
  | "early_leave"
  | "late_and_early"
  | "missing_checkin"
  | "missing_checkout"
  | "pending"
  | "absent"
  | "holiday"
  | "day_off"
  // A full day of approved leave (AT-22).
  | "leave";

export type AttendanceDayResult = {
  id: string;
  workDate: string;
  shiftId: string | null;
  scheduledStart: string | null;
  scheduledEnd: string | null;
  checkIn: string | null;
  checkOut: string | null;
  workedMinutes: number;
  lateMinutes: number;
  earlyMinutes: number;
  outsideShiftMinutes: number;
  nightMinutes: number;
  overtimeMinutes?: number;
  otNormalDayMinutes?: number;
  otNormalNightMinutes?: number;
  otRestDayMinutes?: number;
  otRestNightMinutes?: number;
  otHolidayDayMinutes?: number;
  otHolidayNightMinutes?: number;
  workUnits: number;
  paidLeaveUnits: number;
  leave?: Array<{ code: string; name: string; paid: boolean; units: number; symbol: string }>;
  approvedRequestTypes?: string[];
  approvedRequestRange?: { from: string; to: string } | null;
  shift?: { requiredMinutes: number | null; workUnits: number } | null;
  status: AttendanceDayStatus;
  flags: string[];
  holidayType: "holiday" | "compensatory_workday" | "company_off" | null;
  punchCount: number;
  lastChangeSource: "punch_sync" | "recalculation" | "manual" | string;
  calculatedAt: string;
};

export type AttendanceData = {
  days: AttendanceDayResult[];
  source: "api" | "unavailable";
  error?: string;
  // AT-46: the company's view limit hides this month from the employee.
  blocked?: boolean;
};

function monthBounds(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, "0")}` };
}

// `month` is YYYY-MM.
export async function getMyAttendanceData(month: string): Promise<AttendanceData> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) {
    return { days: [], source: "unavailable", error: "Phiên đăng nhập không hợp lệ." };
  }

  const { from, to } = monthBounds(month);
  try {
    const response = await fetch(`${getApiBaseUrl()}/attendance/me?from=${from}&to=${to}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store"
    });

    // AT-46: the company limits which personal months may be viewed; show its reason.
    if (response.status === 403) {
      const body = (await response.json().catch(() => null)) as { message?: string } | null;
      return { days: [], source: "unavailable", blocked: true, error: body?.message ?? "Bạn không được xem bảng chấm công tháng này." };
    }
    if (!response.ok) {
      throw new Error(`Attendance API returned ${response.status}`);
    }

    return { days: (await response.json()) as AttendanceDayResult[], source: "api" };
  } catch {
    return { days: [], source: "unavailable", error: "Không tải được dữ liệu chấm công. Thử tải lại trang." };
  }
}

// AT-09: my shift for each date of a month, as GET /shift-assignments/me returns it.
export type MyScheduleShift = {
  id: string;
  code: string;
  name: string;
  type: "fixed" | "flexible";
  color: string | null;
  startMinute: number;
  endMinute: number;
  breakStartMinute: number | null;
  breakEndMinute: number | null;
  requiredMinutes: number;
  workUnits: number;
};

export type MyScheduleDay = {
  date: string;
  employed: boolean;
  source: "assignment" | "department" | "company" | "none";
  note: string | null;
  holiday: { name: string; type: "holiday" | "compensatory_workday" | "company_off"; paid: boolean } | null;
  shift: MyScheduleShift | null;
};

export type MyScheduleData =
  | { source: "api"; month: string; days: MyScheduleDay[] }
  | { source: "unavailable"; month: string; error: string };

// `month` is YYYY-MM.
export async function getMyShiftSchedule(month: string): Promise<MyScheduleData> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return { source: "unavailable", month, error: "Phiên đăng nhập không hợp lệ." };

  const { from, to } = monthBounds(month);
  try {
    const response = await fetch(`${getApiBaseUrl()}/shift-assignments/me?from=${from}&to=${to}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store"
    });
    if (response.status === 404) {
      return { source: "unavailable", month, error: "Tài khoản của bạn chưa gắn với hồ sơ nhân sự nên chưa có lịch ca." };
    }
    if (!response.ok) throw new Error(`Shift schedule API returned ${response.status}`);
    const body = (await response.json()) as { days: MyScheduleDay[] };
    return { source: "api", month, days: body.days };
  } catch {
    return { source: "unavailable", month, error: "Không tải được lịch ca. Thử tải lại trang." };
  }
}

// The requested month (YYYY-MM) or the current month in Vietnam.
export function resolveAttendanceMonth(requested: string | undefined) {
  if (requested && /^\d{4}-(0[1-9]|1[0-2])$/.test(requested)) return requested;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" }).format(new Date());
}

// AT-24: my answer on a month and whether HR has opened confirmation.
export type AttendanceConfirmation = {
  status: "confirmed" | "feedback";
  feedback: string | null;
  respondedAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  resolution: string | null;
};

export type MyMonthConfirmation = {
  month: string;
  locked: boolean;
  confirmationOpen: boolean;
  confirmation: AttendanceConfirmation | null;
  // AT-25: the group's standard; null when it follows the shift schedule.
  standard?: MonthStandard | null;
  // AT-47: show provisional units through month end.
  advanceWorkdays?: boolean;
  // AT-50 Định dạng thời gian.
  timeFormat?: "24h" | "12h";
};

export type MonthStandard = { units: number; hours: number; rule: string | null };

export async function getMyMonthConfirmation(month: string): Promise<MyMonthConfirmation | null> {
  const accessToken = await getSessionAccessToken();
  if (!accessToken) return null;
  try {
    const response = await fetch(`${getApiBaseUrl()}/attendance/me/timesheet?month=${month}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store"
    });
    return response.ok ? ((await response.json()) as MyMonthConfirmation) : null;
  } catch {
    return null;
  }
}

export type MyHoliday = { id: string; date: string; name: string; type: "holiday" | "compensatory_workday" | "company_off" };

// The holiday list needs an attendance permission. Everyone can read the holidays in their own schedule,
// which the API returns 62 days at a time.
export async function getMyUpcomingHolidays(today: string): Promise<MyHoliday[] | null> {
  const token = await getSessionAccessToken();
  if (!token) return null;
  const day = (offset: number) => new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
  try {
    const parts = await Promise.all([0, 62].map(async (start) => {
      const response = await fetch(`${getApiBaseUrl()}/shift-assignments/me?from=${day(start)}&to=${day(start + 61)}`, {
        headers: { Authorization: `Bearer ${token}` }, cache: "no-store"
      });
      if (!response.ok) throw new Error(`Shift schedule API returned ${response.status}`);
      return ((await response.json()) as { days: MyScheduleDay[] }).days;
    }));
    return parts.flat().flatMap(({ date, holiday }) => holiday
      ? [{ id: `holiday-${date}`, date, name: holiday.name, type: holiday.type }] : []);
  } catch {
    return null;
  }
}
