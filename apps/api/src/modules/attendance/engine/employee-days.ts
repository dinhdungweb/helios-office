import { combinedShiftStatus } from "./shift-summary";
import type { PlanDay } from "../../shifts/assignment-plan";
import type { AttendancePolicy, HolidayType, Shift } from "@prisma/client";
import { overtimeSpans, readOvertimeSegments, readSegments, requiredMinutesFor, resolveShiftRules, segmentSpans } from "../../shifts/shift-rules";
import { datesBetween, resolveDayShift } from "../../shifts/shift-resolver";
import { assignPunches, subtractIntervals, calculateDay, emptyOvertimeByKind, OVERTIME_KINDS, scheduleFor, type DayAbsence, type DayLeave, type DayResult, type EnginePolicy, type EngineShift, type ManualOverride, type WorkRegimeAllowance } from "./attendance-engine";
import { addDays, localDate, zonedInstant } from "./zoned-time";
import {templateWorkedCalendarHours} from "../attendance-template-work-hours";

// One employee over a range of work dates: resolves each date's shift, splits the punches between
// neighbouring shifts (a night shift's checkout belongs to the day before), then runs the engine.
// Pure; AttendanceCalculationService loads the inputs and stores the results.

export type CalcPolicy = Pick<
  AttendancePolicy,
  | "timezone"
  | "workWeekdays"
  | "defaultShiftId"
  | "lateGraceMinutes"
  | "earlyGraceMinutes"
  | "lateCountMode"
  | "missingPunchMode"
  | "punchWindowBeforeMinutes"
  | "punchWindowAfterMinutes"
  | "roundingMinutes"
  | "punchPairing"
  | "overnightAttribution"
  | "workUnitMode"
  | "workUnitRoundingHundredths"
  | "outsideShiftMode"
  | "holidayPaid"
  | "lateEarlyUnit"
  | "overnightSplit"
  | "continuousShiftMaxDays"
  | "shiftGapExemptMinutes"
  | "outsidePunchGaps"
  | "unpaidLeaveCancelsHoliday"
>;

export type CalcShift = Pick<
  Shift,
  | "id"
  | "code"
  | "type"
  | "startMinute"
  | "endMinute"
  | "breakStartMinute"
  | "breakEndMinute"
  | "requiredMinutes"
  | "lateGraceMinutes"
  | "earlyGraceMinutes"
  | "lateCountMode"
  | "missingPunchMode"
  | "punchWindowBeforeMinutes"
  | "punchWindowAfterMinutes"
  | "autoDetect"
  | "applyDepartmentIds"
  | "applyPositionIds"
> & {
  workUnits: number;
  applyJobTitleIds?: string[];
  automationTargets?: string[];
  flexMode?: string;
  flexBeforeMinutes?: number;
  flexAfterMinutes?: number;
  flexAfterLeave?: boolean;
  autoOnHoliday?: boolean;
  timeChangeLeave?: boolean;
  autoAttendance?: boolean;
  autoCheckoutPositionIds?: string[];
  autoCheckoutLevelIds?: string[];
  // AT-30: multi-segment shifts and mid-shift settings (optional so older callers need not set them).
  segments?: unknown;
  midShiftPunchRequired?: boolean;
  midShiftOvertimeMode?: string;
  midShiftLateEarly?: boolean;
  midShiftCheckoutWindowMinutes?: number | null;
  midShiftCheckinWindowMinutes?: number | null;
  overtimeSegments?: unknown;
  overtimeOnShiftDate?: boolean | null;
};

export type EmployeeDaysInput = {
  from: string;
  to: string;
  policy: CalcPolicy;
  shifts: Map<string, CalcShift>;
  holidays: Map<string, { type: HolidayType; paid: boolean }>;
  // Dates with an assignment; shiftId null = assigned a day off.
  assignments: Map<string, string | null>;
  planned?: Map<string, PlanDay>;
  automaticAttendanceDates?: ReadonlySet<string>;
  now?: number;
  departmentDefaultShiftId: string | null;
  // AT-29: who the person is, for shifts detected from punches.
  departmentId?: string | null;
  positionId?: string | null;
  jobLevelId?: string | null;
  jobTitleId?: string | null;
  employment: { startDate: string | null; endDate: string | null };
  punches: Date[];
  // AT-51: the Vào / Ra label of a punch (by its time), from the punch classification or the machine type.
  punchDirections?: ReadonlyMap<number, "in" | "out">;
  manual: Map<string, ManualOverride>;
  // AT-22: approved leave by date.
  leave?: Map<string, DayLeave>;
  // AT-22 for the other request types: approved time out, overtime minutes, and the check-in /
  // check-out times of approved explanations (LV-20), which count as punches of that work date.
  absences?: Map<string, DayAbsence[]>;
  overtime?: Map<string, number>;
  // AT-59: the approved overtime windows of each date, for the day / night split.
  overtimeWindows?: Map<string, Array<{ start: Date; end: Date }>>;
  requestCompensatoryWindows?: Map<string, Array<{ start: Date; end: Date }>>;
  workRegimes?: Map<string, WorkRegimeAllowance>;
  explanations?: Map<string, Date[]>;
  // Only actual approved corrections, excluding overtime and directionless punches.
  explanationCheckins?: ReadonlySet<number>;
  explanationCheckouts?: ReadonlySet<number>;
  // LV-22: approved business trip days. A null start / end means from the shift's start / to its
  // end, so a whole day follows the shift worked that day.
  businessTrips?: Map<string, Array<{ start: Date | null; end: Date | null; requiresPunches?: boolean; sourceRequestId?: string }>>;
};

export type TemplateShiftSource={mode:CalcPolicy["overnightSplit"];original:Pick<DayResult,"workedMinutes"|"workUnits"|"nightMinutes"|"missionCredits"|"templateActual">};
export type EmployeeDay = { workDate: string; result: DayResult | null; shiftCode: string | null; holidayType: HolidayType | null; punchCount: number; policy: EnginePolicy | null; shiftParts?: Array<{shiftId:string;unpaidAbsenceMinutes?:number;workedMinutes:number;workUnits:number;paidLeaveUnits:number;lateMinutes:number;earlyMinutes:number;lateSeconds?:number;earlySeconds?:number;status:string;outsideMinutes?:number;regimeMinutes?:number;breakWorkedMinutes?:number;nightMinutes?:number;checkIn?:string|null;checkOut?:string|null;scheduledStart?:string|null;scheduledEnd?:string|null;flags?:string[];templateWorkSpans?:DayResult["templateWorkSpans"];templateShiftSource?:TemplateShiftSource|null;templateShiftCarry?:DayResult["templateShiftCarry"];missionCredits?:import("./attendance-engine").MissionCredit[]|null}> };

