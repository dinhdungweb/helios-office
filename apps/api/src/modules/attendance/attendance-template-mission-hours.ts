import type {compileTemplateFormulas,TemplateExtraRows,TemplateValues} from "./attendance-template-formulas";
import type {MissionCredit} from "./engine/attendance-engine";
import {addDays,zonedInstant} from "./engine/zoned-time";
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

// Every formula-enabled board includes the built-in daily/monthly work totals.
// A change to an approved trip must also invalidate an in-flight period lock.
export function readsMissionSources(rows:ReturnType<typeof compileTemplateFormulas>) {
  return rows.length > 0;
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

// Trial 563 distinguishes the elapsed interval, the raw daily entry and
// the amount counted as work. Limit this fallback to a single night of at
// most one standard day, with both days present and explicitly shift-free.
export function overnightMissionPart(
  date:string, range:Record<string,unknown> | undefined,
  days:ReadonlyMap<string,Record<string,unknown>>,
  employeeId:string, windows:TemplateRequestWindows | undefined
) {
  if (!range) return null;
  const {fromDate,toDate,fromTime,toTime}=range;
  if (typeof fromDate!=="string" || typeof toDate!=="string" ||
      typeof fromTime!=="string" || typeof toTime!=="string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !Number.isFinite(Date.parse(fromDate)) ||
      addDays(fromDate,1)!==toDate || (date!==fromDate && date!==toDate)) return null;
  const first=days.get(fromDate), last=days.get(toDate);
  if (first?.fromTime!==fromTime || first.toTime!=null || last?.toTime!==toTime || last.fromTime!=null ||
      windows?.get(employeeId+":"+fromDate)?.length!==0 ||
      windows.get(employeeId+":"+toDate)?.length!==0) return null;
  const hours=unscheduledTripHours(fromTime,toTime);
  if (!hours || hours>8 || fromTime<=toTime || toTime==="00:00") return null;
  const beforeMidnight=unscheduledTripHours(fromTime,"00:00")!;
  // The short first segment ends at 23:59 in the raw fields. Trial 132
  // recorded no extra raw daily time on the long first segment.
  const raw=date===fromDate && beforeMidnight<=4 ? Math.round((beforeMidnight-1/60)*100)/100 : 0;
  return {
    HOUR:date===fromDate ? raw : 8,
    REAL_HOUR:date===fromDate ? beforeMidnight : Math.round((hours-beforeMidnight)*60)/60,
    TRIP_RAW_HOURS:raw, TIMED_WITHOUT_SHIFT:1
  };
}

export function missionDayValues(rows:TemplateValues[] = []):TemplateValues {
  // A carry from yesterday contributes REAL_HOUR, not another booked trip.
  const booked = rows.filter(row => row.BOOKED_TRIP === 1);
  if (!booked.length) return {MISSIONDAY:0,MISSION_HOUR:0,MISSION_MINUTE:0,MISSION_ATTENDANCE:0};
  const close = booked.some(row => row.MISSION_ATTENDANCE === 1);
  const hours = booked.map(row => row.MISSION_ATTENDANCE === 1 ? row.REAL_HOUR : row.TRIP_RAW_HOURS ?? row.HOUR);
  if (hours.some(h => typeof h !== "number")) {
    return {MISSIONDAY:null,MISSION_HOUR:null,MISSION_MINUTE:null,MISSION_ATTENDANCE:Number(close)};
  }
  const total = Math.min(8, hours.reduce<number>((n,h) => n + Number(h),0));
  // Both sides of a short overnight trip carry half a unit independently
  // of the daily field. Never derive paid time from the raw 8 on day two.
  const split = booked.some(row=>typeof row.TRIP_RAW_HOURS==="number");
  const units = split ? Math.min(1, booked.reduce((n,row,i)=>n+
    (typeof row.TRIP_RAW_HOURS==="number" ? 0.5 : Number(hours[i])/8),0)) : total/8;
  // Trial 562: 2.5 hours -> half a day; a 9-hour interval -> one day.
  // Without mandatory punches Trial reports 8 in this raw field for both.

  return {
    MISSION_SHIFT_FREE: Number(!close && booked.every(row => row.TIMED_WITHOUT_SHIFT === 1)),
    MISSIONDAY: Math.ceil(units * 2) / 2, MISSION_HOUR:total,
    MISSION_MINUTE: close ? Math.round(total * 60) : split && !total ? 0 : 8,
    MISSION_ATTENDANCE:Number(close)
  };
}

// Trial 564: a trip straddling a salary change is visible at its full duration
// on each side. Its daily credits stay local. Never combine unrelated requests,
// copy another segment's rows, or alter the original full-period map.
export function segmentMissionRows(
  records: Map<string,TemplateExtraRows> | undefined, dates: string[]
) {
  if (!records?.size) return records;
  const selected=new Set(dates);
  const result=new Map<string,TemplateExtraRows>();
  for(const date of dates){
    const row=records.get(date);
    if(!row)continue;
    if(!row.MISSIONS?.length){result.set(date,row);continue;}
    const missions=row.MISSIONS.map(trip=>{
      if(typeof trip.TRIP_RAW_HOURS!=="number" || typeof trip.REAL_HOUR!=="number" || !trip.MISSION_ID)return trip;
      const otherDate=trip.DATE_START===date?trip.DATE_END:trip.DATE_START;
      if(typeof otherDate!=="string" || selected.has(otherDate))return trip;
      const other=records.get(otherDate)?.MISSIONS?.find(item=>item.MISSION_ID===trip.MISSION_ID &&
        typeof item.TRIP_RAW_HOURS==="number" && item.DATE_START===trip.DATE_START && item.DATE_END===trip.DATE_END);
      if(typeof other?.REAL_HOUR!=="number")return trip;
      return {...trip,REAL_HOUR:Math.round((trip.REAL_HOUR+other.REAL_HOUR)*60)/60};
    });
    result.set(date,{...row,MISSIONS:missions});
  }
  return result;
}
