import {absenceHoursFromMinutes} from "./attendance-template-request-hours";
import { leaveTypeKey, previousLeaveTypeKey, type LeaveSign } from "../leave/leave-symbol";
import {leaveDetails,paidLeaveNight} from "./attendance-template-detail";
import {paidParts,type overtimeLedger} from "./attendance-template-overtime-limits";
import type { Shift } from "@prisma/client";
import { requiredMinutesFor } from "../shifts/shift-rules";
import type { MealSource } from "./attendance-meal-formula";
import type { TemplateValues } from "./attendance-template-formulas";
import type { TimesheetLeaveDay } from "./timesheet-leave";
import {localDate} from "./engine/zoned-time";
import type {DayResult,MissionCredit} from "./engine/attendance-engine";
import {templateOvertimeSpans,type TemplateOvertimeSpans} from "./attendance-template-overtime-spans";
import {completedProfileMonths} from "./attendance-profile-calendar";
import {templateWorkedCalendarHours,type TemplateWorkSpan} from "./attendance-template-work-hours";
import type {TemplateShiftSource} from "./engine/employee-days";

type Source = MealSource & { overtimeMinutes: number; flags: string[]; policySnapshot: unknown; nightMinutes?: number; holidayType?: string | null; checkIn?: Date | null; checkOut?: Date | null; scheduledStart?: Date | null; scheduledEnd?: Date | null; otNormalDayMinutes?: number; otNormalNightMinutes?: number; otRestDayMinutes?: number; otRestNightMinutes?: number; otHolidayDayMinutes?: number; otHolidayNightMinutes?: number };
type ShiftPart = { unpaidAbsenceMinutes?: number } & MealSource & Partial<Omit<Source, "policySnapshot"|"checkIn"|"checkOut"|"scheduledStart"|"scheduledEnd">> & { templateWorkSpans?:TemplateWorkSpan[]|null;templateShiftSource?:TemplateShiftSource|null;templateShiftCarry?:DayResult["templateShiftCarry"];missionCredits?:MissionCredit[]|null;regimeMinutes?:number;breakWorkedMinutes?:number;outsideMinutes?: number;checkIn?:Date|string|null;checkOut?:Date|string|null;scheduledStart?:Date|string|null;scheduledEnd?:Date|string|null };
const clock = (value: Date | null | undefined, timezone: string) => value ? new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(value) : "";
const hm = (minutes: number | null | undefined) => minutes == null ? "" : `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}:00`;
const asDate=(value:Date|string|null|undefined)=>value?value instanceof Date?value:new Date(value):null;
const localTimestamp=(value:Date|string|null|undefined,timezone:string)=>{const date=asDate(value);return date&&Number.isFinite(date.getTime())?localDate(date.getTime(),timezone)+" "+clock(date,timezone):"";};
export function templateCalendarValues(date: string, holiday: { type: string; paid: boolean } | undefined, weekdays: number[]): TemplateValues {
  const rest = holiday?.type!=="compensatory_workday"&&!weekdays.includes(new Date(date).getUTCDay() || 7);
  return { DATE: date, WEEKDAY: (new Date(date).getUTCDay() || 7) + 1, HOLIDAY: holiday?.type === "holiday" ? 1 : 0, IS_HOLIDAY: holiday?.type === "holiday" ? 1 : 0, LEAVEDAY: rest ? 1 : 0, DAY_OFF: holiday?.type==="company_off" ? 1 : 0 };
}