export function enginePolicyFor(policy: CalcPolicy, shift: CalcShift | null): EnginePolicy {
  return {
    timezone: policy.timezone,
    ...resolveShiftRules(policy, shift ?? {}),
    roundingMinutes: policy.roundingMinutes,
    punchPairing: policy.punchPairing,
    overnightAttribution: policy.overnightAttribution,
    workUnitMode: policy.workUnitMode,
    workUnitRoundingHundredths: policy.workUnitRoundingHundredths,
    outsideShiftMode: policy.outsideShiftMode,
    holidayPaid: policy.holidayPaid,
    lateEarlyUnit: policy.lateEarlyUnit === "second" ? "second" : "minute",
    unpaidLeaveCancelsHoliday: policy.unpaidLeaveCancelsHoliday
  };
}

// How many days around a date its result may depend on (AT-28): a run of consecutive shift days
// reaches N − 1 days, and splitting overnight hours reaches the next day. Recalculations widen
// their range by this much, and load this much more as context.
export function dependencyReach(policy: Pick<CalcPolicy, "overnightSplit" | "continuousShiftMaxDays">) {
  const run = Number.isInteger(policy.continuousShiftMaxDays) ? Math.min(30, Math.max(0, policy.continuousShiftMaxDays - 1)) : 0;
  return run + (policy.overnightSplit === "split" || policy.overnightSplit === "split_full" ? 1 : 0);
}

export function engineShiftFor(shift: CalcShift): EngineShift {
  return {
    id: shift.id,
    type: shift.type,
    startMinute: shift.startMinute,
    endMinute: shift.endMinute,
    breakStartMinute: shift.breakStartMinute,
    breakEndMinute: shift.breakEndMinute,
    requiredMinutes: requiredMinutesFor(shift),
    workUnits: shift.workUnits,
    ...shiftParts(shift),
    ...(shift.type === "fixed" && readOvertimeSegments(shift.overtimeSegments).length
      ? { overtime: overtimeSpans(readOvertimeSegments(shift.overtimeSegments)), overtimeOnShiftDate: shift.overtimeOnShiftDate === true }
      : {})
  };
}

// AT-30: the day's punch collection reaches the shift's fixed overtime windows too.
function collectionSpan(date: string, shift: EngineShift, policy: EnginePolicy) {
  const schedule = scheduleFor(date, shift, policy);
  if (!shift.overtime?.length) return { start: schedule.start, end: schedule.end };
  const instants = shift.overtime.flatMap((span) => [zonedInstant(schedule.startDate, span.start, policy.timezone), zonedInstant(schedule.startDate, span.end, policy.timezone)]);
  return { start: Math.min(schedule.start, ...instants), end: Math.max(schedule.end, ...instants) };
}

// AT-30: the parts of a multi-segment shift; a break shift is cut in two at its break (units by
// length) only when a mid-shift setting is on, so ordinary shifts keep the plain calculation.
function shiftParts(shift: CalcShift): Pick<EngineShift, "parts" | "midShift"> {
  const overtimeMode = shift.midShiftOvertimeMode === "auto" || shift.midShiftOvertimeMode === "request" ? shift.midShiftOvertimeMode : "reject";
  const midShift = {
    punchRequired: shift.midShiftPunchRequired === true,
    overtimeMode,
    lateEarly: shift.midShiftLateEarly === true,
    checkoutWindowMinutes: shift.midShiftCheckoutWindowMinutes ?? null,
    checkinWindowMinutes: shift.midShiftCheckinWindowMinutes ?? null
  } as const;
  const segments = readSegments(shift.segments);
  if (segments) return { parts: segmentSpans(segments), midShift };
  const active = midShift.punchRequired || midShift.lateEarly || overtimeMode === "auto";
  if (shift.type !== "fixed" || !active || shift.breakStartMinute === null || shift.breakEndMinute === null) return {};
  const length = (shift.endMinute - shift.startMinute + 1440) % 1440 || 1440;
  const breakStart = (shift.breakStartMinute - shift.startMinute + 1440) % 1440;
  const breakEnd = (shift.breakEndMinute - shift.startMinute + 1440) % 1440;
  if (!(breakStart > 0 && breakEnd > breakStart && breakEnd < length)) return {};
  const firstUnits = Math.round((shift.workUnits * breakStart / (breakStart + length - breakEnd)) * 100) / 100;
  return {
    parts: [
      { start: 0, end: breakStart, workUnits: firstUnits },
      { start: breakEnd, end: length, workUnits: Math.round((shift.workUnits - firstUnits) * 100) / 100 }
    ],
    midShift
  };
}

// Trial's sliding start is distinct from a flexible-hours quota. Assign punches
// on the original schedule first, so sliding one day cannot take a neighbour's log.
function slideSchedule(date: string, source: CalcShift, policy: EnginePolicy, first: Date | undefined, leave?: DayLeave) {
  const base = engineShiftFor(source);
  if (!first || source.type !== "fixed" || !["shift","with_break"].includes(source.flexMode ?? "") || readSegments(source.segments)) return base;
  const schedule = scheduleFor(date, base, policy);
  const gap = schedule.breakInterval;
  const morning = leave?.windows.some(w => w.start.getTime() <= schedule.start && w.end.getTime() >= (gap?.start ?? (schedule.start + schedule.end) / 2));
  if (morning && (!source.flexAfterLeave || !leave || leave.paidUnits + leave.unpaidUnits >= source.workUnits)) return base;
  const anchor = morning ? gap?.end ?? (schedule.start + schedule.end) / 2 : schedule.start;
  const offset = Math.trunc((first.getTime() - anchor) / 60000);
  const offsetMinutes = Math.max(-(source.flexBeforeMinutes ?? 0), Math.min(source.flexAfterMinutes ?? 0, offset));
  if (!offsetMinutes) return base;
  const keepBreakClock = !morning && source.flexMode === "shift";
  if (gap && keepBreakClock && (schedule.start + offsetMinutes * 60000 >= gap.start || schedule.end + offsetMinutes * 60000 <= gap.end)) return base;
  const parts = base.parts?.map((part,index) => keepBreakClock
    ? { ...part, ...(index === 0 ? {end:part.end-offsetMinutes} : {start:part.start-offsetMinutes}) }
    : part);
  return {...base, parts, offsetMinutes, keepBreakClock};
}

function inAutomationScope(shift: CalcShift, person: EmployeeDaysInput) {
  const ids = shift.automationTargets;
  return !ids?.length || ids.some(id =>
    (person.departmentId && id === "@department:"+person.departmentId) ||
    (person.positionId && id === "@position:"+person.positionId) ||
    (person.jobTitleId && id === "@jobTitle:"+person.jobTitleId) ||
    (person.jobLevelId && id === "@level:"+person.jobLevelId));
}

