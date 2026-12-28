import { getApiBaseUrl } from "@/lib/api-base";
import { getSessionAccessToken } from "@/lib/auth-session";
import type {
  AttendancePolicy,
  HolidayData,
  HolidayRecord,
  RecalcData,
  RecalcJob,
  ReminderRun,
  ScheduleData,
  ScheduleGrid,
  ShiftPatternData,
  StandardRuleRecord,
  StandardWorkdayData,
  ShiftPatternRecord,
  ShiftRecord,
  ShiftSettingsData
} from "@/lib/shift-format";

// Server-side loading of the shift catalogue and attendance policy (AT-05, AT-06). Client
// components import types and HH:MM helpers from shift-format.ts instead.

async function requestJson<T>(path: string) {
  const accessToken = await getSessionAccessToken();
  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    cache: "no-store"
  });

  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response.json() as Promise<T>;
}

export type ShiftBatch = {
  job:string;actor:string|null;started:string;finished:string;success:number;total:number;
  fields?:number[];columns?:string[];rows?:Array<{cells:string[];error?:string;id?:string}>;
};
export async function getShiftBatches(job?:string) {
  return requestJson<{labels:string[];batches:ShiftBatch[]}>("/shifts/import-history"+(job?"?job="+encodeURIComponent(job):""));
}

export async function getShiftSettingsData(): Promise<ShiftSettingsData> {
  try {
    const [shifts, policy, departments, positions, locations, levels, jobTitles] = await Promise.all([
      requestJson<ShiftRecord[]>("/shifts?includeArchived=true"),
      requestJson<AttendancePolicy>("/attendance-policy"),
      // For "who a detected shift applies to" (AT-29); the page still works without them.
      requestJson<Array<{ id: string; name: string }>>("/departments").catch(() => []),
      requestJson<Array<{ id: string; name: string; status?: string }>>("/job-positions").catch(() => []),
      // The shift's check-in places; only managers of attendance settings can read them.
      requestJson<Array<{ id: string; name: string; type: "gps" | "wifi" | "ip"; status: string }>>("/attendance-locations").catch(() => []),
      requestJson<Array<{ id: string; name: string; status?: string }>>("/job-levels?includeArchived=true").catch(() => []),
      requestJson<Array<{ id: string; name: string; status?: string }>>("/job-titles").catch(() => [])
    ]);
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "vi");
    return {
      source: "api",
      shifts,
      policy,
      departments: departments.map(({ id, name }) => ({ id, name })).sort(byName),
      jobTitles: jobTitles.filter(item=>item.status !== "archived").map(({id,name})=>({id,name})),
      levels: levels.filter(item=>item.status !== "archived").map(({id,name})=>({id,name})),
      positions: positions.filter((item) => item.status !== "archived").map(({ id, name }) => ({ id, name })).sort(byName),
      locations: locations
        .filter((item) => item.status === "active")
        .map(({ id, name, type }) => ({ id, name, kind: type === "gps" ? ("gps" as const) : ("wifi" as const) }))
        .sort(byName)
    };
  } catch (error) {
    return { source: "unavailable", error: error instanceof Error ? error.message : "Không tải được dữ liệu ca." };
  }
}

export async function getHolidayData(year: number): Promise<HolidayData> {
  try {
    return { source: "api", year, holidays: await requestJson<HolidayRecord[]>(`/holidays?year=${year}`) };
  } catch (error) {
    return { source: "unavailable", year, error: error instanceof Error ? error.message : "Không tải được lịch nghỉ lễ." };
  }
}

