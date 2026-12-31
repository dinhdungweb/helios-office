import type {
  HolidayType,
  LateCountMode,
  MissingPunchMode,
  OutsideShiftMode,
  OvernightAttribution,
  PunchPairingMode,
  ShiftType,
  WorkUnitMode
} from "@prisma/client";
import { addDays, MINUTE, zonedInstant } from "./zoned-time";

// Attendance engine (AT-11): one employee, one work date → the day's result. Pure: no database, no
// clock, no server time zone. See docs/design/attendance-engine.md §6; the table of cases in §6.4 is
// the core of the unit tests.

export type EngineShift = {
  // Apply a per-day displacement after resolving the overnight date.
  offsetMinutes?: number;
  keepBreakClock?: boolean;
  id: string;
  type: ShiftType;
  startMinute: number;
  endMinute: number;
  breakStartMinute: number | null;
  breakEndMinute: number | null;
  // Minutes that make the full shift (length − break for fixed shifts).
  requiredMinutes: number;
  workUnits: number;
  // AT-30: the shift's work parts (minutes from its start) when it has several segments, or a break
  // with mid-shift settings on; the gaps between parts are not work time.
  parts?: Array<{ start: number; end: number; workUnits: number }> | null;
  midShift?: MidShiftSettings | null;
  // AT-30 "Ca làm thêm": fixed overtime windows, minutes from midnight of the shift's start date.
  overtime?: Array<{ start: number; end: number; mode: "work" | "leave" }> | null;
  // Off: overtime minutes after midnight count on the next date (handed over in carry*).
  overtimeOnShiftDate?: boolean | null;
};

// AT-30 1Office "Cài đặt giữa ca".
export type MidShiftSettings = {
  // Each part needs its own check-in and check-out.
  punchRequired: boolean;
  // Work in the gaps: "auto" counts it as overtime; otherwise it is outside the shift.
  overtimeMode: "reject" | "auto" | "request";
  // Late / early at the inner part boundaries count too.
  lateEarly: boolean;
  // Punch windows at the inner boundaries; null = the shift's own windows.
  checkoutWindowMinutes: number | null;
  checkinWindowMinutes: number | null;
};

// Company policy merged with the shift's overrides (shift-rules.resolveShiftRules).
export type EnginePolicy = {
  timezone: string;
  lateGraceMinutes: number;
  earlyGraceMinutes: number;
  lateCountMode: LateCountMode;
  missingPunchMode: MissingPunchMode;
  punchWindowBeforeMinutes: number;
  punchWindowAfterMinutes: number;
  roundingMinutes: number;
  punchPairing: PunchPairingMode;
  overnightAttribution: OvernightAttribution;
  workUnitMode: WorkUnitMode;
  workUnitRoundingHundredths: number;
  outsideShiftMode: OutsideShiftMode;
  holidayPaid: boolean;
  // AT-28: "minute" ignores the seconds of a punch (1Office's default); "second" counts them.
  lateEarlyUnit: "minute" | "second";
  // AT-56: unpaid leave covering the whole shift on a holiday replaces the holiday credit.
  unpaidLeaveCancelsHoliday?: boolean;
};

export type EngineHoliday = { type: HolidayType; paid: boolean };

// HR's manual changes (AT-15). Punches given here replace the recorded ones; units and status, when
// given, replace what the engine computed.
export type ManualOverride = {
  checkIn?: Date | null;
  checkOut?: Date | null;
  workUnits?: number | null;
  status?: AttendanceDayStatus | null;
  // AT-40: figures HR set outright (imports "số giờ làm thêm", "thông số công theo ngày"),
  // replacing what was approved / computed. What is not set is left to the engine.
  overtimeMinutes?: number | null;
  workedMinutes?: number | null;
  lateMinutes?: number | null;
  earlyMinutes?: number | null;
};

// Approved leave on the date (AT-22, docs/design/approval-engine.md §8): units of the shift taken
// as paid / unpaid leave, and the leave's time windows when it covers part of the day only.
// actualDay: the leave counts calendar days (LV-40), so it stands on a day without a shift too.
export type DayLeave = { paidUnits: number; unpaidUnits: number; windows: Array<{ start: Date; end: Date }>; actualDay?: boolean };

// Approved time out during the shift (LV-17): late / early minutes inside it are forgiven; time
// out on company business counts as worked, personal time out is taken off the hours worked.
export type DayAbsence = { start: Date; end: Date; counted: boolean; requiresPunches?: boolean; actualPunches?: boolean; sourceKind?: "mission" | "holiday"; sourceRequestId?: string };
export type MissionCredit = {requestId: string | null; bookedMinutes: number; minutes: number; nightMinutes: number; units: number};
export type WorkRegimeAllowance = { late: number; early: number; total: number; flexible: boolean };

export type DayInput = {
  workDate: string;
  shift: EngineShift | null;
  holiday: EngineHoliday | null;
  punches: Date[];
  // Exact timestamps of directed raw logs. Unknown machine punches retain the time heuristic.
  punchDirections?: ReadonlyMap<number, "in" | "out">;
  now?: number;
  // Real punches before automatic attendance supplied the scheduled endpoints.
  automaticRecords?: Date[];
  // Missing evidence of work within the shift, separate from approved absence.
  unconfirmedWork?: Interval;
  policy: EnginePolicy;
  employment?: { startDate?: string | null; endDate?: string | null };
  manual?: ManualOverride | null;
  leave?: DayLeave | null;
  absences?: DayAbsence[];
  workRegime?: WorkRegimeAllowance;
  // Approved overtime on the date (LV-18), recorded as approved.
  overtimeMinutes?: number;
  // AT-59: the windows those minutes were worked in, so they can be split by day / night.
  overtimeWindows?: Array<{ start: Date; end: Date }>;
  requestCompensatoryWindows?: Array<{ start: Date; end: Date }>;
};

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
  | "leave";

export type DayResult = {
  workDate: string;
  shiftId: string | null;
  scheduledStart: Date | null;
  scheduledEnd: Date | null;
  checkIn: Date | null;
  checkOut: Date | null;
  workedMinutes: number;
  lateMinutes: number;
  earlyMinutes: number;
  lateSeconds?: number;
  earlySeconds?: number;
  outsideShiftMinutes: number;
  nightMinutes: number;
  workUnits: number;
  paidLeaveUnits: number;
  overtimeMinutes: number;
  status: AttendanceDayStatus;
  flags: string[];
  // AT-59: the day's overtime minutes split the way 1Office reports them.
  overtimeByKind: OvertimeByKind;
  // AT-30: minutes worked in the shift's Nghỉ bù overtime windows (credited as compensatory leave).
  compensatoryMinutes?: number;
  compensatorySpans?: Array<{start:string;end:string}>|null;
  // Credited by the request approval, independently of the shift OT ledger.
  requestCompensatorySpans?: Array<{start:string;end:string}>;
  carryCompensatorySpans?: Array<{start:string;end:string}>|null;
  // AT-30: shift overtime past midnight that belongs to the next date; employee-days moves it there.
  carryOvertimeMinutes?: number;
  carryCompensatoryMinutes?: number;
  // Internal provenance for template formulas; never added a second time to raw attendance.
  missionCredits?: MissionCredit[] | null;
  overtimeSpans?: Array<{start:string;end:string; subminuteKind?: "normal" | "rest" | "holiday"}> | null;
  carryOvertimeSpans?: Array<{start:string;end:string}> | null;
  // Physical worked time for calendar-day template keywords; not allocated
  // proportions, first/last punch estimates, or the hours granted manually.
  regimeMinutes?: number;
  breakWorkedMinutes?: number;
  // Formula inputs before whole-minute and hundredth-of-a-day storage rounding.
  templateActual?: { minutes: number; nightMinutes: number; units: number; paidUnits: number };
  templateWorkSpans?: Array<{start:string;end:string}> | null;
  templateShiftCarry?: {minutes:number;nightMinutes:number;units:number}|null;
  // Template OVER sources on this calendar date, from the previous date's
  // physical shifts. Separate from proportional attendance carry figures.
  templateOverHours?: {night:number;light:number}|null;
};