// Trial 553: a continuous absence with a punch-required paid interval
// between two unpaid intervals is not interrupted by the shift's outer pair.
// Keep the approved paid classification intact for MEETINGS and OFF_TIME.
function attendanceWindows(windows: DayAbsence[], punches: Date[]) {
  if (windows.length < 3 || punches.length !== 2) return windows;
  const unpaid = windows.filter(w => !w.counted);
  return windows.map(w => {
    if (!w.counted || !w.requiresPunches || w.start <= punches[0] || w.end >= punches[1]) return w;
    const enclosed = unpaid.some(u => +u.end === +w.start) && unpaid.some(u => +u.start === +w.end);
    return enclosed ? { ...w, counted: false } : w;
  });
}

// Trial 552, request 341: when unpaid time starts as lunch ends, the
// outer pair covers the afternoon. An inner Out closes the morning.
// This gap is not requested time off and must not change OFF_TIME.
function unconfirmedMorning(
  windows: DayAbsence[], schedule: ReturnType<typeof scheduleFor>,
  punches: Date[], directions: EmployeeDaysInput["punchDirections"]
) {
  const absence = windows[0];
  const pause = schedule.breakInterval;
  if (windows.length !== 1 || !pause || !absence.requiresPunches || absence.counted ||
      absence.actualPunches || +absence.start !== pause.end || +absence.end <= pause.end ||
      +absence.end >= schedule.end || punches.length < 2) return;
  const first = +punches[0], last = +punches[punches.length - 1];
  if (first >= pause.start || last <= +absence.end) return;

  let endOfWork = schedule.start;
  for (const punch of punches) {
    const time = +punch;
    if (time <= first || time >= last) continue;
    const direction = directions?.get(time);
    // A device with no direction cannot establish that an inner Out is missing.
    if (!direction) return;
    if (direction === "out") endOfWork = Math.max(endOfWork, time);
  }
  if (endOfWork < pause.start) return { start: endOfWork, end: pause.start };
}

function unpaidWindowMinutes(windows: DayAbsence[], schedule: ReturnType<typeof scheduleFor>) {
  const intervals = windows.filter(w => !w.counted).map(w => ({
    start: Math.max(+w.start, schedule.start), end: Math.min(+w.end, schedule.end),
  }));
  const spans = subtractIntervals(intervals, schedule.breakInterval ? [schedule.breakInterval] : []);
  return spans.reduce((sum, span) => sum + (span.end - span.start) / 60000, 0);
}

// A paid request can cross more than one shift, a break or midnight. Use the
// actual resolved schedules (including flexible offsets) before attributing OT
// to its existing work date. Do not change compensatory leave or HR totals.
function restrictPaidOvertime(days: Array<Pick<PlannedDay, "date" | "shift" | "input">>) {
  if (!days.some(day => day.input.overtimeWindows?.length)) return;
  const excluded = days.flatMap(({date, shift, input}) => {
    const effective = input.shift;
    if (!shift || effective?.type !== "fixed") return [];
    const {start, end, breakInterval} = scheduleFor(date, effective, input.policy);
    // Only the request setting admits paid requests in a break. In auto
    // mode calculateParts already measures the gap from actual punches.
    if (shift.midShiftOvertimeMode !== "request") return [{start, end}];
    if (effective.parts?.length) return effective.parts.map(part => ({
      start: start + part.start * 60000, end: start + part.end * 60000
    }));
    return subtractIntervals([{start, end}], breakInterval ? [breakInterval] : []);
  });
  // A fixed overtime extension is paid only for actual presence. Its configured
  // bounds alone cannot cancel a no-punch request. Resolve these rare shifts
  // without requests first, including credit carried across midnight.
  for (const {input} of days) {
    if (!input.shift?.overtime?.length) continue;
    const fixed = calculateDay({
      ...input, overtimeMinutes: 0, overtimeWindows: [],
      manual: input.manual ? {...input.manual, overtimeMinutes: undefined} : null
    });
    for (const span of [...(fixed?.overtimeSpans ?? []), ...(fixed?.carryOvertimeSpans ?? [])]) {
      excluded.push({start: Date.parse(span.start), end: Date.parse(span.end)});
    }
  }
  for (const {input} of days) {
    const windows = input.overtimeWindows;
    if (!windows?.length) continue;
    const paid = subtractIntervals(windows.map(w => ({start: +w.start, end: +w.end})), excluded);
    input.overtimeWindows = paid.map(span => ({start: new Date(span.start), end: new Date(span.end)}));
    input.overtimeMinutes = paid.reduce((sum, span) => sum + Math.round((span.end - span.start) / 60000), 0);
  }
}