// Enrich the stored calculation snapshot, retaining one record per actual shift.
// A new snapshot can provide per-part clock/night data; an old ambiguous snapshot
// stays null rather than dividing a daily amount arbitrarily between shifts.
export function templateSourceDay(day: Source, date: string, shifts: ReadonlyMap<string, Shift>, leave: TimesheetLeaveDay[], calendar: TemplateValues, timezone: string, leaveTypes: LeaveSign[] = [], ledger?:ReturnType<typeof overtimeLedger>) {
  const snapshot = day.policySnapshot as { shiftParts?: ShiftPart[]; templateSourceVersion?:number;templateShiftCarry?:{minutes:number;units:number}|null;templateOverHours?:DayResult["templateOverHours"];compensatoryMinutes?:number;compensatorySpans?:TemplateOvertimeSpans|null;missionCredits?:MissionCredit[]|null;overtimeSpans?:TemplateOvertimeSpans|null } | null;
  const parts:ShiftPart[] = snapshot?.shiftParts?.length ? snapshot.shiftParts : day.shiftId ? [day] : [];
  const missionsKnown = snapshot?.missionCredits!==null&&!parts.some(part=>(part as ShiftPart).missionCredits===null)&&(Array.isArray(snapshot?.missionCredits)||parts.every(part => Array.isArray((part as ShiftPart).missionCredits)) || !day.flags.includes("business_trip"));
  const missionCredits = snapshot?.missionCredits ?? parts.flatMap(part => (part as ShiftPart).missionCredits ?? []);
  const missionTotal = (key:"minutes"|"units") => missionsKnown ? missionCredits.reduce((sum, item) => sum + item[key], 0) : null;
  const units = parts.reduce((sum, part) => sum + Number(shifts.get(part.shiftId ?? "")?.workUnits ?? 0), 0);
  const minutes = parts.reduce((sum, part) => { const shift = shifts.get(part.shiftId ?? ""); return sum + (shift ? requiredMinutesFor(shift) : 0); }, 0);
  const leaveSum = (predicate: (value: TimesheetLeaveDay) => boolean) => leave.filter(predicate).reduce((sum, value) => sum + value.units, 0);
  const annual = leaveSum(value => value.code === "annual"), paid = leaveSum(value => value.paid), unpaid = leaveSum(value => !value.paid);
  const hoursPerUnit = units > 0 ? minutes / 60 / units : null;
  const leaveValues: TemplateValues = { LEAVE: paid + unpaid, LEAVE_P: annual, LEAVE_WORKDAY: paid, LEAVE_NOWORKDAY: unpaid, LEAVE_WORKHOUR: hoursPerUnit == null && paid ? null : paid * (hoursPerUnit ?? 0), LEAVE_NOWORKHOUR: hoursPerUnit == null && unpaid ? null : unpaid * (hoursPerUnit ?? 0) };
  for (const type of leaveTypes) {
    const taken = leaveSum(value => value.code === type.code);
    leaveValues[leaveTypeKey(type)] = taken;
    leaveValues[previousLeaveTypeKey(type)] = taken;
  }
  const enrich = (part: ShiftPart, single: boolean) => {
    const credits = part.missionCredits ?? [];
    const missionMinutes = credits.reduce((sum, item) => sum + item.minutes, 0), missionUnits = credits.reduce((sum, item) => sum + item.units, 0);
    const workedMinutes = Math.max(0, part.workedMinutes - missionMinutes), workUnits = Math.max(0, Number(part.workUnits) - missionUnits);
    const originalNight = part.nightMinutes ?? (single ? day.nightMinutes : undefined);
    const nightMinutes = originalNight == null ? null : Math.max(0, originalNight - credits.reduce((sum, item) => sum + item.nightMinutes, 0));
    const shift = shifts.get(part.shiftId ?? ""), totalUnits = shift ? Number(shift.workUnits) : null, totalMinutes = shift ? requiredMinutesFor(shift) : null;
    const fraction = units > 0 && totalUnits != null ? totalUnits / units : parts.length === 1 ? 1 : null;
    const partitioned = Object.fromEntries(Object.entries(leaveValues).map(([key, value]) => [key, value == null || fraction == null ? null : Number(value) * fraction]));
    const first = asDate(part.checkIn ?? (single ? day.checkIn : null)), last = asDate(part.checkOut ?? (single ? day.checkOut : null));
    const absentWithoutPunches = part.status === "absent" && !first && !last;
    const missingIn = absentWithoutPunches || part.status === "missing_checkin";
    const missingOut = absentWithoutPunches || part.status === "missing_checkout";
    let inBreak:number|null=(part.breakWorkedMinutes??0)/60;
    if(part.breakWorkedMinutes==null&&shift&&shift.breakStartMinute!=null&&shift.breakEndMinute!=null&&day.overtimeMinutes>0){
      const begin=asDate(part.scheduledStart??(single?day.scheduledStart:null));
      const point=(m:number)=>begin!.getTime()+((m-shift.startMinute+1440)%1440)*60000;
      const start=begin?point(shift.breakStartMinute):0,end=begin?point(shift.breakEndMinute):0;
      inBreak=begin&&snapshot?.overtimeSpans?snapshot.overtimeSpans.reduce((sum,span)=>
        sum+Math.max(0,Math.min(end,Date.parse(span.end))-Math.max(start,Date.parse(span.start))),0)/3600000:null;
    }
    const leaveData=new Map<string,number>();
    for(const row of leave)leaveData.set(row.symbol,(leaveData.get(row.symbol)??0)+row.units);
    const scheduledStart=asDate(part.scheduledStart??(single?day.scheduledStart:null));
    const scheduledEnd=asDate(part.scheduledEnd??(single?day.scheduledEnd:null));
    const breakAt=(minute:number|null|undefined)=>shift&&minute!=null&&scheduledStart
      ? scheduledStart.getTime()+((minute-shift.startMinute+1440)%1440)*60000:null;
    const values: TemplateValues = {
      LEAVE_WORKHOUR_NIGHT:paidLeaveNight(leave,date,timezone,scheduledStart,scheduledEnd,
        breakAt(shift?.breakStartMinute),breakAt(shift?.breakEndMinute),units),
      WORKHOUR_PASS:part.regimeMinutes!=null?part.regimeMinutes/60:(part.flags??day.flags).includes("work_regime")?null:0,
      BREAKTIME_WORKHOUR:inBreak,LEAVE_DATA:leaveData.size?"{"+[...leaveData].map(([symbol,value])=>symbol+":"+value).join(",")+"}":"",
      DIFFTIME_PREV:0,DIFFTIME_NEXT:0,
      ...calendar, ...partitioned, ...templateWorkedCalendarHours(part.templateWorkSpans,date,timezone,part.templateShiftSource?.mode), LEAVE_SIGN:[...new Set(leave.map(row=>row.symbol))].join(","), ASSIGN_ID:calendar.ASSIGN_ID??"", SHIFT_ID: part.shiftId, CODE: shift?.code ?? null, NAME: shift?.name ?? null,
      // SHIFTS asks for presence. Never repeat a fractional DATES value on each shift.
      MISSIONDAY: credits.length ? 1 : single && calendar.MISSIONDAY != null ? Number(Number(calendar.MISSIONDAY) > 0) :
        calendar.MISSIONDAY === 0 || Array.isArray(part.missionCredits) ? 0 : null,
      IS_TIMECHANGE_LEAVE:Number(shift?.timeChangeLeave===true),
      WORKHOUR_NB:0,TOTAL_WORKDAY: totalUnits, TOTAL_HOUR: totalMinutes == null ? null : totalMinutes / 60,
      IS_AUTO: (part.flags??day.flags).includes("auto_shift") ? 1 : 0, IS_OVERDAY: shift ? Number(shift.endMinute <= shift.startMinute) : null,
      IS_CHECKINOUT_AUTO: (part.flags??day.flags).includes("scheduled_auto_attendance") ? 1 : 0, IS_CHECKOUT_AUTO: (part.flags??day.flags).includes("auto_checkout") ? 1 : 0,
      REQUIRED_CHECK_BREAK: shift ? Number(shift.midShiftPunchRequired) : null,
      START: shift ? hm(shift.startMinute) : null, END: shift ? hm(shift.endMinute) : null,
      START_LEAVE: shift ? hm(shift.breakStartMinute) : null, END_LEAVE: shift ? hm(shift.breakEndMinute) : null,
      BREAK_START: shift ? hm(shift.breakStartMinute) : null, BREAK_END: shift ? hm(shift.breakEndMinute) : null,
      TIME_START: localTimestamp(part.scheduledStart??(single?day.scheduledStart:null),timezone),
      TIME_END: localTimestamp(part.scheduledEnd??(single?day.scheduledEnd:null),timezone),
      CHECKIN: localTimestamp(first,timezone), CHECKOUT: localTimestamp(last,timezone), TIMECHECKIN: clock(first, timezone), TIMECHECKOUT: clock(last, timezone),
      NO_CHECKIN: Number(missingIn), NO_CHECKOUT: Number(missingOut), NO_CHECKINOUT: Number(missingIn || missingOut),
      // Trial 553 includes an unpunched absence in total leave, without
      // booking paid or unpaid leave. Preserve any explicit leave allocation.
      LEAVE: absentWithoutPunches && partitioned.LEAVE === 0 && !Number(part.paidLeaveUnits)
        ? totalUnits : partitioned.LEAVE,
      LEAVE_NOREASON: part.status === "absent" ? totalUnits : 0,
      // Trial 553 counts approved unpaid windows here, never the scheduled
      // length of an unpunched shift already counted in LEAVE_NOREASON.
      OFF_TIME: absenceHoursFromMinutes(part.unpaidAbsenceMinutes ?? 0),
      ADVANCE_WORKDAY: day.flags.includes("advance_workday") ? totalUnits : 0,
      NOTES:typeof calendar.NOTES==="string"?calendar.NOTES:"", WORKHOUR_NIGHT: nightMinutes == null ? null : nightMinutes / 60,
    };
    // SHIFTS formulas run before the template's own ROUND. Keep the stored
    // totals for reconciliation, legacy snapshots and reallocated overnight time.
    const original = part.templateShiftSource?.original;
    const actual = original?.templateActual;
    if (actual && [actual.minutes, actual.nightMinutes, actual.units, actual.paidUnits].every(Number.isFinite)
        && !day.flags.includes("manual") && !credits.length
        && original.workedMinutes === workedMinutes && original.workUnits === workUnits) {
      values.WORKDAY = actual.units + actual.paidUnits;
      values.WORKHOUR_NIGHT = actual.nightMinutes / 60;
      values.WORKHOUR = values.REAL_WORKHOUR = actual.minutes / 60;
      values.WORKMINUTE = values.REAL_WORKMINUTE = actual.minutes;
    }
    const hours = Number(values.WORKHOUR ?? workedMinutes / 60);
    values.WORKHOUR_LIGHT = values.WORKHOUR_NIGHT == null ? null : hours - Number(values.WORKHOUR_NIGHT);
    return { ...part, workedMinutes, workUnits, templateValues: values };
  };
  const shiftParts = parts.map(original => {
    // Apply the corrected totals before splitting overnight hours and removing
    // mission credits. Keep the shift's own schedule, punches and metadata.
    const part = parts.length === 1 && day.flags.includes("manual") ? {
      ...original, workedMinutes: day.workedMinutes, workUnits: day.workUnits,
      paidLeaveUnits: day.paidLeaveUnits, lateMinutes: day.lateMinutes,
      earlyMinutes: day.earlyMinutes, status: day.status,
    } : original;
    const full=part.templateShiftSource?.mode==="split_full",carry=part.templateShiftCarry;
    const projected=full?{...part,...part.templateShiftSource!.original}:carry?{...part,workedMinutes:Math.max(0,part.workedMinutes-carry.minutes),workUnits:Math.max(0,Number(part.workUnits)-carry.units),nightMinutes:part.nightMinutes==null?undefined:Math.max(0,part.nightMinutes-carry.nightMinutes)}:part;
    const source=enrich(projected,parts.length===1);
    if(!full&&(part.flags??day.flags).includes("split_from_previous")&&carry==null)for(const key of ["WORKHOUR","WORKMINUTE","WORKDAY","REAL_WORKHOUR","REAL_WORKMINUTE","WORKHOUR_NIGHT","WORKHOUR_LIGHT"])source.templateValues[key]=null;
    return source;
  });
  const ordered=shiftParts.map(part=>part.templateValues).filter(v=>v.TIME_START&&v.TIME_END)
    .sort((a,b)=>String(a.TIME_START).localeCompare(String(b.TIME_START)));
  for(let i=1;i<ordered.length;i++){
    const stamp=(value:TemplateValues[string])=>Date.parse(String(value).replace(" ","T")+"Z");
    const gap=Math.max(0,stamp(ordered[i].TIME_START)-stamp(ordered[i-1].TIME_END))/3600000;
    ordered[i-1].DIFFTIME_NEXT=ordered[i].DIFFTIME_PREV=gap;
  }
  const leaveTimes=leaveDetails(leave,localTimestamp(day.scheduledStart,timezone),localTimestamp(day.scheduledEnd,timezone),hoursPerUnit,timezone);
  const actual=!day.shiftId||!day.workedMinutes?0:!missionsKnown?null:Math.max(0,Number(day.workUnits)-(missionTotal("units")??0));
  // Trial 561: an approved five-hour request without any assigned shift
  // still earns 0.625 units. A missing referenced shift remains an error.
  const paidOvertimeParts = paidParts(day,parts.length?hoursPerUnit:8,calendar,timezone);
  const nbMinutes=snapshot?.compensatoryMinutes;
  const nbKnown=typeof nbMinutes==="number"&&Number.isFinite(nbMinutes)&&nbMinutes>=0&&Array.isArray(snapshot?.compensatorySpans);
  const nbParts=nbKnown?templateOvertimeSpans(snapshot!.compensatorySpans,{overtimeMinutes:nbMinutes},hoursPerUnit,calendar,timezone,true):null;
  const nbUnavailable=nbParts===null&&(nbKnown||(nbMinutes??0)>0||day.flags.includes("shift_overtime_leave"));
  // A main shift and payable overtime do not become compensatory hours. Only
  // the separately captured fixed-overtime leave intervals provide NB rows.
  const intervals=[...paidOvertimeParts.map(part=>({...part,WORKHOUR_NB:0})),...(nbParts??(nbUnavailable?[{...calendar,WORKMINUTE:0,WORKHOUR:0,WORKDAY:0,WORKHOUR_NB:null,OVERTIME_MINUTES:0,NIGHT:null}]:[]))];
  // Trial 561/562 rounds timed, punch-free trips on otherwise empty days to
  // half days. Keep any existing shift, carry, paid absence or actual credit.
  const bookedUnits = calendar.MISSION_SHIFT_FREE === 1 && typeof calendar.MISSIONDAY === "number"
    && !day.shiftId && !parts.length && missionsKnown && !missionCredits.length
    && !day.workedMinutes && !Number(day.workUnits) && !Number(day.paidLeaveUnits)
    && !day.flags.includes("split_from_previous") ? calendar.MISSIONDAY : 0;
  const missionMinutes = bookedUnits ? bookedUnits * 480 : missionTotal("minutes");
  const carryKnown=!day.flags.includes("split_from_previous")||snapshot?.templateShiftCarry!=null,carry=snapshot?.templateShiftCarry;
  const overtimeParts:TemplateValues[]=ledger?intervals.map((part,index)=>({...part,...ledger.partValues(date,index)})):intervals;
  return { ...day, policySnapshot: { ...snapshot, shiftParts }, overtimeParts, templateValues: { ...calendar, ...leaveValues,...leaveTimes,WORKDAY_ON_REAL:actual, WORKHOUR_OVER_NIGHT:snapshot?.templateOverHours?.night??null,WORKHOUR_OVER_LIGHT:snapshot?.templateOverHours?.light??null,CAL_WORKMINUTE_MISSION:missionMinutes, CAL_WORKHOUR_MISSION:missionMinutes == null ? null : missionMinutes / 60, CAL_WORKDAY_MISSION:bookedUnits || missionTotal("units"),LEAVE_SIGN:[...new Set(leave.map(row=>row.symbol))].join(","),CHECKIN:localTimestamp(day.checkIn,timezone),CHECKOUT:localTimestamp(day.checkOut,timezone), WORKDAY_BONUS: day.shiftId ? 0 : missionsKnown&&carryKnown ? Math.max(0,Number(day.workUnits)-(missionTotal("units")??0)-(carry?.units??0))+Number(day.paidLeaveUnits) : null, WORKHOUR_BONUS: day.shiftId ? 0 : missionMinutes==null||!carryKnown ? null : Math.max(0,day.workedMinutes-missionMinutes-(carry?.minutes??0))/60, WORKMINUTE_BONUS: day.shiftId ? 0 : missionMinutes==null||!carryKnown ? null : Math.max(0,day.workedMinutes-missionMinutes-(carry?.minutes??0)) } };
}