// AT-59 "Làm thêm" of 1Office's Chi tiết bảng chấm công: day type × day or night hours.
export const OVERTIME_KINDS = ["normalDay", "normalNight", "restDay", "restNight", "holidayDay", "holidayNight"] as const;
export type OvertimeKind = (typeof OVERTIME_KINDS)[number];
export type OvertimeByKind = Record<OvertimeKind, number>;

export function emptyOvertimeByKind(): OvertimeByKind {
  return { normalDay: 0, normalNight: 0, restDay: 0, restNight: 0, holidayDay: 0, holidayNight: 0 };
}

type Interval = { start: number; end: number };
type AbsenceInterval = Interval & { counted: boolean; holiday: boolean };

// A paid hourly holiday covers scheduled gaps. An overlapping unpaid
// holiday removes only the time actually present (Trial 556, Dec 21).
// A personal absence still removes its entire window, including paid gaps.
function applyAbsenceWindows(present: Interval[], counted: Interval[], absences: AbsenceInterval[]) {
  const paidCalendar = absences.filter(a => a.holiday && a.counted);
  const cuts = absences.filter(a => !a.counted);
  if (!paidCalendar.length || !present.length || !cuts.some(a => a.holiday)) {
    return subtractIntervals([...present, ...counted], cuts);
  }
  const paidGaps = subtractIntervals(paidCalendar, present);
  const unpaid = cuts.flatMap(cut => cut.holiday ? subtractIntervals([cut], paidGaps) : [cut]);
  return subtractIntervals([...present, ...counted], unpaid);
}

const NIGHT_START_MINUTE = 22 * 60;
const NIGHT_END_MINUTE = 6 * 60;