export function calculateEmployeeDays(input: EmployeeDaysInput): EmployeeDay[] {
  const { policy } = input;
  // Days either side are computed as context: punches near midnight, runs of shift days and
  // split overnight hours may cross the edge of the range. Only from..to are returned.
  const context = 1 + 2 * dependencyReach(policy);
  const dates = datesBetween(addDays(input.from, -context), addDays(input.to, context));

  const detectable = [...input.shifts.values()].filter(
    (shift) =>
      shift.autoDetect && inAutomationScope(shift,input) &&
      (!shift.applyJobTitleIds?.length || (input.jobTitleId != null && shift.applyJobTitleIds.includes(input.jobTitleId))) &&
      (shift.applyDepartmentIds.length === 0 || (input.departmentId != null && shift.applyDepartmentIds.includes(input.departmentId))) &&
      (shift.applyPositionIds.length === 0 || (input.positionId != null && shift.applyPositionIds.includes(input.positionId)))
  );
  const plan = dates.flatMap((date) => {
    const planned = input.planned?.get(date);
    const holiday = input.holidays.get(date) ?? null;
    const resolved = resolveDayShift({
      date,
      assignment: planned ? (planned.kind === "auto" ? undefined : { shiftId: planned.shiftIds[0] ?? null }) : input.assignments.has(date) ? { shiftId: input.assignments.get(date)! } : undefined,
      departmentDefaultShiftId: input.departmentDefaultShiftId,
      companyDefaultShiftId: policy.defaultShiftId,
      workWeekdays: policy.workWeekdays,
      holiday
    });
    // An archived or deleted shift still on the schedule counts as no shift.
    let shift = resolved.shiftId ? input.shifts.get(resolved.shiftId) ?? null : null;
    let autoDetected = false;
    // AT-29: without an assignment (and outside holidays) the punches may pick a detected shift.
    const offForHoliday = holiday !== null && holiday.type !== "compensatory_workday";
    if (detectable.length > 0 && (planned?.kind === "auto" || (!planned && !input.assignments.has(date))) && !offForHoliday) {
      const picked = detectShift(date, shift ? [shift, ...detectable.filter((item) => item.id !== shift!.id)] : detectable, input.punches, policy);
      if (picked && picked.id !== shift?.id) {
        shift = picked;
        autoDetected = true;
      }
    }
    const selected = planned?.kind === "shifts" ? planned.shiftIds.flatMap(id => { const item = input.shifts.get(id); return item ? [item] : []; }) : shift ? [shift] : [];
    const totalUnits = selected.reduce((sum, item) => sum + item.workUnits, 0);
    return (selected.length ? selected : [null]).map((item, index) => ({ date, key: `${date}:${index}`, holiday, shift: item, autoDetected, autoAttendance: Boolean(planned?.autoAttendance || (item && ((item.autoAttendance && inAutomationScope(item,input) && (!offForHoliday || item.autoOnHoliday)) || (!offForHoliday && input.automaticAttendanceDates?.has(date))))), multiple: selected.length > 1, fraction: totalUnits && item ? item.workUnits / totalUnits : 1, first: index === 0, enginePolicy: enginePolicyFor(policy, item) }));
  });

  const scheduled = plan
    .filter((day) => day.shift)
    .map((day) => {
      const schedule = collectionSpan(day.date, engineShiftFor(day.shift!), day.enginePolicy);
      return {
        workDate: day.key,
        start: schedule.start,
        end: schedule.end,
        windowBeforeMinutes: Math.max(day.enginePolicy.punchWindowBeforeMinutes, day.shift?.flexBeforeMinutes ?? 0),
        windowAfterMinutes: Math.max(day.enginePolicy.punchWindowAfterMinutes, day.shift?.flexAfterMinutes ?? 0)
      };
    });
  const assigned = assignPunches(scheduled, input.punches);
  const used = new Set([...assigned.values()].flat().map((punch) => punch.getTime()));

  // Punches outside every shift's window stay on their own calendar date when that date has no
  // shift (work on a day off); on a shift day they fall outside the window and are not counted.
  const free = new Map<string, Date[]>();
  for (const punch of input.punches) {
    if (used.has(punch.getTime())) continue;
    const date = localDate(punch.getTime(), policy.timezone);
    free.set(date, [...(free.get(date) ?? []), punch]);
  }

  // Corrections belong to the declared work date, including overnight exits.
  // On split days assign each correction once, by the same windows as raw logs.
  const shiftExplanations = new Map<string, Date[]>();
  for (const [date, corrections] of input.explanations ?? []) {
    const windows = scheduled.filter(window => window.workDate.startsWith(date + ":"));
    if (windows.length < 2) continue;
    for (const [key, punches] of assignPunches(windows, corrections)) {
      shiftExplanations.set(key, punches);
    }
  }

  const prepared = plan.map((day) => {
    // Trial 553: an employee's automatic schedule supplies the shift endpoints even
    // with punch-required absence windows. calculateDay still subtracts unpaid time.
    const tripRequiresPunches = input.businessTrips?.get(day.date)?.some(trip => trip.requiresPunches);
    const absenceRequiresPunches = input.absences?.get(day.date)?.some(absence => absence.requiresPunches);
    const automaticAttendance = day.autoAttendance && !tripRequiresPunches
      && (!absenceRequiresPunches || input.automaticAttendanceDates?.has(day.date) === true);
    const explained = shiftExplanations.get(day.key) ?? input.explanations?.get(day.date) ?? [];
    let recorded = day.shift ? assigned.get(day.key) ?? [] : free.get(day.date) ?? [];
    let rawRecorded = recorded;
    let autoCheckout = false;
    let automaticRecords: Date[] | undefined;
    let effective = day.shift ? engineShiftFor(day.shift) : null;
    let leave = input.leave?.get(day.date);
    if (day.shift) {
      const original = scheduleFor(day.date, engineShiftFor(day.shift), day.enginePolicy);
      // A shared endpoint can be the checkout of one shift and the checkin of the next.
      const endpoints = plan.filter(other => other.date === day.date && other.key !== day.key && other.shift).flatMap(other => {
        const adjacent = scheduleFor(other.date, engineShiftFor(other.shift!), other.enginePolicy);
        return adjacent.end === original.start ? [original.start] : adjacent.start === original.end ? [original.end] : [];
      });
      recorded = [...new Map([...recorded, ...input.punches.filter(p => endpoints.includes(p.getTime()))].map(p => [p.getTime(), p])).values()].sort((a,b) => a.getTime() - b.getTime());
      // Only a directionless punch can serve both adjacent shifts.
      if (endpoints.length && input.punchDirections) {
        recorded = recorded.filter(punch => !endpoints.includes(+punch) ||
          input.punchDirections?.get(+punch) !== (+punch === original.start ? "out" : "in"));
      }
      rawRecorded = recorded;
      if (!automaticAttendance && !input.manual.has(day.date)) {
        const first = [...recorded,...explained].sort((a,b)=>a.getTime()-b.getTime())[0];
        if (first && input.punchDirections?.get(first.getTime()) !== "out") {
          effective = slideSchedule(day.date,day.shift,day.enginePolicy,first,leave);
          if (effective.offsetMinutes && leave && (day.shift.timeChangeLeave || day.shift.flexAfterLeave)) {
            const delta = effective.offsetMinutes * 60000;
            leave = {...leave,windows:leave.windows.map(w => {
              const morning = w.start.getTime() <= original.start && w.end.getTime() >= (original.breakInterval?.start ?? (original.start + original.end) / 2);
              return day.shift!.timeChangeLeave || (morning && day.shift!.flexAfterLeave)
                ? {start:new Date(w.start.getTime()+delta),end:new Date(w.end.getTime()+delta)} : w;
            })};
          }
        }
      }
      const own = scheduleFor(day.date,effective!,day.enginePolicy);
      if (automaticAttendance && own.end <= (input.now ?? Number.POSITIVE_INFINITY)) {
        automaticRecords = rawRecorded;
        recorded = [new Date(own.start), new Date(own.end)];
      }
      // Trial 1097 keeps the raw directions and count, but calculates a
      // first/last shift through its scheduled end even after an early Out.
      const positions = day.shift.autoCheckoutPositionIds ?? [];
      const levels = day.shift.autoCheckoutLevelIds ?? [];
      const checkoutApplies = inAutomationScope(day.shift,input) && (positions.length > 0 || levels.length > 0)
        && (!positions.length || (input.positionId != null && positions.includes(input.positionId)))
        && (!levels.length || (input.jobLevelId != null && levels.includes(input.jobLevelId)));
      const unlabelledPair = recorded.length === 2 &&
        recorded.every(punch => !input.punchDirections?.has(punch.getTime()));
      const orderedPunches = day.enginePolicy.punchPairing === "first_last" &&
        recorded.every((punch, index) =>
          input.punchDirections?.get(punch.getTime()) === (index % 2 ? "out" : "in"));
      const directedPairs = orderedPunches && recorded.length >= 2 && recorded.length % 2 === 0;
      const earlyExit = (unlabelledPair || directedPairs) && recorded[recorded.length - 1].getTime() < own.end;
      // Trial 323: an approved Out can complete a pair or follow a real Out.
      // Never treat the correction as a second punch if it is the only exit.
      const approvedExit = orderedPunches && explained.length === 1 &&
        input.explanationCheckouts?.has(+explained[0]) &&
        +explained[0] >= own.start && +explained[0] < own.end &&
        (!recorded.length || +recorded[recorded.length - 1] <= +explained[0]);
      const recordedExit = !explained.length && (recorded.length === 1 || earlyExit) &&
        recorded[0].getTime() < own.end && input.punchDirections?.get(+recorded[0]) !== "out";
      if (!automaticAttendance && checkoutApplies
        && !day.shift.midShiftPunchRequired && !tripRequiresPunches && !absenceRequiresPunches
        && !input.manual.has(day.date) && (recordedExit || approvedExit)
        && own.end <= (input.now ?? Date.now())) {
        recorded = recorded.length ? [recorded[0], new Date(own.end)] : [new Date(own.end)];
        autoCheckout = true;
      }
    }
    const actualPunchCount = new Set([...rawRecorded, ...explained].map(p => p.getTime()));
    const punches = !autoCheckout && explained.length > 0 ? [...recorded, ...explained].sort((a, b) => a.getTime() - b.getTime()) : recorded;
    // A business trip is time out on company business covering (part of) the shift.
    const trips = day.shift ? input.businessTrips?.get(day.date) ?? [] : [];
    const tripWindows = trips.map((trip) => {
      const schedule = scheduleFor(day.date, effective!, day.enginePolicy);
      return { start: trip.start ?? new Date(schedule.start), end: trip.end ?? new Date(schedule.end), counted: true, sourceKind:"mission" as const, ...(trip.sourceRequestId ? {sourceRequestId:trip.sourceRequestId} : {}), ...(trip.requiresPunches ? {requiresPunches:true} : {}) };
    });
    const approved = input.absences?.get(day.date) ?? [];
    const singleRecordedShift = !automaticAttendance && !autoCheckout && !day.multiple && !explained.length &&
      !tripWindows.length && !leave && !input.manual.has(day.date) && effective && !effective.parts?.length;
    const windows = singleRecordedShift ? attendanceWindows(approved, rawRecorded) : approved;
    const absenceSchedule = approved.length && effective && !effective.parts?.length
      ? scheduleFor(day.date, effective, day.enginePolicy) : undefined;
    const unpaidAbsenceMinutes = absenceSchedule ? unpaidWindowMinutes(approved, absenceSchedule) : undefined;
    const unconfirmedWork = singleRecordedShift && absenceSchedule && effective?.type === "fixed" &&
      effective.endMinute > effective.startMinute && day.enginePolicy.punchPairing === "first_last"
      ? unconfirmedMorning(approved, absenceSchedule, rawRecorded, input.punchDirections) : undefined;
    // LV-20: keep the declared edge even for a lone afternoon In or morning Out.
    // Never relabel an actual punch at the same instant, or an automatic endpoint.
    let punchDirections = autoCheckout ? undefined : input.punchDirections;
    if (!autoCheckout && explained.length) {
      const directions = new Map<number, "in" | "out">();
      for (const punch of punches) {
        const time = punch.getTime();
        const direction = input.punchDirections?.get(time) ??
          (input.explanationCheckins?.has(time) ? "in" : input.explanationCheckouts?.has(time) ? "out" : undefined);
        if (direction) directions.set(time, direction);
      }
      punchDirections = directions;
    }
    const input_ = {
      workDate: day.date,
      shift: effective,
      holiday: day.holiday,
      punches, automaticRecords, unconfirmedWork,
      punchDirections,
      now: input.now,
      policy: day.enginePolicy,
      employment: input.employment,
      manual: day.multiple && input.manual.has(day.date) ? { ...input.manual.get(day.date), workUnits: undefined, status: undefined, overtimeMinutes: undefined, workedMinutes: undefined, lateMinutes: undefined, earlyMinutes: undefined } : input.manual.get(day.date) ?? null,
      leave: leave ? { ...leave, paidUnits: leave.paidUnits * day.fraction, unpaidUnits: leave.unpaidUnits * day.fraction } : null,
      absences: [...windows, ...tripWindows],
      workRegime: input.workRegimes?.get(day.date),
      overtimeMinutes: day.first ? input.overtime?.get(day.date) ?? 0 : 0,
      overtimeWindows: day.first ? input.overtimeWindows?.get(day.date) ?? [] : [],
      requestCompensatoryWindows: day.first ? input.requestCompensatoryWindows?.get(day.date) ?? [] : []
    };
    // AT-51: time out inside the shift, from each Ra punch to the next Vào punch.
    const outsideMinutes = policy.outsidePunchGaps && day.shift && !automaticAttendance
      ? outsidePunchMinutes(rawRecorded, input.punchDirections, scheduleFor(day.date, effective!, day.enginePolicy))
      : 0;
    return { ...day, input: input_, punches, actualPunchCount, outsideMinutes, unpaidAbsenceMinutes,
      autoCheckout, explained: explained.length > 0, businessTrip: tripWindows.length > 0 };
  });

  restrictPaidOvertime(prepared);
  const days = prepared.map(day => {
    const result = calculateDay(day.input);
    if (result && day.input.automaticRecords) result.flags.push("scheduled_auto_attendance");
    if (result && day.input.shift?.offsetMinutes) result.flags.push("flex_start");
    if (result && day.autoCheckout) result.flags.push("auto_checkout");
    if (result && day.autoDetected) result.flags.push("auto_shift");
    if (result && day.explained) result.flags.push("explained");
    if (result && day.businessTrip) result.flags.push("business_trip");
    return { ...day, result };
  });

  // AT-30: shift overtime past midnight counts on the next date (first shift of that date).
  for (const day of days) {
    const result = day.result;
    if (!result || !(result.carryOvertimeMinutes || result.carryCompensatoryMinutes)) continue;
    const next = days.find((other) => other.date === addDays(day.date, 1) && other.result);
    if (next?.result) {
      if(result.carryOvertimeMinutes)next.result.overtimeSpans=next.result.overtimeSpans===null||!result.carryOvertimeSpans?null:[...(next.result.overtimeSpans??[]),...result.carryOvertimeSpans];
      next.result.overtimeMinutes += result.carryOvertimeMinutes ?? 0;
      // AT-59: those minutes run from midnight, so they are night hours of the next date's own type.
      if (result.carryOvertimeMinutes) {
        const kind = next.result.overtimeByKind;
        const key = (Object.keys(kind) as Array<keyof typeof kind>).find((name) => name.endsWith("Day") && kind[name] > 0)?.replace("Day", "Night") as keyof typeof kind | undefined;
        kind[key ?? (next.holiday ? "holidayNight" : next.shift ? "normalNight" : "restNight")] += result.carryOvertimeMinutes;
      }
      if (result.carryCompensatoryMinutes) {
        next.result.compensatoryMinutes = (next.result.compensatoryMinutes ?? 0) + result.carryCompensatoryMinutes;
        next.result.compensatorySpans=next.result.compensatorySpans===null||!result.carryCompensatorySpans?null:[...(next.result.compensatorySpans??[]),...result.carryCompensatorySpans];
      }
      for (const flag of ["shift_overtime", "shift_overtime_leave"]) if (result.flags.includes(flag) && !next.result.flags.includes(flag)) next.result.flags.push(flag);
    }
    delete result.carryOvertimeMinutes;
    delete result.carryCompensatoryMinutes;
    delete result.carryCompensatorySpans;
    delete result.carryOvertimeSpans;
  }

  if (policy.continuousShiftMaxDays >= 2) joinContinuousShifts(days, policy.continuousShiftMaxDays);
  if ((policy.shiftGapExemptMinutes ?? 0) > 0) joinShiftGaps(days, policy.shiftGapExemptMinutes);
  const templateShiftSources = new Map(days.map(({ key, result }) => [key, result ? {
    mode: policy.overnightSplit,
    original: {
      ...(result.templateActual ? { templateActual: result.templateActual } : {}),
      workedMinutes: result.workedMinutes, workUnits: result.workUnits, nightMinutes: result.nightMinutes,
      missionCredits: result.missionCredits === undefined ? [] : result.missionCredits
    }
  } satisfies TemplateShiftSource : null]));
  if (policy.overnightSplit === "split" || policy.overnightSplit === "split_full") splitOvernight(days, policy.overnightSplit, policy.timezone,templateShiftSources);

  return dates.filter(date => date >= input.from && date <= input.to).map(date => {
    const parts = days.filter(day => day.date === date);
    const first = parts[0];
    // AT-24. Resolve against the actual scheduled instant, including overnight
    // and flexible endpoints. Leave and approved time corrections have already
    // been applied. Never reinterpret a status set explicitly by HR.
    if (input.now != null && input.manual.get(date)?.status == null) {
      for (const { result: part } of parts) {
        if (!part?.scheduledEnd || part.scheduledEnd.getTime() <= input.now || part.checkOut) continue;
        const empty = part.status === "absent" && !part.checkIn;
        const awaitingExit = part.status === "missing_checkout" && part.checkIn && !part.flags.includes("missing_mid_punch");
        if (!empty && !awaitingExit) continue;
        part.status = "pending";
        part.flags = part.flags.filter(flag => flag !== "needs_explanation");
        part.flags.push("shift_pending");
      }
    }
    const result = combineShiftResults(parts.map(part => part.result));
    if(result){
      // Read original physical intervals, not the already allocated result of
      // the preceding calendar date (which may itself contain incoming hours).
      const previous=days.filter(day=>day.date===addDays(date,-1)&&day.shift&&day.result);
      const sources=previous.map(day=>templateWorkedCalendarHours(day.result!.templateWorkSpans,day.date,policy.timezone,policy.overnightSplit));
      result.templateOverHours=policy.overnightSplit==="none"?{night:0,light:0}:sources.some(source=>source.WORKHOUR_OVER_NIGHT==null||source.WORKHOUR_OVER_LIGHT==null)?null:sources.reduce((sum,source)=>({night:sum.night+source.WORKHOUR_OVER_NIGHT!,light:sum.light+source.WORKHOUR_OVER_LIGHT!}),{night:0,light:0});
    }
    const manual = input.manual.get(date);
    if (result && parts.length > 1 && manual) {
      if (manual.workUnits != null) result.workUnits = manual.workUnits;
      if (manual.status != null) result.status = manual.status;
      if (manual.overtimeMinutes != null) {
        // AT-59: HR's own figure keeps the day / night shape the shifts gave it.
        const before = OVERTIME_KINDS.reduce((sum, kind) => sum + result.overtimeByKind[kind], 0);
        const split = emptyOvertimeByKind();
        if (manual.overtimeMinutes > 0) {
          if (before > 0) {
            for (const kind of OVERTIME_KINDS) split[kind] = Math.round((result.overtimeByKind[kind] / before) * manual.overtimeMinutes);
          } else {
            split[first.holiday ? "holidayDay" : first.shift ? "normalDay" : "restDay"] = manual.overtimeMinutes;
          }
        }
        result.overtimeByKind = split;
        result.overtimeMinutes = manual.overtimeMinutes;
        if (manual.overtimeMinutes === 0) result.overtimeSpans = [];
      }
      if (manual.workedMinutes != null) result.workedMinutes = manual.workedMinutes;
      if (manual.lateMinutes != null) {
        result.lateMinutes = manual.lateMinutes;
        if (result.lateSeconds != null) result.lateSeconds = manual.lateMinutes * 60;
      }
      if (manual.earlyMinutes != null) {
        result.earlyMinutes = manual.earlyMinutes;
        if (result.earlySeconds != null) result.earlySeconds = manual.earlyMinutes * 60;
      }
      if (!result.flags.includes("manual")) result.flags.push("manual");
    }
    return { workDate: date, result, shiftCode: parts.map(part => part.shift?.code).filter(Boolean).join(" + ") || null, holidayType: first.holiday?.type ?? null, punchCount: new Set(parts.flatMap(part => [...part.actualPunchCount])).size, policy: result ? first.enginePolicy : null, shiftParts: parts.flatMap(part => part.shift && part.result ? [{shiftId:part.shift.id,...(part.unpaidAbsenceMinutes != null ? {unpaidAbsenceMinutes:part.unpaidAbsenceMinutes} : {}),workedMinutes:part.result.workedMinutes,workUnits:part.result.workUnits,paidLeaveUnits:part.result.paidLeaveUnits,lateMinutes:part.result.lateMinutes,earlyMinutes:part.result.earlyMinutes,
      ...(part.result.lateSeconds != null ? {lateSeconds:part.result.lateSeconds, earlySeconds:part.result.earlySeconds} : {}),
      status:part.result.status,outsideMinutes:part.outsideMinutes,...(part.result.breakWorkedMinutes!=null?{breakWorkedMinutes:part.result.breakWorkedMinutes}:{}),...(part.result.regimeMinutes?{regimeMinutes:part.result.regimeMinutes}:{}),nightMinutes:part.result.nightMinutes,checkIn:part.result.checkIn?.toISOString()??null,checkOut:part.result.checkOut?.toISOString()??null,scheduledStart:part.result.scheduledStart?.toISOString()??null,scheduledEnd:part.result.scheduledEnd?.toISOString()??null,flags:[...part.result.flags],templateWorkSpans:part.result.templateWorkSpans??null,templateShiftSource:templateShiftSources.get(part.key)??null,templateShiftCarry:part.result.templateShiftCarry??null,missionCredits:part.result.missionCredits===undefined?[]:part.result.missionCredits}] : []) };
  });
}

