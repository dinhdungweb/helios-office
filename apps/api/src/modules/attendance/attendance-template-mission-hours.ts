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
