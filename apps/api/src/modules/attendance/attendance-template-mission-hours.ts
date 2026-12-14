import type {compileTemplateFormulas,TemplateValues} from "./attendance-template-formulas";
import type {MissionCredit} from "./engine/attendance-engine";
import {zonedInstant} from "./engine/zoned-time";
import type {RequestHoursDay, TemplateRequestWindows} from "./attendance-template-request-hours";

export type TemplateMissionCredits = ReadonlyMap<string, ReadonlyMap<string, number> | null>;

// Only engine snapshots can attribute actual credit to a request. A legacy or
// manually replaced total cannot be divided between trips safely.
export function templateMissionCredits(days: RequestHoursDay[]): TemplateMissionCredits {
  const result = new Map<string, Map<string, number> | null>();
  for (const day of days) {
    const snapshot = day.policySnapshot as {templateSourceVersion?: number; missionCredits?:MissionCredit[]|null;shiftParts?: Array<{missionCredits?: MissionCredit[] | null}>} | null;
    const key = day.employeeId + ":" + day.workDate.toISOString().slice(0, 10);
    const parts = snapshot?.shiftParts ?? [];
    if (snapshot?.templateSourceVersion !== 1 || snapshot.missionCredits===null || snapshot.missionCredits===undefined&&parts.some(part => !Array.isArray(part.missionCredits))) { result.set(key, null); continue; }
    const sums = new Map<string, number>();
    let unknown = false;
    for (const credit of snapshot.missionCredits??parts.flatMap(part => part.missionCredits ?? [])) {
      if (!credit.requestId && credit.minutes) { unknown = true; break; }
      if (credit.requestId) sums.set(credit.requestId, (sums.get(credit.requestId) ?? 0) + credit.minutes / 60);
    }
    result.set(key, unknown ? null : sums);
  }
  return result;
}

// Null endpoints mean the assigned shift's full working window. Cross-midnight
// windows retain their actual dates; the lunch/gaps are already absent here.
export function templateMissionBookedHours(windows: TemplateRequestWindows | undefined, employeeId: string, date: string, from: string | null, to: string | null, timezone: string): number | null {
  const spans = windows?.get(employeeId + ":" + date);
  if (!spans) return null;
  const minute = (clock: string | null) => clock == null ? null : /^([01]\d|2[0-3]):[0-5]\d$/.test(clock) ? Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3)) : NaN;
  const begin = minute(from), finish = minute(to);
  if (Number.isNaN(begin) || Number.isNaN(finish)) return null;
  const start = begin == null ? Number.NEGATIVE_INFINITY : zonedInstant(date, begin, timezone);
  const end = finish == null ? Number.POSITIVE_INFINITY : zonedInstant(date, finish + (begin != null && finish <= begin ? 1440 : 0), timezone);
  return Math.round(spans.reduce((sum, span) => sum + Math.max(0, Math.min(end, span.end) - Math.max(start, span.start)), 0) / 3600000 * 1e6) / 1e6;
}

const missionSources = new Set(["MISSIONDAY","MISSION_HOUR","MISSION_MINUTE","MISSION_ATTENDANCE"]);

export function readsMissionSources(rows:ReturnType<typeof compileTemplateFormulas>) {
  return rows.some(row => row.scope === "MISSIONS" ||
    row.ranges.some(ref => ref.scope === "MISSIONS" || missionSources.has(ref.key)) ||
    Array.from(row.compiled.references).some(key => missionSources.has(key)));
}

// Only use an explicit time range on a known shift-free day. Missing schedule
// data must not be interpreted as a shift-free day.
export function unscheduledTripHours(start:string|null, end:string|null) {
  if (!start && !end) return 8;
  const minutes = (time:string|null) => time && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)
    ? Number(time.slice(0,2))*60 + Number(time.slice(3)) : null;
  const a=minutes(start), b=minutes(end);
  return a===null || b===null || a===b ? null : ((b-a+1440)%1440)/60;
}

export function missionDayValues(rows:TemplateValues[] = []):TemplateValues {
  // A carry from yesterday contributes REAL_HOUR, not another booked trip.
  const booked = rows.filter(row => row.BOOKED_TRIP === 1);
  if (!booked.length) return {MISSIONDAY:0,MISSION_HOUR:0,MISSION_MINUTE:0,MISSION_ATTENDANCE:0};
  const close = booked.some(row => row.MISSION_ATTENDANCE === 1);
  const hours = booked.map(row => row.MISSION_ATTENDANCE === 1 ? row.REAL_HOUR : row.HOUR);
  if (hours.some(h => typeof h !== "number")) {
    return {MISSIONDAY:null,MISSION_HOUR:null,MISSION_MINUTE:null,MISSION_ATTENDANCE:Number(close)};
  }
  const total = Math.min(8, hours.reduce<number>((n,h) => n + Number(h),0));
  // Trial 562: 2.5 hours -> half a day; a 9-hour interval -> one day.
  // Without mandatory punches Trial reports 8 in this raw field for both.
  // CAL_WORKMINUTE_MISSION continues to use actual credited minutes.
  return {
    MISSIONDAY: Math.ceil(total / 4) / 2, MISSION_HOUR:total,
    MISSION_MINUTE: close ? Math.round(total * 60) : 8,
    MISSION_ATTENDANCE:Number(close)
  };
}