// AT-29: the candidate whose punch window holds the most punches, then the one whose start and end
// are closest to the first and last of them. A punch on the date itself is needed, so a shift is
// never taken from the neighbouring day's punches alone.
function detectShift(date: string, candidates: CalcShift[], punches: Date[], policy: CalcPolicy) {
  let best: { shift: CalcShift; count: number; distance: number } | null = null;
  for (const candidate of candidates) {
    const enginePolicy = enginePolicyFor(policy, candidate);
    const schedule = scheduleFor(date, engineShiftFor(candidate), enginePolicy);
    const from = schedule.start - enginePolicy.punchWindowBeforeMinutes * 60_000;
    const to = schedule.end + enginePolicy.punchWindowAfterMinutes * 60_000;
    const inside = punches.map((punch) => punch.getTime()).filter((time) => time >= from && time <= to).sort((a, b) => a - b);
    if (!inside.some((time) => localDate(time, policy.timezone) === date)) continue;
    const distance = Math.abs(inside[0] - schedule.start) + (inside.length > 1 ? Math.abs(inside[inside.length - 1] - schedule.end) : 0);
    if (!best || inside.length > best.count || (inside.length === best.count && distance < best.distance)) best = { shift: candidate, count: inside.length, distance };
  }
  return best?.shift ?? null;
}