export function templateMonthValues(employee: { id: string; code: string; fullName: string; attendanceCode?: string | null; department: { id: string; name: string }; position: { id: string; name: string } | null; jobTitle: { id: string; name: string } | null; startDate: Date; officialStartDate?: Date | null; endDate: Date | null; status?: string }, from: string, to: string): TemplateValues {
  const start = employee.startDate.toISOString().slice(0, 10), iso = (value: Date | null | undefined) => value?.toISOString().slice(0, 10) ?? "";
  const months=completedProfileMonths(start,to);
  // Trial uses completed calendar months at the period end, not today's HR
  // filter value or elapsed days / an average year (December 0.9, next June 1.4).
  const tenure=months===null?(start>to?0:null):Math.round(months/12*10)/10;
  return { PERSONNEL_ID: employee.id, PERSONNEL_CODE: employee.code, PERSONNEL_NAME: employee.fullName, ATTENDANCE_CODE: employee.attendanceCode ?? "", DEPARTMENT_ID: employee.department.id, DEPARTMENT_NAME: employee.department.name, POSITION_ID: employee.position?.id ?? "", POSITION_TITLE: employee.position?.name ?? "", JOB_TITLE_ID: employee.jobTitle?.id ?? "", JOB_TITLE: employee.jobTitle?.name ?? "", DATE_JOIN: start, DATE_REAL: iso(employee.officialStartDate), JOB_DATE_OUT: iso(employee.endDate), YEAR_JOIN: tenure, MONTH_SET: Number(to.slice(5, 7)), YEAR_SET: Number(to.slice(0, 4)), MONTH: Number(to.slice(5, 7)), YEAR: Number(to.slice(0, 4)), DATE_START: from, DATE_END: to, JOB_STATUS: employee.status === "resigned" ? "STOP_WORKING" : "WORKING" };
}