export async function getScheduleData(from: string, to: string, templateId?: string, memberOf: string[] = []): Promise<ScheduleData> {
  try {
    return { source: "api", grid: await requestJson<ScheduleGrid>(`/shift-assignments?${new URLSearchParams({ from, to, ...(templateId ? { templateId } : {}), ...(memberOf.length ? { memberOf: memberOf.join(",") } : {}) })}`) };
  } catch (error) {
    const forbidden = error instanceof Error && error.message.endsWith("returned 403");
    const missingTemplate = templateId && error instanceof Error && error.message.endsWith("returned 404");
    return {
      source: "unavailable",
      from,
      to,
      error: forbidden
        ? "Tài khoản của bạn chưa có quyền xem lịch ca. Liên hệ HR hoặc quản trị viên nếu bạn cần xếp ca cho phòng ban."
        : missingTemplate ? "Mẫu bảng công đã ngừng hoạt động hoặc bạn không có quyền xem." : "Không tải được lịch ca. Thử tải lại trang hoặc liên hệ quản trị viên."
    };
  }
}

export async function getShiftPatterns(): Promise<ShiftPatternData> {
  try {
    return { source: "api", patterns: await requestJson<ShiftPatternRecord[]>("/shift-patterns") };
  } catch (error) {
    return { source: "unavailable", error: error instanceof Error ? error.message : "Không tải được mẫu xếp ca." };
  }
}

// AT-25: the rules with the departments and positions to pick from, and the last locked month.
export async function getStandardWorkdayData(): Promise<StandardWorkdayData> {
  try {
    const [rules, departments, positions] = await Promise.all([
      requestJson<{ items: StandardRuleRecord[]; lockedThrough: string | null }>("/standard-workday-rules"),
      requestJson<Array<{ id: string; name: string; status?: string }>>("/departments"),
      requestJson<Array<{ id: string; name: string; status?: string }>>("/job-positions").catch(() => []),
      // The shift's check-in places; only managers of attendance settings can read them.
      requestJson<Array<{ id: string; name: string; type: "gps" | "wifi" | "ip"; status: string }>>("/attendance-locations").catch(() => [])
    ]);
    const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "vi");
    return {
      source: "api",
      rules: rules.items,
      departments: departments.map(({ id, name }) => ({ id, name })).sort(byName),
      positions: positions.filter((item) => item.status !== "archived").map(({ id, name }) => ({ id, name })).sort(byName),
      lockedThrough: rules.lockedThrough
    };
  } catch (error) {
    const forbidden = error instanceof Error && error.message.endsWith("returned 403");
    return { source: "unavailable", error: forbidden ? "Tài khoản của bạn không có quyền xem công chuẩn." : "Không tải được cài đặt công chuẩn." };
  }
}

// AT-23: shown under the reminder settings; empty when the viewer may not see it.
export async function getReminderRuns(): Promise<ReminderRun[]> {
  return requestJson<ReminderRun[]>("/attendance/reminders").catch(() => []);
}

export async function getRecalcData(): Promise<RecalcData> {
  try {
    const [jobs, departments] = await Promise.all([
      requestJson<RecalcJob[]>("/attendance/recalculations?limit=30"),
      requestJson<Array<{ id: string; name: string; status?: string }>>("/departments")
    ]);
    return { source: "api", jobs, departments: departments.map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "vi")) };
  } catch (error) {
    const forbidden = error instanceof Error && error.message.endsWith("returned 403");
    return { source: "unavailable", error: forbidden ? "Tài khoản của bạn không có quyền tính lại công." : "Không tải được dữ liệu tính lại công." };
  }
}

export type HolidayTargets = {departmentIds:string[];positionIds:string[];jobTitleIds:string[]};
export type HolidayList = {
  targets: Record<keyof HolidayTargets, Array<{value:string;label:string}>>;
  rows: Array<HolidayRecord & HolidayTargets & { annual:boolean; groupId:string|null; startMinute:number|null; endMinute:number|null; exceptional:boolean; creator: string | null; repeatUntil: number | null }>;
  canCreate: boolean;
  manage: boolean;
};
export async function getHolidayList() {
  try { return await requestJson<HolidayList>("/holidays/list"); }
  catch { return null; }
}