type PlannedDay = {
  date: string;
  shift: CalcShift | null;
  input: Parameters<typeof calculateDay>[0];
  result: DayResult | null;
};

// AT-28, "Số ngày liên tiếp cho phép không cần checkin/out": on up to `maxDays` consecutive shift
// days, a check-in on the first day and a check-out on the last make the whole run count, the days
// in between included. Only untouched days qualify (no HR change, nothing punched in between).
function joinContinuousShifts(days: PlannedDay[], maxDays: number) {
  const plain = (day: PlannedDay | undefined) =>
    Boolean(day?.shift && day.result && !day.input.manual && !day.input.leave && !day.input.absences?.length && !day.result.flags.includes("explained"));
  for (let first = 0; first < days.length; first += 1) {
    if (!plain(days[first]) || days[first].result!.status !== "missing_checkout") continue;
    for (let last = first + 1; last < days.length && last - first + 1 <= maxDays; last += 1) {
      const day = days[last];
      if (!plain(day) || addDays(days[last - 1].date, 1) !== day.date) break;
      if (day.result!.status === "missing_checkin") {
        for (let index = first; index <= last; index += 1) {
          const current = days[index];
          const schedule = scheduleFor(current.date, current.input.shift!, current.input.policy);
          const start = index === first ? current.result!.checkIn! : new Date(schedule.start);
          const end = index === last ? current.result!.checkOut! : new Date(schedule.end);
          current.result = calculateDay({ ...current.input, punches: [start, end] });
          current.result?.flags.push("continuous_shift");
        }
        first = last;
        break;
      }
      if (day.result!.status !== "absent") break;
    }
  }
}