function overlap(a: Interval, b: Interval) {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

function minutes(ms: number) {
  return Math.round(ms / MINUTE);
}

function intersect(a: Interval, b: Interval): Interval {
  return { start: Math.max(a.start, b.start), end: Math.min(a.end, b.end) };
}

// Sorted, non-overlapping intervals covering the same time.
export function unionIntervals(intervals: Interval[]): Interval[] {
  const sorted = intervals.filter((item) => item.end > item.start).sort((a, b) => a.start - b.start);
  const merged: Interval[] = [];
  for (const item of sorted) {
    const last = merged[merged.length - 1];
    if (last && item.start <= last.end) last.end = Math.max(last.end, item.end);
    else merged.push({ ...item });
  }
  return merged;
}

// The parts of `intervals` outside every one of `cuts`.
export function subtractIntervals(intervals: Interval[], cuts: Interval[]): Interval[] {
  let rest = unionIntervals(intervals);
  for (const cut of unionIntervals(cuts)) {
    rest = rest.flatMap((item) =>
      cut.end <= item.start || cut.start >= item.end
        ? [item]
        : [
            ...(cut.start > item.start ? [{ start: item.start, end: cut.start }] : []),
            ...(cut.end < item.end ? [{ start: cut.end, end: item.end }] : [])
          ]
    );
  }
  return rest;
}

// Rounds work units to a step given in hundredths (1 = 0.01, 25 = 0.25, 50 = 0.5), half up. Works
// in hundredths so 0.975 becomes 0.98 rather than a float landing just under 0.975.
function roundTo(units: number, stepHundredths: number) {
  const hundredths = Math.round(units * 100 * 1e6) / 1e6;
  return Math.round(hundredths / stepHundredths) * stepHundredths / 100;
}

// The shift's start/end instants for a work date, following the overnight attribution.
export function scheduleFor(workDate: string, shift: EngineShift, policy: Pick<EnginePolicy, "timezone" | "overnightAttribution">) {
  const overnight = shift.endMinute <= shift.startMinute;
  const startDate = overnight && policy.overnightAttribution === "shift_end" ? addDays(workDate, -1) : workDate;
  const length = overnight ? shift.endMinute + 1440 - shift.startMinute : shift.endMinute - shift.startMinute;
  const start = zonedInstant(startDate, shift.startMinute, policy.timezone);
  const breakInterval =
    shift.breakStartMinute !== null && shift.breakEndMinute !== null
      ? {
          start: start + (((shift.breakStartMinute - shift.startMinute + 1440) % 1440) * MINUTE),
          end: start + (((shift.breakEndMinute - shift.startMinute + 1440) % 1440) * MINUTE)
        }
      : null;

  const delta = (shift.offsetMinutes ?? 0) * MINUTE;
  return {
    startDate, start: start + delta, end: start + length * MINUTE + delta,
    breakInterval: breakInterval && delta && !shift.keepBreakClock
      ? { start: breakInterval.start + delta, end: breakInterval.end + delta }
      : breakInterval
  };
}

// Splits punches between consecutive scheduled days: each punch goes to the day whose collection
// window holds it, and to the nearer scheduled time when two windows overlap. No punch is used twice.
export function assignPunches(
  days: Array<{ workDate: string; start: number; end: number; windowBeforeMinutes: number; windowAfterMinutes: number }>,
  punches: Date[]
) {
  const assigned = new Map<string, Date[]>(days.map((day) => [day.workDate, []]));

  for (const punch of punches) {
    const time = punch.getTime();
    let best: { workDate: string; distance: number } | null = null;

    for (const day of days) {
      if (time < day.start - day.windowBeforeMinutes * MINUTE || time > day.end + day.windowAfterMinutes * MINUTE) continue;
      const distance = time < day.start ? day.start - time : time > day.end ? time - day.end : 0;
      if (!best || distance < best.distance) best = { workDate: day.workDate, distance };
    }

    if (best) assigned.get(best.workDate)!.push(punch);
  }

  return assigned;
}

function nightIntervals(startDate: string, timeZone: string): Interval[] {
  return [-1, 0, 1].map((offset) => {
    const date = addDays(startDate, offset);
    return { start: zonedInstant(date, NIGHT_START_MINUTE, timeZone), end: zonedInstant(addDays(date, 1), NIGHT_END_MINUTE, timeZone) };
  });
}

function roundPunch(time: number, roundingMinutes: number, direction: "up" | "down") {
  if (!roundingMinutes) return time;
  const step = roundingMinutes * MINUTE;
  return direction === "up" ? Math.ceil(time / step) * step : Math.floor(time / step) * step;
}

// In second mode the legacy minute counters still round each violation up.
// Preserve the difference so that a formula can use the actual elapsed seconds.
function timingRemainder(durations: number[]) {
  return durations.reduce((sum, ms) => sum + Math.ceil(ms / 1000) - Math.ceil(ms / MINUTE) * 60, 0);
}

// A second In never closes the first. A re-entry after a real Out leaves the
// shift open, but work already completed can still count through that Out.
function punchBounds(times: number[], directions: DayInput["punchDirections"], window?: Interval) {
  const last = times.at(-1);
  if (last == null) return { checkIn: null, checkOut: null, closedEnd: null };
  const direction = directions?.get(last);
  if (times.length === 1) {
    const arrival = direction ? direction === "in"
      : !window || Math.abs(last - window.start) <= Math.abs(last - window.end);
    return { checkIn: arrival ? last : null, checkOut: arrival ? null : last, closedEnd: null };
  }
  const checkIn = times.find((time, i) => directions?.get(time) === "in" ||
    (i < times.length - 1 && !directions?.has(time))) ?? null;
  if (direction !== "in") return { checkIn, checkOut: last, closedEnd: last };
  let closedEnd: number | null = null;
  for (let i = times.length - 2; i >= 0 && checkIn !== null && times[i] > checkIn; i--) {
    if (directions?.get(times[i]) !== "in") {
      closedEnd = times[i];
      break;
    }
  }
  return { checkIn, checkOut: null, closedEnd };
}

function punchPairs(times: number[], directions: DayInput["punchDirections"]) {
  const spans: Interval[] = [];
  let start: number | null = null;
  for (const time of times) {
    const direction = directions?.get(time);
    if (start === null) {
      if (direction !== "out") start = time;
    } else if (direction !== "in") {
      spans.push({ start, end: time });
      start = null;
    }
  }
  return spans;
}

export function calculateDay(input: DayInput): DayResult | null {
  const { shift, holiday, workDate } = input;
  // An approved requirement for actual punches cannot be satisfied by filling
  // a missing punch from the schedule or granting the policy's half-day fallback.
  const policy=input.absences?.some(item=>item.requiresPunches)?{...input.policy,missingPunchMode:"pending" as const}:input.policy;
  const employment = input.employment ?? {};

  // 1. Not employed on this date: nothing to record.
  if ((employment.startDate && workDate < employment.startDate) || (employment.endDate && workDate > employment.endDate)) {
    return null;
  }

  const flags: string[] = [];
  const manual = input.manual ?? null;
  // Leave is applied before HR's manual figures, so a manual change still wins.
  let breakInterval: Interval | null = null;
  const overtimeMinutes = Math.max(0, Math.round(input.overtimeMinutes ?? 0));
  const absences = (input.absences ?? [])
    .filter(item => !item.counted || !item.requiresPunches)
    .map((item) => ({
      start: item.start.getTime(), end: item.end.getTime(), counted: item.counted,
      holiday: item.sourceKind === "holiday", sourceKind: item.sourceKind
    }))
    .filter((item) => item.end > item.start);
  // Time present, for the shift's fixed overtime windows.
  let presence: Interval[] = [];
  let lateRemainder = 0, earlyRemainder = 0;
  let measuredViolations = false;
  const finish = (result: DayResult, extraOvertime = 0) => {
    if (input.absences?.some(item => item.requiresPunches)) {
      if (!result.flags.includes("absence")) result.flags.push("absence");
      result.flags.push("absence_requires_punches");
    }
    const shiftOvertime = shift && shiftStartDate ? fixedOvertime(shift, shiftStartDate, presence, policy) : null;
    result.requestCompensatorySpans = (input.requestCompensatoryWindows ?? []).map(span => ({start: span.start.toISOString(), end: span.end.toISOString()}));
    result.compensatorySpans=(shiftOvertime?.leaveSpans??[]).map(span=>({start:new Date(span.start).toISOString(),end:new Date(span.end).toISOString()}));
    if(shiftOvertime?.carryLeave)result.carryCompensatorySpans=shiftOvertime.carryLeaveSpans.map(span=>({start:new Date(span.start).toISOString(),end:new Date(span.end).toISOString()}));
    result.overtimeMinutes = overtimeMinutes + extraOvertime + (shiftOvertime?.work ?? 0);
    if (overtimeMinutes > 0) result.flags.push("overtime");
    if (extraOvertime > 0) result.flags.push("mid_shift_overtime");
    if (shiftOvertime) {
      if (shiftOvertime.work + shiftOvertime.carryWork > 0) result.flags.push("shift_overtime");
      if (shiftOvertime.leave + shiftOvertime.carryLeave > 0) result.flags.push("shift_overtime_leave");
      if (shiftOvertime.leave > 0) result.compensatoryMinutes = shiftOvertime.leave;
      if (shiftOvertime.carryWork > 0) result.carryOvertimeMinutes = shiftOvertime.carryWork;
      if (shiftOvertime.carryLeave > 0) result.carryCompensatoryMinutes = shiftOvertime.carryLeave;
      // Time in the windows is overtime, no longer time outside the shift.
      result.outsideShiftMinutes = Math.max(0, result.outsideShiftMinutes - shiftOvertime.total);
    }
    applyLeave(result, input.leave ?? null, shift, policy, breakInterval, measuredViolations);
    if (input.workRegime && shift?.type === "fixed" && result.checkIn && result.checkOut) {
      applyWorkRegime(result, input.workRegime);
    }
    const gaps=extraOvertime>0&&shift?.parts&&result.scheduledStart?shift.parts.slice(1).flatMap((part,index)=>{
      const gap={start:result.scheduledStart!.getTime()+shift.parts![index].end*MINUTE,end:result.scheduledStart!.getTime()+part.start*MINUTE};
      return presence.map(span=>intersect(span,gap)).filter(span=>span.end>span.start);
    }):[];
    const windows = [...(shiftOvertime?.spans ?? []), ...gaps, ...(input.overtimeWindows ?? []).map((window) => ({ start: window.start.getTime(), end: window.end.getTime() }))];
    // Only credit work in the gap when it was actually accepted (automatic
    // mid-shift overtime, fixed overtime or approved overtime). Two ordinary
    // start/end punches alone do not prove the employee worked through lunch.
    const breaks=shift?.parts?.length&&result.scheduledStart?shift.parts.slice(1).map((part,index)=>({
      start:result.scheduledStart!.getTime()+shift.parts![index].end*MINUTE,
      end:result.scheduledStart!.getTime()+part.start*MINUTE
    })):breakInterval?[breakInterval]:[];
    if(breaks.length)result.breakWorkedMinutes=minutes(unionIntervals(windows.filter(span=>span.end>span.start))
      .reduce((sum,window)=>sum+breaks.reduce((total,pause)=>total+overlap(window,pause),0),0));
    const beforeManual = {minutes: result.workedMinutes, units: result.workUnits};
    applyManual(result, manual);
    if (policy.lateEarlyUnit === "second") {
      // Whole-minute credits (leave, grace and regimes) have already been applied.
      // Explicit HR minute overrides replace the original measurement.
      result.lateSeconds = Math.max(0, result.lateMinutes * 60 + (manual?.lateMinutes == null ? lateRemainder : 0));
      result.earlySeconds = Math.max(0, result.earlyMinutes * 60 + (manual?.earlyMinutes == null ? earlyRemainder : 0));
    }
    const missions = input.absences?.filter(item => item.sourceKind === "mission") ?? [];
    if (missions.length) {
      if (!shift || shift.type !== "fixed" || !result.scheduledStart || !result.scheduledEnd || result.workedMinutes !== beforeManual.minutes || result.workUnits !== beforeManual.units) result.missionCredits = null;
      else {
        const origin = result.scheduledStart.getTime();
        const spans = shift.parts?.length ? shift.parts.map(part => ({start: origin + part.start * MINUTE, end: origin + part.end * MINUTE, units: part.workUnits}))
          : subtractIntervals([{start: origin, end: result.scheduledEnd.getTime()}], breakInterval ? [breakInterval] : []).map(span => ({...span, units: shift.requiredMinutes > 0 ? shift.workUnits * minutes(span.end - span.start) / shift.requiredMinutes : 0}));
        let remainingMinutes = result.workedMinutes, remainingUnits = result.workUnits, remainingNight = result.nightMinutes;
        const nights = nightIntervals(shiftStartDate!, policy.timezone);
        const claimed: Interval[] = [];
        result.missionCredits = missions.map(mission => {
          const window = {start: mission.start.getTime(), end: mission.end.getTime()};
          let bookedMinutes = 0, creditedMinutes = 0, creditedUnits = 0, creditedNight = 0;
          for (const span of spans) {
            const booked = intersect(window, span);
            if (booked.end <= booked.start) continue;
            bookedMinutes += minutes(booked.end - booked.start);
            const available = subtractIntervals(unionIntervals(presence.map(interval => intersect(interval, booked)).filter(interval => interval.end > interval.start)), claimed);
            const duration = available.reduce((total, interval) => total + minutes(interval.end - interval.start), 0);
            creditedMinutes += duration;
            creditedNight += available.reduce((total, interval) => total + nights.reduce((sum, night) => sum + minutes(overlap(interval, night)), 0), 0);
            creditedUnits += span.end > span.start ? duration / minutes(span.end - span.start) * span.units : 0;
            claimed.push(...available);
          }
          const amount = Math.min(remainingMinutes, creditedMinutes);
          const nightMinutes = Math.min(remainingNight, creditedMinutes > 0 ? creditedNight * amount / creditedMinutes : 0);
          const units = amount > 0 && amount >= remainingMinutes ? remainingUnits : Math.min(remainingUnits, creditedMinutes > 0 ? creditedUnits * amount / creditedMinutes : 0);
          remainingMinutes -= amount; remainingUnits -= units; remainingNight -= nightMinutes;
          return {requestId: mission.sourceRequestId ?? null, bookedMinutes, minutes: amount, nightMinutes, units: Math.round(units * 1e6) / 1e6};
        });
      }
    }
    splitOvertime(result, windows, { holiday: Boolean(holiday), rest: !shift }, policy.timezone);
    const spans=unionIntervals(windows);
    // A clipped request can have real time but no whole-minute bucket.
    // Save its day kind explicitly. Never revive an HR override of zero.
    const measuredMinutes = spans.reduce((sum, span) => sum + minutes(span.end - span.start), 0);
    const subminuteRequest = result.overtimeMinutes === 0 && measuredMinutes === 0
      && manual?.overtimeMinutes == null && !!input.overtimeWindows?.length;
    if (result.overtimeMinutes === 0 && !subminuteRequest) result.overtimeSpans = [];
    else if (measuredMinutes !== result.overtimeMinutes) result.overtimeSpans = null;
    else result.overtimeSpans = spans.map(span => ({
      start: new Date(span.start).toISOString(), end: new Date(span.end).toISOString(),
      ...(subminuteRequest ? { subminuteKind: holiday ? "holiday" as const : shift ? "normal" as const : "rest" as const } : {})
    }));
    if(result.carryOvertimeMinutes)result.carryOvertimeSpans=(shiftOvertime?.carrySpans??[]).map(span=>({start:new Date(span.start).toISOString(),end:new Date(span.end).toISOString()}));
    result.templateWorkSpans = null;
    if (shift?.type === "fixed" && result.scheduledStart && result.scheduledEnd && result.missionCredits !== null) {
      const origin = result.scheduledStart.getTime();
      const scheduled = shift.parts?.length ? shift.parts.map(part => ({start:origin+part.start*MINUTE,end:origin+part.end*MINUTE}))
        : subtractIntervals([{start:origin,end:result.scheduledEnd.getTime()}],breakInterval?[breakInterval]:[]);
      const worked = subtractIntervals(unionIntervals(presence.flatMap(span=>scheduled.map(window=>intersect(span,window))).filter(span=>span.end>span.start)),missions.map(mission=>({start:mission.start.getTime(),end:mission.end.getTime()})));
      const expected = Math.max(0,result.workedMinutes-(result.missionCredits??[]).reduce((sum,credit)=>sum+credit.minutes,0));
      const actual = worked.reduce((sum,span)=>sum+(span.end-span.start)/MINUTE,0);
      // An HR figure or unknown attribution has no recoverable time interval.
      if (Math.abs(actual-expected)<0.000001) result.templateWorkSpans=worked.map(span=>({start:new Date(span.start).toISOString(),end:new Date(span.end).toISOString()}));
    }
    return result;
  };
  const punches = [...input.punches].map((punch) => punch.getTime()).sort((a, b) => a - b);
  const directions = input.automaticRecords ? undefined : input.punchDirections;
  let shiftStartDate: string | null = null;
  const base: DayResult = {
    workDate,
    shiftId: shift?.id ?? null,
    scheduledStart: null,
    scheduledEnd: null,
    checkIn: null,
    checkOut: null,
    workedMinutes: 0,
    lateMinutes: 0,
    earlyMinutes: 0,
    outsideShiftMinutes: 0,
    nightMinutes: 0,
    overtimeByKind: emptyOvertimeByKind(),
    workUnits: 0,
    paidLeaveUnits: 0,
    overtimeMinutes: 0,
    status: "day_off",
    flags
  };

  // A day without a shift: a day off (or a holiday on a free day). Punches are kept for reference.
  if (!shift) {
    if (punches.length > 0) {
      flags.push("worked_on_day_off");
      const { checkIn, checkOut, closedEnd } = punchBounds(punches, directions);
      base.checkIn = checkIn === null ? null : new Date(checkIn);
      base.checkOut = checkOut === null ? null : new Date(checkOut);
      base.outsideShiftMinutes = checkIn !== null && closedEnd !== null ? minutes(closedEnd - checkIn) : 0;
    }
    base.status = holiday && holiday.type !== "compensatory_workday" ? "holiday" : "day_off";
    return finish(base);
  }

  // 2. The scheduled shift.
  const schedule = scheduleFor(workDate, shift, policy);
  shiftStartDate = schedule.startDate;
  const shiftInterval: Interval = { start: schedule.start, end: schedule.end };
  breakInterval = schedule.breakInterval ?? null;
  base.scheduledStart = new Date(schedule.start);
  base.scheduledEnd = new Date(schedule.end);

  const isHoliday = holiday !== null && holiday.type !== "compensatory_workday";
  // AT-56: the day then counts by the leave, as on any working day.
  const leave = input.leave ?? null;
  const holidayCancelled = isHoliday && policy.unpaidLeaveCancelsHoliday === true && leave !== null &&
    leave.paidUnits <= 0 && leave.unpaidUnits >= shift.workUnits - 0.001;
  if (holidayCancelled) flags.push("holiday_unpaid_leave");
  const countsAsHoliday = isHoliday && !holidayCancelled;
  const paidHoliday = countsAsHoliday && holiday!.paid && (holiday!.type === "company_off" || policy.holidayPaid);
  if (paidHoliday) base.paidLeaveUnits = shift.workUnits;

  const manualPunches = !!manual && (manual.checkIn !== undefined || manual.checkOut !== undefined);
  const credited = absences.filter(item => item.counted && overlap(item, shiftInterval) > 0);
  const counted = credited.map(item => intersect(item, shiftInterval));
  // LV-17: a paid absence alone grants its hours, but its edges are not
  // attendance punches. Missions and hourly holidays have separate rules.
  const absenceCreditOnly = credited.length > 0 && credited.every(item => !item.sourceKind)
    && !input.automaticRecords && (manualPunches ? !manual?.checkIn && !manual?.checkOut : punches.length === 0);

  // AT-30: a shift of several parts, counted part by part.
  const mid = shift.midShift ?? null;
  const recorded = punchBounds(punches, directions, shiftInterval);
  const completed = recorded.checkIn !== null && recorded.closedEnd !== null;
  // Missing-punch fallbacks only apply once a recorded arrival is due to have an exit.
  const waitingForExit = !manualPunches && input.now != null && input.now < schedule.end &&
    punches.length > 0 && directions?.get(punches[punches.length - 1]) === "in";
  // Trial 553: a re-entry keeps the shift open until its end. First/last
  // then uses the last explicit Out, without changing the raw punch order.
  const bounds = !waitingForExit && !manualPunches && policy.punchPairing === "first_last" &&
    !mid?.punchRequired && recorded.checkOut === null && recorded.closedEnd !== null &&
    directions?.get(recorded.closedEnd) === "out"
    ? { ...recorded, checkOut: recorded.closedEnd } : recorded;
  const missingMode = waitingForExit ? "pending" : policy.missingPunchMode;
  if (shift.type === "fixed" && shift.parts && shift.parts.length > 1 && !manualPunches && (completed || mid?.punchRequired)) {
    const parts = shift.parts.map((part) => ({ start: schedule.start + part.start * MINUTE, end: schedule.start + part.end * MINUTE, workUnits: part.workUnits }));
    breakInterval = { start: parts[0].end, end: parts[1].start };
    if (punches.length === 0 && counted.length === 0) {
      base.status = countsAsHoliday ? "holiday" : "absent";
      return finish(base);
    }
    if (isHoliday) flags.push("worked_on_holiday");
    const outcome = calculateParts(base, parts, punches, absences, counted, absenceCreditOnly,
      schedule.startDate, policy, mid, bounds, input, waitingForExit);
    lateRemainder = outcome.lateRemainder;
    earlyRemainder = outcome.earlyRemainder;
    presence = outcome.intervals;
    if (!["missing_checkin", "missing_checkout", "absent"].includes(base.status)) {
      addAbsenceGaps(base, input.absences, punches, shiftInterval, breakInterval);
      base.status = lateEarlyStatus(base);
    }
    return finish(base, outcome.extraOvertime);
  }

  // 3–4. Check-in and check-out (manual punches replace recorded ones).
  let { checkIn, checkOut } = bounds;
  let workIntervals: Interval[] = [];

  if (manual && manualPunches) {
    checkIn = manual.checkIn ? manual.checkIn.getTime() : null;
    checkOut = manual.checkOut ? manual.checkOut.getTime() : null;
  } else if (punches.length > 1 && policy.punchPairing === "pairs") {
    workIntervals = punchPairs(punches, directions);
    if (workIntervals.length * 2 !== punches.length) flags.push("unpaired_punch");
  }

  // Time out on company business with no punch at all (out from the start to the end of the
  // window): the windows alone are the time worked.
  const absenceOnly = checkIn === null && checkOut === null && counted.length > 0;
  if (absenceOnly) {
    checkIn = Math.min(...counted.map((item) => item.start));
    checkOut = Math.max(...counted.map((item) => item.end));
  }

  // 10. Nothing recorded on a scheduled day.
  if (checkIn === null && checkOut === null) {
    base.status = countsAsHoliday ? "holiday" : "absent";
    return finish(base);
  }

  if (isHoliday) flags.push("worked_on_holiday");

  // 8. One punch missing.
  const missing: AttendanceDayStatus | null = checkIn === null ? "missing_checkin" : checkOut === null ? "missing_checkout" : null;
  if (missing && missingMode === "scheduled") {
    checkIn ??= schedule.start;
    checkOut ??= schedule.end;
    flags.push("filled_from_schedule");
  }

  base.checkIn = checkIn !== null && !absenceOnly ? new Date(checkIn) : null;
  base.checkOut = checkOut !== null && !absenceOnly ? new Date(checkOut) : null;

  const openAfterExit = missing === "missing_checkout" && !manualPunches && completed && missingMode === "pending";
  if (missing && missingMode !== "scheduled") {
    base.status = missing;
    if (missingMode === "pending") {
      flags.push("needs_explanation");
    } else {
      base.workUnits = roundTo(shift.workUnits * 0.5, policy.workUnitRoundingHundredths);
    }
    if (!openAfterExit) return finish(base);
  }

  const roundedIn = roundPunch(checkIn!, policy.roundingMinutes, "up");
  const roundedOut = roundPunch(checkOut ?? bounds.closedEnd!, policy.roundingMinutes, "down");
  if (absenceOnly) {
    workIntervals = [];
  } else if (workIntervals.length === 0 || (manual && (manual.checkIn !== undefined || manual.checkOut !== undefined))) {
    workIntervals = [{ start: roundedIn, end: roundedOut }];
  }
  // LV-17: company time out is added to the time present, personal time out is taken off it.
  if (absences.length > 0) {
    flags.push("absence");
    workIntervals = applyAbsenceWindows(workIntervals, counted, absences);
  }
  if (input.unconfirmedWork) workIntervals = subtractIntervals(workIntervals, [input.unconfirmedWork]);
  presence = workIntervals;

  // 5. Late arrival and early departure (fixed shifts only).
  if (shift.type === "fixed" && !absenceCreditOnly) {
    // Measure uncovered scheduled time once. Leave, absence and lunch can overlap.
    const exclusions = unionIntervals([
      ...(breakInterval ? [breakInterval] : []),
      ...absences,
      ...(leave && leave.paidUnits + leave.unpaidUnits > 0
        ? leave.windows.map(window => ({ start: window.start.getTime(), end: window.end.getTime() })) : [])
    ]);
    const uncovered = (start: number, end: number) => Math.max(0, end - start -
      exclusions.reduce((sum, window) => sum + overlap({ start, end }, window), 0));
    const lateMs = uncovered(schedule.start, Math.min(roundedIn, schedule.end));
    const earlyMs = openAfterExit ? 0 : uncovered(Math.max(roundedOut, schedule.start), schedule.end);
    measuredViolations = true;
    const count = policy.lateEarlyUnit === "second" ? Math.ceil : Math.floor;
    const late = count(lateMs / MINUTE);
    const early = count(earlyMs / MINUTE);
    lateRemainder = timingRemainder([lateMs]);
    earlyRemainder = timingRemainder([earlyMs]);
    base.lateMinutes = late <= policy.lateGraceMinutes ? 0 : policy.lateCountMode === "excess" ? late - policy.lateGraceMinutes : late;
    base.earlyMinutes = early <= policy.earlyGraceMinutes ? 0 : policy.lateCountMode === "excess" ? early - policy.earlyGraceMinutes : early;
  }

  // 6. Worked minutes inside the shift, minus the break; the rest is outside the shift.
  //    Night minutes (22:00–06:00) are the worked minutes inside the shift that fall at night.
  const breakTime = (interval: Interval) => (schedule.breakInterval ? overlap(interval, schedule.breakInterval) : 0);
  const nights = nightIntervals(schedule.startDate, policy.timezone);
  let worked = 0;
  let outside = 0;
  let night = 0;
  for (const interval of workIntervals) {
    const inShift = intersect(interval, shiftInterval);
    const insideMs = overlap(interval, shiftInterval);
    worked += insideMs - breakTime(inShift);
    outside += Math.max(0, interval.end - interval.start) - insideMs;
    for (const window of nights) {
      const atNight = intersect(inShift, window);
      night += overlap(inShift, window) - breakTime(atNight);
    }
  }
  base.workedMinutes = minutes(worked);
  base.nightMinutes = minutes(Math.max(0, night));
  base.outsideShiftMinutes = policy.outsideShiftMode === "record" ? minutes(outside) : 0;

  // 7. Work units.
  const fraction = shift.requiredMinutes > 0 ? Math.min(1, base.workedMinutes / shift.requiredMinutes) : 0;
  base.workUnits =
    policy.workUnitMode === "presence"
      ? shift.workUnits
      : roundTo(shift.workUnits * fraction, policy.workUnitRoundingHundredths);

  // Keep HR figures, segmented shifts, missions and explicit rounding policies authoritative.
  if (shift.type === "fixed" && shift.requiredMinutes > 0 && policy.workUnitMode === "actual"
      && policy.workUnitRoundingHundredths === 1 && !manual && !input.workRegime
      && !input.absences?.some(item => item.sourceKind === "mission")) {
    const taken = leave ? leave.paidUnits + leave.unpaidUnits : 0;
    const exactMinutes = Math.max(0, worked / MINUTE);
    const units = Math.min(shift.workUnits * exactMinutes / shift.requiredMinutes, Math.max(0, shift.workUnits - taken));
    base.templateActual = {
      minutes: exactMinutes, nightMinutes: Math.max(0, night / MINUTE), units,
      paidUnits: base.paidLeaveUnits + (leave?.paidUnits ?? 0)
    };
  }

  if (shift.type === "fixed" && !absenceOnly && !manualPunches) addAbsenceGaps(base, input.absences, punches, shiftInterval, breakInterval);
  base.status = lateEarlyStatus(base);
  if (missing) base.status = missing;

  return finish(base);
}

type Part = Interval & { workUnits: number };

// AT-30: the day of a shift made of parts. Late / early are measured at the first part's start and
// the last part's end, and at every part boundary when the mid-shift late / early setting is on.
function calculateParts(
  base: DayResult,
  parts: Part[],
  punches: number[],
  absences: AbsenceInterval[],
  counted: Interval[],
  absenceCreditOnly: boolean,
  startDate: string,
  policy: EnginePolicy,
  mid: MidShiftSettings | null,
  bounds: ReturnType<typeof punchBounds>,
  { punchDirections: directions, automaticRecords }: DayInput,
  waitingForExit: boolean
) {
  const flags = base.flags;
  const last = parts.length - 1;
  const partUnits = new Array<number | null>(parts.length).fill(null);
  let missing: AttendanceDayStatus | null = null;
  let intervals: Interval[] = [];

  base.checkIn = bounds.checkIn === null ? null : new Date(bounds.checkIn);
  base.checkOut = bounds.checkOut === null ? null : new Date(bounds.checkOut);

  if (automaticRecords) {
    // Automatic attendance covers each work segment, never the intervening
    // breaks. Only real presence can activate automatic mid-shift overtime.
    intervals = parts.map(({start, end}) => ({start, end}));
    if (mid?.overtimeMode === "auto" && !mid.punchRequired && automaticRecords.length > 1) {
      const times = automaticRecords.map(p => p.getTime()).sort((a,b) => a-b);
      const raw = punchBounds(times, directions);
      const spans = policy.punchPairing === "pairs" ? punchPairs(times, directions)
        : raw.checkIn !== null && raw.closedEnd !== null ? [{ start: raw.checkIn, end: raw.closedEnd }] : [];
      for (const span of spans) {
        for (let j = 1; j < parts.length; j++) {
          intervals.push(intersect(span, {start: parts[j-1].end, end: parts[j].start}));
        }
      }
    }
  } else if (mid?.punchRequired) {
    // Each punch goes to the part whose window holds it, the nearer one when windows overlap.
    const assigned = assignPunches(
      parts.map((part, index) => ({
        workDate: String(index),
        start: part.start,
        end: part.end,
        windowBeforeMinutes: index === 0 ? policy.punchWindowBeforeMinutes : mid.checkinWindowMinutes ?? policy.punchWindowBeforeMinutes,
        windowAfterMinutes: index === last ? policy.punchWindowAfterMinutes : mid.checkoutWindowMinutes ?? policy.punchWindowAfterMinutes
      })),
      punches.map((time) => new Date(time))
    );
    parts.forEach((part, index) => {
      const own = assigned.get(String(index))!.map((item) => item.getTime()).sort((a, b) => a - b);
      if (own.length === 0) return;
      const edge = punchBounds(own, directions, part);
      if (edge.checkIn !== null && edge.checkOut !== null) {
        intervals.push({ start: roundPunch(edge.checkIn, policy.roundingMinutes, "up"), end: roundPunch(edge.checkOut, policy.roundingMinutes, "down") });
        return;
      }
      const finalArrival = index === last && edge.checkIn !== null && directions?.get(own[own.length - 1]) === "in";
      const mode = finalArrival && waitingForExit ? "pending" : policy.missingPunchMode;
      if (mode === "scheduled") {
        intervals.push({
          start: edge.checkIn === null ? part.start : roundPunch(edge.checkIn, policy.roundingMinutes, "up"),
          end: edge.checkOut === null ? part.end : roundPunch(edge.checkOut, policy.roundingMinutes, "down")
        });
        if (!flags.includes("filled_from_schedule")) flags.push("filled_from_schedule");
        return;
      }
      missing ??= edge.checkIn !== null ? "missing_checkout" : "missing_checkin";
      if (!finalArrival && !flags.includes("missing_mid_punch")) flags.push("missing_mid_punch");
      if (edge.checkIn !== null && edge.closedEnd !== null && mode === "pending") {
        intervals.push({ start: roundPunch(edge.checkIn, policy.roundingMinutes, "up"), end: roundPunch(edge.closedEnd, policy.roundingMinutes, "down") });
        return;
      }
      partUnits[index] = mode === "pending" ? 0 : part.workUnits * 0.5;
    });
  } else if (bounds.checkIn !== null && bounds.closedEnd !== null) {
    if (bounds.checkOut === null) missing = "missing_checkout";
    if (policy.punchPairing === "pairs") {
      intervals = punchPairs(punches, directions);
      if (intervals.length * 2 !== punches.length) flags.push("unpaired_punch");
    } else {
      intervals = [{ start: roundPunch(bounds.checkIn, policy.roundingMinutes, "up"), end: roundPunch(bounds.closedEnd, policy.roundingMinutes, "down") }];
    }
  }
  if (missing && policy.missingPunchMode === "pending") flags.push("needs_explanation");

  if (absences.length > 0) {
    flags.push("absence");
    intervals = applyAbsenceWindows(intervals, counted, absences);
  }
  intervals = unionIntervals(intervals);

  const shiftInterval = { start: parts[0].start, end: parts[last].end };
  const nights = nightIntervals(startDate, policy.timezone);
  let worked = 0;
  let night = 0;
  let inShift = 0;
  let total = 0;
  for (const interval of intervals) {
    total += interval.end - interval.start;
    inShift += overlap(interval, shiftInterval);
    for (const part of parts) {
      const inside = intersect(interval, part);
      if (inside.end <= inside.start) continue;
      worked += inside.end - inside.start;
      for (const window of nights) night += overlap(inside, window);
    }
  }
  const gapWorked = minutes(inShift - worked);
  base.workedMinutes = minutes(worked);
  base.nightMinutes = minutes(night);
  const autoOvertime = mid?.overtimeMode === "auto";
  base.outsideShiftMinutes = policy.outsideShiftMode === "record" ? minutes(total - inShift) + (autoOvertime ? 0 : gapWorked) : 0;

  // Units part by part: what was worked of each part, or the whole part when presence counts.
  let units = 0;
  const lateAt: number[] = [];
  const earlyAt: number[] = [];
  parts.forEach((part, index) => {
    const pieces = intervals.map((interval) => intersect(interval, part)).filter((item) => item.end > item.start);
    const partWorked = pieces.reduce((sum, item) => sum + item.end - item.start, 0);
    if (partUnits[index] !== null) units += partUnits[index]!;
    else if (partWorked > 0) units += policy.workUnitMode === "presence" ? part.workUnits : part.workUnits * Math.min(1, partWorked / (part.end - part.start));
    if (pieces.length === 0 || absenceCreditOnly) return;
    lateAt[index] = pieces[0].start - part.start;
    if (index !== last || missing !== "missing_checkout") earlyAt[index] = part.end - pieces[pieces.length - 1].end;
  });
  base.workUnits = roundTo(units, policy.workUnitRoundingHundredths);

  // By minute, 08:00:59 is on time; by second, any second late counts as a minute.
  const lateMinutesOf = (ms: number) => (policy.lateEarlyUnit === "second" ? Math.ceil(ms / MINUTE) : Math.floor(ms / MINUTE));
  const counts = (index: number, edge: "late" | "early") => mid?.lateEarly || (edge === "late" ? index === 0 : index === last);
  const late = lateAt.reduce((sum, ms, index) => sum + (ms !== undefined && counts(index, "late") ? lateMinutesOf(Math.max(0, ms)) : 0), 0);
  const early = earlyAt.reduce((sum, ms, index) => sum + (ms !== undefined && counts(index, "early") ? Math.ceil(Math.max(0, ms) / MINUTE) : 0), 0);
  base.lateMinutes = late <= policy.lateGraceMinutes ? 0 : policy.lateCountMode === "excess" ? late - policy.lateGraceMinutes : late;
  base.earlyMinutes = early <= policy.earlyGraceMinutes ? 0 : policy.lateCountMode === "excess" ? early - policy.earlyGraceMinutes : early;
  if (absences.length > 0) forgiveInside(base, absences, { start: parts[0].end, end: parts[1].start });

  base.status = missing ?? (base.lateMinutes > 0 && base.earlyMinutes > 0 ? "late_and_early" : base.lateMinutes > 0 ? "late" : base.earlyMinutes > 0 ? "early_leave" : "on_time");
  // Punches that fall in no part's window: nothing worked.
  if (!missing && intervals.length === 0) base.status = "absent";
  return {
    extraOvertime: autoOvertime ? gapWorked : 0, intervals,
    lateRemainder: timingRemainder(lateAt.filter((_, i) => counts(i, "late"))),
    earlyRemainder: timingRemainder(earlyAt.filter((_, i) => counts(i, "early")))
  };
}

// AT-30 "Ca làm thêm": minutes present in the shift's fixed overtime windows, as Tính công (work)
// or Nghỉ bù (leave). Unless the shift counts them on its own date, minutes past the next midnight
// are handed to the next date.
function fixedOvertime(shift: EngineShift, startDate: string, presence: Interval[], policy: Pick<EnginePolicy, "timezone">) {
  if (!shift.overtime?.length || presence.length === 0) return null;
  const midnight = zonedInstant(addDays(startDate, 1), 0, policy.timezone);
  const totals = { work: 0, leave: 0, carryWork: 0, carryLeave: 0, total: 0, spans: [] as Interval[],carrySpans:[] as Interval[],leaveSpans:[] as Interval[],carryLeaveSpans:[] as Interval[] };
  const present = unionIntervals(presence);
  for (const span of shift.overtime) {
    const window = { start: zonedInstant(startDate, span.start, policy.timezone), end: zonedInstant(startDate, span.end, policy.timezone) };
    for (const interval of present) {
      const inside = intersect(interval, window);
      if (inside.end <= inside.start) continue;
      const later = shift.overtimeOnShiftDate ? 0 : overlap(inside, { start: midnight, end: Number.POSITIVE_INFINITY });
      const sameDay = minutes(inside.end - inside.start - later);
      const nextDay = minutes(later);
      if (span.mode === "leave") {
        totals.leave += sameDay;
        totals.carryLeave += nextDay;
        if(sameDay>0)totals.leaveSpans.push({start:inside.start,end:Math.min(inside.end,shift.overtimeOnShiftDate?inside.end:midnight)});
        if(nextDay>0)totals.carryLeaveSpans.push({start:Math.max(inside.start,midnight),end:inside.end});
      } else {
        totals.work += sameDay;
        totals.carryWork += nextDay;
        if (sameDay > 0) totals.spans.push({ start: inside.start, end: Math.min(inside.end, shift.overtimeOnShiftDate ? inside.end : midnight) });
        if (nextDay > 0) totals.carrySpans.push({start:Math.max(inside.start,midnight),end:inside.end});
      }
      totals.total += sameDay + nextDay;
    }
  }
  return totals.total > 0 ? totals : null;
}

// AT-59: 1Office reports overtime by day type and by night hours. The windows worked say how much
// was at night (22:00–06:00); minutes HR set by hand keep that shape, and with no window at all they
// count as day hours of the date's own type.
export function splitOvertime(result: DayResult, windows: Interval[], date: { holiday: boolean; rest: boolean }, timeZone: string) {
  const kind = date.holiday ? "holiday" : date.rest ? "rest" : "normal";
  const nights = nightIntervals(result.workDate, timeZone);
  let night = 0;
  let total = 0;
  for (const window of unionIntervals(windows.filter((window) => window.end > window.start))) {
    total += minutes(window.end - window.start);
    for (const span of nights) night += minutes(overlap(window, span));
  }
  const split = emptyOvertimeByKind();
  const overtime = result.overtimeMinutes;
  if (overtime > 0) {
    const atNight = total > 0 ? Math.round((night / total) * overtime) : 0;
    split[`${kind}Night`] = Math.min(overtime, atNight);
    split[`${kind}Day`] = overtime - split[`${kind}Night`];
  }
  result.overtimeByKind = split;
}

function applyWorkRegime(result: DayResult, allowance: WorkRegimeAllowance) {
  if (result.status !== "late" && result.status !== "early_leave" && result.status !== "late_and_early") return;
  const late = Math.min(result.lateMinutes, allowance.flexible ? allowance.total : allowance.late);
  const early = Math.min(result.earlyMinutes, allowance.flexible ? allowance.total - late : allowance.early);
  if (late + early === 0) return;
  result.lateMinutes -= late;
  result.earlyMinutes -= early;
  result.regimeMinutes=late+early;
  result.flags.push("work_regime");
  result.status = result.lateMinutes > 0 && result.earlyMinutes > 0 ? "late_and_early"
    : result.lateMinutes > 0 ? "late" : result.earlyMinutes > 0 ? "early_leave" : "on_time";
}

const WORKING_STATUSES = new Set<AttendanceDayStatus>(["on_time", "late", "early_leave", "late_and_early", "missing_checkin", "missing_checkout", "absent"]);

// 10b. Approved leave. A full day of leave replaces absence / missing punches / lateness with
// "leave"; part of a day forgives the late / early minutes that fall inside the leave. Worked units
// plus leave never exceed the shift.
function applyLeave(result: DayResult, leave: DayLeave | null, shift: EngineShift | null, policy: EnginePolicy, breakInterval: Interval | null, measuredViolations: boolean): DayResult {
  if (!leave || leave.paidUnits + leave.unpaidUnits <= 0) return result;
  if (!shift) {
    if (!leave.actualDay) return result;
    result.flags.push("leave");
    result.paidLeaveUnits = roundTo(result.paidLeaveUnits + leave.paidUnits, 1);
    result.status = "leave";
    return result;
  }
  const taken = leave.paidUnits + leave.unpaidUnits;
  result.flags.push("leave");
  result.paidLeaveUnits = roundTo(result.paidLeaveUnits + leave.paidUnits, 1);
  result.workUnits = Math.max(0, Math.min(result.workUnits, roundTo(shift.workUnits - taken, policy.workUnitRoundingHundredths)));
  if (!WORKING_STATUSES.has(result.status)) return result;

  if (taken >= shift.workUnits - 0.001) {
    result.status = "leave";
    result.lateMinutes = 0;
    result.earlyMinutes = 0;
    result.flags = result.flags.filter((flag) => flag !== "needs_explanation");
    return result;
  }

  if (!measuredViolations) forgiveInside(
    result,
    leave.windows.map((window) => ({ start: window.start.getTime(), end: window.end.getTime() })),
    breakInterval
  );
  if (["on_time", "late", "early_leave", "late_and_early"].includes(result.status)) {
    result.status =
      result.lateMinutes > 0 && result.earlyMinutes > 0 ? "late_and_early" : result.lateMinutes > 0 ? "late" : result.earlyMinutes > 0 ? "early_leave" : "on_time";
  }
  return result;
}

const lateEarlyStatus = ({ lateMinutes, earlyMinutes }: DayResult): AttendanceDayStatus =>
  lateMinutes > 0 && earlyMinutes > 0 ? "late_and_early" : lateMinutes > 0 ? "late" : earlyMinutes > 0 ? "early_leave" : "on_time";

function addAbsenceGaps(result: DayResult, absences: DayAbsence[] | undefined, punches: number[], shift: Interval, breakInterval: Interval | null) {
  const gap = absencePunchGaps(absences ?? [], punches, shift, breakInterval);
  result.lateMinutes += gap.late;
  result.earlyMinutes += gap.early;
}

// LV-40 "Tính đi muộn, về sớm theo giờ chấm công thật với đơn vắng mặt yêu cầu chốt": the punch out
// is the last one before the window ends, the punch in the first one after it starts. With one punch
// for both, a punch nearer the start is the punch out. Windows at either end of the shift are already
// measured by the day's own check-in and check-out; punches around lunch belong to lunch.
export function absencePunchGaps(absences: DayAbsence[], punches: number[], shift: Interval, breakInterval: Interval | null = null) {
  const gap = { late: 0, early: 0 };
  const inner = [...new Set(punches)].sort((a, b) => a - b);
  for (const absence of absences) {
    if (!absence.actualPunches) continue;
    const [start, end] = [absence.start.getTime(), absence.end.getTime()];
    if (start <= shift.start || end >= shift.end) continue;
    // The first and last punches of the day are the day's check-in and check-out.
    const own = inner.slice(1, -1).filter((time) => !breakInterval || (end <= breakInterval.start ? time < breakInterval.start : start < breakInterval.end || time > breakInterval.end));
    let out = own.filter((time) => time < end).at(-1);
    let back = own.find((time) => time > start);
    if (out !== undefined && out === back) {
      const before = own.filter((time) => time < out!).at(-1);
      const after = own.find((time) => time > back!);
      if (before !== undefined && before >= shift.start) out = before;
      else if (after !== undefined) back = after;
      else if (out - start <= end - out) back = undefined;
      else out = undefined;
    }
    if (out !== undefined && out < start) gap.early += Math.ceil((start - out) / MINUTE);
    if (back !== undefined && back > end) gap.late += Math.floor((back - end) / MINUTE);
  }
  return gap;
}

// Takes off the late / early minutes that fall inside approved windows (leave, time out). The break
// next to a window is not lateness either (a half day off, then the afternoon worked).
function forgiveInside(result: DayResult, windows: Interval[], breakInterval: Interval | null) {
  if (windows.length === 0) return;
  const forgiven = breakInterval ? [...windows, breakInterval] : windows;
  const inside = (start: number, end: number) => unionIntervals(forgiven).reduce((sum, window) => sum + overlap({ start, end }, window), 0);
  if (result.scheduledStart && result.lateMinutes > 0) {
    const start = result.scheduledStart.getTime();
    result.lateMinutes = Math.max(0, result.lateMinutes - minutes(inside(start, start + result.lateMinutes * MINUTE)));
  }
  if (result.scheduledEnd && result.earlyMinutes > 0) {
    const end = result.scheduledEnd.getTime();
    result.earlyMinutes = Math.max(0, result.earlyMinutes - minutes(inside(end - result.earlyMinutes * MINUTE, end)));
  }
}

// 11. HR's figures win over the computed ones; the day is flagged so reports can show it.
function applyManual(result: DayResult, manual: ManualOverride | null): DayResult {
  if (!manual) return result;

  result.flags.push("adjusted");
  // HR may set any figure to the hundredth, whatever the policy's rounding step.
  if (manual.workUnits !== undefined && manual.workUnits !== null) result.workUnits = roundTo(manual.workUnits, 1);
  if (manual.status) result.status = manual.status;
  if (manual.overtimeMinutes !== undefined && manual.overtimeMinutes !== null) result.overtimeMinutes = Math.max(0, Math.round(manual.overtimeMinutes));
  if (manual.workedMinutes !== undefined && manual.workedMinutes !== null) result.workedMinutes = Math.max(0, Math.round(manual.workedMinutes));
  if (manual.lateMinutes !== undefined && manual.lateMinutes !== null) result.lateMinutes = Math.max(0, Math.round(manual.lateMinutes));
  if (manual.earlyMinutes !== undefined && manual.earlyMinutes !== null) result.earlyMinutes = Math.max(0, Math.round(manual.earlyMinutes));
  return result;
}