// AT-45, "Khoảng thời gian rỗi được phép miễn chốt": two shifts in a row with a gap of at most
// `gapMinutes` (e.g. 08:00–12:00 then 12:10–17:00) count as continuous work — the first needs no
// check-out and the second no check-in. Only untouched shifts (no HR change, leave or explanation) qualify.
function joinShiftGaps(days: PlannedDay[], gapMinutes: number) {
  const plain = (day: PlannedDay | undefined) =>
    Boolean(day?.shift && day.result && !day.input.manual && !day.input.leave && !day.input.absences?.length && !day.result.flags.includes("explained"));
  for (let index = 0; index + 1 < days.length; index += 1) {
    const before = days[index];
    const after = days[index + 1];
    if (!plain(before) || !plain(after)) continue;
    if (before.result!.status !== "missing_checkout" || after.result!.status !== "missing_checkin") continue;
    const end = scheduleFor(before.date, before.input.shift!, before.input.policy).end;
    const start = scheduleFor(after.date, after.input.shift!, after.input.policy).start;
    if (start < end || start - end > gapMinutes * 60_000) continue;
    before.result = calculateDay({ ...before.input, punches: [before.result!.checkIn!, new Date(end)] });
    after.result = calculateDay({ ...after.input, punches: [new Date(start), after.result!.checkOut!] });
    before.result?.flags.push("shift_gap_joined");
    after.result?.flags.push("shift_gap_joined");
    index += 1;
  }
}

// AT-28, "Tách giờ làm việc qua ngày": hours of a shift that crosses midnight are shared with the
// next calendar day. "split" shares what was actually worked after midnight; "split_full" shares
// by the shift's own hours before/after midnight. Late, early and holiday pay stay on the shift's day.
function splitOvernight(days: (PlannedDay & {key:string})[], mode: "split" | "split_full", timeZone: string,sources:ReadonlyMap<string,TemplateShiftSource|null>) {
  for (let index = 0; index + 1 < days.length; index += 1) {
    const day = days[index];
    const next = days[index + 1];
    const result = day.result;
    if (!day.shift || !result || !next.result || addDays(day.date, 1) !== next.date) continue;
    if (day.shift.endMinute > day.shift.startMinute || result.workedMinutes <= 0 || !result.scheduledStart || !result.scheduledEnd) continue;
    const own=sources.get(day.key)?.original??result;
    if(own.workedMinutes<=0)continue;
    const incoming={minutes:Math.max(0,result.workedMinutes-own.workedMinutes),nightMinutes:Math.max(0,result.nightMinutes-own.nightMinutes),units:Math.max(0,result.workUnits-own.workUnits)};

    const start = result.scheduledStart.getTime();
    const end = result.scheduledEnd.getTime();
    const midnight = zonedInstant(addDays(localDate(start, timeZone), 1), 0, timeZone);
    if (midnight <= start || midnight >= end) continue;
    let before: number;
    if (mode === "split_full" || !result.checkIn || !result.checkOut) {
      before = (midnight - start) / (end - start);
    } else {
      const workStart = Math.max(start, result.checkIn.getTime());
      const workEnd = Math.min(end, result.checkOut.getTime());
      before = workEnd > workStart ? Math.max(0, Math.min(midnight, workEnd) - workStart) / (workEnd - workStart) : 1;
    }
    if (before >= 1) continue;

    const share = (value: number, step = 1) => Math.round((value * before) / step) * step;
    // A previous shift's carry already belongs to this calendar date. Split
    // only the current shift, otherwise consecutive night shifts split it twice.
    const keptOwnMinutes=share(own.workedMinutes),keptOwnNight=share(own.nightMinutes),keptOwnUnits=Math.round(own.workUnits*before*100)/100;
    const keptMinutes = incoming.minutes+keptOwnMinutes;
    const keptNight = incoming.nightMinutes+keptOwnNight;
    const keptUnits = incoming.units+keptOwnUnits;
    const originalMissions=result.missionCredits?.reduce((sum,item)=>({minutes:sum.minutes+item.minutes,nightMinutes:sum.nightMinutes+item.nightMinutes,units:sum.units+item.units}),{minutes:0,nightMinutes:0,units:0});
    // Preserve the same configured allocation as the attendance totals. In
    // split_full (or a trip without clocks) this is deliberately by schedule.
    if(result.missionCredits===null){next.result.missionCredits=null;}
    else if(result.missionCredits?.length){
      const ownCredits=own.missionCredits??[],incomingCredits=result.missionCredits.filter(credit=>!ownCredits.includes(credit));
      const budgets={minutes:[keptOwnMinutes,own.workedMinutes-keptOwnMinutes],nightMinutes:[keptOwnNight,own.nightMinutes-keptOwnNight],units:[keptOwnUnits,own.workUnits-keptOwnUnits]};
      const carried:NonNullable<DayResult["missionCredits"]>=[];
      const keptCredits=ownCredits.map(credit=>{
        const kept={...credit,bookedMinutes:Math.round(credit.bookedMinutes*before)},carry={...credit,bookedMinutes:credit.bookedMinutes-Math.round(credit.bookedMinutes*before)};
        for(const key of ["minutes","nightMinutes","units"] as const){
          const factor=key==="units"?1e6:1;
          const lower=Math.max(0,credit[key]-budgets[key][1]);
          const amount=Math.max(lower,Math.min(credit[key],budgets[key][0],Math.round(credit[key]*before*factor)/factor));
          kept[key]=amount;carry[key]=credit[key]-amount;
          budgets[key][0]-=kept[key];budgets[key][1]-=carry[key];
        }
        carried.push(carry);return kept;
      });
      result.missionCredits=[...incomingCredits,...keptCredits];
      if(next.result.missionCredits!==null)next.result.missionCredits=[...(next.result.missionCredits??[]),...carried];
    }
    if(result.missionCredits===null||next.result.templateShiftCarry===null)next.result.templateShiftCarry=null;
    else{
      const keptMissions=result.missionCredits?.reduce((sum,item)=>({minutes:sum.minutes+item.minutes,nightMinutes:sum.nightMinutes+item.nightMinutes,units:sum.units+item.units}),{minutes:0,nightMinutes:0,units:0});
      const carry=next.result.templateShiftCarry??{minutes:0,nightMinutes:0,units:0};
      next.result.templateShiftCarry={minutes:carry.minutes+Math.max(0,result.workedMinutes-keptMinutes-(originalMissions?.minutes??0)+(keptMissions?.minutes??0)),nightMinutes:carry.nightMinutes+Math.max(0,result.nightMinutes-keptNight-(originalMissions?.nightMinutes??0)+(keptMissions?.nightMinutes??0)),units:carry.units+Math.max(0,result.workUnits-keptUnits-(originalMissions?.units??0)+(keptMissions?.units??0))};
    }
    next.result.workedMinutes += result.workedMinutes - keptMinutes;
    next.result.nightMinutes += result.nightMinutes - keptNight;
    next.result.workUnits = Math.round((next.result.workUnits + result.workUnits - keptUnits) * 100) / 100;
    next.result.flags.push("split_from_previous");
    result.workedMinutes = keptMinutes;
    result.nightMinutes = keptNight;
    result.workUnits = keptUnits;
    result.flags.push("split_to_next");
  }
}

// Stored figures remain one row per employee/date; each shift is calculated independently first.
export function combineShiftResults(parts: Array<DayResult | null>): DayResult | null {
  const results = parts.filter((part): part is DayResult => part !== null);
  if (!results.length) return null;
  if (results.length === 1) return results[0];
  const result = { ...results[0], flags: [...new Set(results.flatMap(part => part.flags).concat("multiple_shifts"))] };
  result.missionCredits=results.some(part=>part.missionCredits===null)?null:results.flatMap(part=>part.missionCredits??[]);
  result.overtimeSpans=results.some(part=>part.overtimeSpans===null)?null:results.flatMap(part=>part.overtimeSpans??[]);
  result.compensatorySpans=results.some(part=>part.compensatorySpans===null)?null:results.flatMap(part=>part.compensatorySpans??[]);
  result.requestCompensatorySpans=results.flatMap(part=>part.requestCompensatorySpans??[]);
  result.templateShiftCarry=results.some(part=>part.templateShiftCarry===null)?null:results.reduce((sum,part)=>({minutes:sum.minutes+(part.templateShiftCarry?.minutes??0),nightMinutes:sum.nightMinutes+(part.templateShiftCarry?.nightMinutes??0),units:sum.units+(part.templateShiftCarry?.units??0)}),{minutes:0,nightMinutes:0,units:0});
  for (const key of ["workedMinutes", "lateMinutes", "earlyMinutes", "outsideShiftMinutes", "nightMinutes", "workUnits", "paidLeaveUnits", "overtimeMinutes"] as const) result[key] = Math.round(results.reduce((sum, part) => sum + part[key], 0) * 100) / 100;
  if (results.some(part => part.lateSeconds != null)) {
    result.lateSeconds = results.reduce((sum, part) => sum + (part.lateSeconds ?? part.lateMinutes * 60), 0);
    result.earlySeconds = results.reduce((sum, part) => sum + (part.earlySeconds ?? part.earlyMinutes * 60), 0);
  }
  result.overtimeByKind = { ...emptyOvertimeByKind() };
  for (const part of results) for (const kind of OVERTIME_KINDS) result.overtimeByKind[kind] += part.overtimeByKind[kind];
  const compensatory = results.reduce((sum, part) => sum + (part.compensatoryMinutes ?? 0), 0);
  if (compensatory > 0) result.compensatoryMinutes = compensatory;
  for (const key of ["scheduledStart", "checkIn"] as const) { const dates = results.flatMap(p => p[key] ? [p[key]!] : []); result[key] = dates.length ? new Date(Math.min(...dates.map(d => d.getTime()))) : null; }
  for (const key of ["scheduledEnd", "checkOut"] as const) { const dates = results.flatMap(p => p[key] ? [p[key]!] : []); result[key] = dates.length ? new Date(Math.max(...dates.map(d => d.getTime()))) : null; }
  result.status = combinedShiftStatus(results, result.lateMinutes, result.earlyMinutes);
  return result;
}

// AT-51 (1Office OUTSIDE_MINUTE): minutes from an Ra punch to the next Vào punch, clipped to the
// shift. A Vào with no Ra before it, an Ra with no Vào after it and an unlabelled punch are skipped.
export function outsidePunchMinutes(punches: Date[], directions: ReadonlyMap<number, "in" | "out"> | undefined, shift: { start: number; end: number }) {
  if (!directions) return 0;
  let out: number | null = null;
  let total = 0;
  for (const time of punches.map((punch) => punch.getTime()).sort((a, b) => a - b)) {
    if (time < shift.start || time > shift.end) continue;
    const direction = directions.get(time);
    if (direction === "out") out = time;
    else if (direction === "in" && out !== null) {
      total += time - out;
      out = null;
    }
  }
  return Math.round(total / 60_000);
}
