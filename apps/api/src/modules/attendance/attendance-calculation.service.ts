import {rulesFor} from "../leave/compensation-rules";
import { calendarRows, fullDays, partialWindows } from "../shifts/holiday-calendar";
import { effectivePlanDay } from "../shifts/assignment-plan";
import { loadAssignmentPlans } from "../shifts/assignment-plan-loader";
import { planPersonSelect } from "../shifts/assignment-plan";
import { Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { DayAbsence, DayLeave, ManualOverride, WorkRegimeAllowance } from "./engine/attendance-engine";
import { datesBetween } from "../shifts/shift-resolver";
import { calculateEmployeeDays, type CalcShift, type EmployeeDay, dependencyReach } from "./engine/employee-days";
import { addDays, localDate, zonedInstant } from "./engine/zoned-time";
import { readOvertimePolicy, type OvertimeCompensationPolicy } from "../attendance-requests/overtime-compensation.service";
import { recordedOvertimeSpans, type RecordedPunch } from "./engine/request-overtime";
import { readRequestRules } from "../attendance-requests/request-rules";
import { hasRequiredOvertimePunches, syncRequestOvertimeCredits } from "../attendance-requests/request-overtime-credit";

// Stores the engine's results in AttendanceDay (AT-11, design §6.5). Reads every input for a batch
// of employees at once; the engine itself never touches the database.

export type ChangeSource = "punch_sync" | "recalculation" | "manual" | "daily" | "backfill";

export type RecalculateOptions = {
  from: string;
  to: string;
  // Omitted: everyone employed at some point in the range.
  employeeIds?: string[];
  source: ChangeSource;
};

const BATCH_SIZE = 50;
const WRITE_CHUNK = 100;

const isoDate = (value: Date) => value.toISOString().slice(0, 10);
const dbDate = (date: string) => new Date(`${date}T00:00:00.000Z`);

@Injectable()
export class AttendanceCalculationService {
  constructor(private readonly prisma: PrismaService) {}

  async getPolicy() {
    const policy = await this.prisma.attendancePolicy.findUnique({ where: { id: "default" } });
    if (!policy) throw new NotFoundException("Chưa có chính sách chấm công.");
    return policy;
  }

  async timezone() {
    return (await this.getPolicy()).timezone;
  }

  // Recomputes the work dates touched by newly synced punches: each punch's calendar date and the
  // day before it (a night shift's checkout belongs to the previous work date).
  async recalculateForPunches(punches: Array<{ employeeId: string; punchTime: Date }>, source: ChangeSource = "punch_sync") {
    if (punches.length === 0) return { days: 0, changed: 0, removed: 0, skipped: 0 };
    const timeZone = await this.timezone();
    const dates = punches.map((punch) => localDate(punch.punchTime.getTime(), timeZone)).sort();
    return this.recalculate({
      from: addDays(dates[0], -1),
      to: dates[dates.length - 1],
      employeeIds: [...new Set(punches.map((punch) => punch.employeeId))],
      source
    });
  }

  async recalculate(requested: RecalculateOptions) {
    const policy = await this.getPolicy();
    const timeZone = policy.timezone;
    // Days that have not come yet are left alone: with no punches they would read as absences.
    const today = localDate(Date.now(), timeZone);
    // AT-28: a day may depend on its neighbours (runs of shift days, split overnight hours), so the
    // range grows by that reach and twice as much is loaded as context.
    const reach = dependencyReach(policy);
    const wantedTo = addDays(requested.to, reach);
    const options = { ...requested, from: addDays(requested.from, -reach), to: wantedTo < today ? wantedTo : today };
    if (options.from > options.to) return { days: 0, changed: 0, removed: 0, skipped: 0 };
    const rangeStart = new Date(zonedInstant(options.from, 0, timeZone));
    const rangeEnd = new Date(zonedInstant(addDays(options.to, 1), 0, timeZone));

    const employees = await this.prisma.employee.findMany({
      where: {
        ...(options.employeeIds ? { id: { in: options.employeeIds } } : {}),
        startDate: { lt: rangeEnd },
        OR: [{ endDate: null }, { endDate: { gte: rangeStart } }]
      },
      select: { ...planPersonSelect, jobTitle: { select: { levelId: true } }, department: { select: { defaultShiftId: true } }, automaticAttendanceRules: { select: { startDate: true, endDate: true } } },
      orderBy: { id: "asc" }
    });

    const shiftRows = await this.prisma.shift.findMany({ where: { status: "active" } });
    const shifts = new Map<string, CalcShift>(shiftRows.map((shift) => [shift.id, { ...shift, workUnits: Number(shift.sourceWorkUnits ?? shift.workUnits) }]));

    // Neighbouring dates are loaded too: their shifts decide where punches near midnight go.
    const context = 1 + 2 * reach;
    const loadFrom = addDays(options.from, -context);
    const loadTo = addDays(options.to, context);
    const plans = await loadAssignmentPlans(this.prisma, loadFrom, loadTo);
    const holidayRows = await calendarRows(this.prisma,loadFrom,loadTo);

    // Days of locked periods (AT-17) are never rewritten.
    const months: string[] = [];
    for (let month = options.from.slice(0, 7); month <= options.to.slice(0, 7); month = addDays(`${month}-01`, 31).slice(0, 7)) months.push(month);
    const lockedRows = await this.prisma.attendancePeriod.findMany({ where: { month: { in: months }, status: "locked" }, select: { month: true } });
    const locked = new Set(lockedRows.map((row) => row.month));
    const automatic = requested.source === "daily" || requested.source === "backfill";
    const closed = automatic ? await this.prisma.attendanceTemplatePeriod.findMany({
      where: { lockedAt: { not: null }, from: { lte: dbDate(requested.to) }, to: { gte: dbDate(requested.from) } },
      select: { from: true, to: true, employeeIds: true }
    }) : [];
    const protectedRanges = closed.map(period => ({
      first: isoDate(period.from), last: isoDate(period.to), ids: new Set(period.employeeIds)
    }));

    // AT-30: Nghỉ bù overtime windows of shifts credit the compensatory leave type of LV-18.
    const compensation = await readOvertimePolicy(this.prisma);
    const { absenceActualPunches } = await readRequestRules(this.prisma);
    const totals = { days: 0, changed: 0, removed: 0, skipped: 0 };
    for (let index = 0; index < employees.length; index += BATCH_SIZE) {
      const batch = employees.slice(index, index + BATCH_SIZE);
      const ids = batch.map((employee) => employee.id);

      const [assignmentRows, logs, adjustments, existing] = await Promise.all([
        this.prisma.shiftAssignment.findMany({
          where: { employeeId: { in: ids }, date: { gte: dbDate(loadFrom), lte: dbDate(loadTo) } },
          select: { employeeId: true, date: true, shiftId: true, updatedAt: true }
        }),
        // Shift windows reach at most 12 hours past a neighbouring day.
        this.prisma.attendanceRawLog.findMany({
          where: {
            employeeId: { in: ids },
            punchTime: { gte: new Date(zonedInstant(addDays(loadFrom, -1), 0, timeZone)), lt: new Date(zonedInstant(addDays(loadTo, 2), 0, timeZone)) }
          },
          select: { employeeId: true, punchTime: true, direction: true },
          orderBy: { punchTime: "asc" }
        }),
        this.prisma.attendanceAdjustment.findMany({
          where: { employeeId: { in: ids }, revokedAt: null, workDate: { gte: dbDate(loadFrom), lte: dbDate(loadTo) } },
          orderBy: { createdAt: "asc" }
        }),
        this.prisma.attendanceDay.findMany({
          where: { employeeId: { in: ids }, workDate: { gte: dbDate(options.from), lte: dbDate(options.to) } }
        })
      ]);

      // AT-53: approved overtime whose request does not ask for attendance close lends its window as punches.
      const overtimeSources = [...new Set(adjustments.flatMap((adjustment) => adjustment.type === "overtime" && adjustment.sourceRequestId ? [adjustment.sourceRequestId] : []))];
      const overtimeRequests = overtimeSources.length === 0 ? [] : await this.prisma.request.findMany({
        where: { id: { in: overtimeSources } },
        select: { id: true, payload: true }
      });
      const overtimeRequiredRequests = new Set(overtimeRequests.filter(request => (request.payload as {attendanceCloseRequested?:boolean}|null)?.attendanceCloseRequested === true).map(request => request.id));
      const overtimePunchRequests = new Set(!policy.overtimeRequestPunches ? [] : overtimeRequests.filter((request) => {
        const payload=request.payload as {attendanceCloseRequested?:boolean;ranges?:Array<{attendanceCloseRequested?:boolean}>}|null;
        return payload?.attendanceCloseRequested !== true || payload.ranges?.some(range=>range.attendanceCloseRequested === false);
      }).map((request) => request.id));

      // AT-27: paid absence/trip reasons may require actual check-in/out. Such
      // requests label the day, but never lend the shift synthetic working time.
      const punchRequiredSources = [...new Set(adjustments.flatMap(adjustment => ["absence", "business_trip"].includes(adjustment.type) && adjustment.sourceRequestId ? [adjustment.sourceRequestId] : []))];
      const punchRequiredRequests = new Set(punchRequiredSources.length ? (await this.prisma.request.findMany({where:{id:{in:punchRequiredSources}},select:{id:true,payload:true}})).filter(request => (request.payload as {attendanceCloseRequested?:boolean}|null)?.attendanceCloseRequested === true).map(request => request.id) : []);

      // AT-55: leave of a type not taken by the hour wins over a business trip on the same date.
      const leaveRequestIds = policy.leaveOverridesBusinessTrip
        ? [...new Set(adjustments.flatMap((adjustment) => adjustment.type === "leave" && adjustment.sourceRequestId ? [adjustment.sourceRequestId] : []))]
        : [];
      const leaveRequests = leaveRequestIds.length ? await this.prisma.request.findMany({ where: { id: { in: leaveRequestIds } }, select: { id: true, payload: true } }) : [];
      const leaveCodes = [...new Set(leaveRequests.flatMap((request) => {
        const code = (request.payload as { leaveTypeCode?: string } | null)?.leaveTypeCode;
        return code ? [code] : [];
      }))];
      const hourlyCodes = new Set(leaveCodes.length ? (await this.prisma.leaveType.findMany({ where: { code: { in: leaveCodes }, minUnit: "hour" }, select: { code: true } })).map((type) => type.code) : []);
      const hourlyRequests = new Set(leaveRequests.filter((request) => hourlyCodes.has((request.payload as { leaveTypeCode?: string } | null)?.leaveTypeCode ?? "")).map((request) => request.id));

      const writes: Prisma.PrismaPromise<unknown>[] = [];
      const compensatory = new Map<string, number>();
      for (const employee of batch) {
        const own = adjustments.filter((adjustment) => adjustment.employeeId === employee.id);
        const requestInputs = toRequestInputs(own, {
          overnightToStartDay: policy.overtimeOvernightToStartDay, timeZone, overtimePunchRequests, overtimeRequiredRequests, punchRequiredRequests, absenceActualPunches,
          recordedPunches: logs.filter(log => log.employeeId === employee.id).map(log => ({time:log.punchTime,direction:log.direction === "in" || log.direction === "out" ? log.direction : null})),
          punchPairing: policy.punchPairing
        });
        if (policy.leaveOverridesBusinessTrip) dropTripsUnderLeave(requestInputs.businessTrips, own, hourlyRequests);
        for (const {date,...window} of partialWindows(holidayRows,employee,timeZone)) {
          requestInputs.absences.set(date,[...(requestInputs.absences.get(date)??[]),window]);
        }
        const days = calculateEmployeeDays({
          now: Date.now(),
          from: options.from,
          to: options.to,
          policy,
          shifts,
          holidays: new Map(fullDays(holidayRows, employee).map(row => [isoDate(row.date), { type: row.type, paid: row.paid }])),
          assignments: new Map(
            assignmentRows.filter((row) => row.employeeId === employee.id).map((row) => [isoDate(row.date), row.shiftId])
          ),
          planned: new Map(datesBetween(loadFrom, loadTo).flatMap(date => {
            const assignment = assignmentRows.find(row => row.employeeId === employee.id && isoDate(row.date) === date);
            const day = effectivePlanDay(plans, employee, date, today, assignment, timeZone);
            return day ? [[date, day] as const] : [];
          })),
          automaticAttendanceDates: new Set(datesBetween(loadFrom, loadTo).filter(date => (employee.automaticAttendanceRules ?? []).some(rule =>
            (!rule.startDate || isoDate(rule.startDate) <= date) && (!rule.endDate || isoDate(rule.endDate) >= date)
          ))),
          departmentDefaultShiftId: employee.department.defaultShiftId,
          departmentId: employee.departmentId,
          positionId: employee.positionId,
          jobLevelId: employee.jobTitle?.levelId,
          jobTitleId: employee.jobTitleId,
          employment: {
            startDate: localDate(employee.startDate.getTime(), timeZone),
            endDate: employee.endDate ? localDate(employee.endDate.getTime(), timeZone) : null
          },
          punches: logs.filter((log) => log.employeeId === employee.id).map((log) => log.punchTime),
          // AT-51: labelled Vào / Ra punches (web/app check-ins, single-direction machines).
          punchDirections: new Map(logs.flatMap((log) => log.employeeId === employee.id && (log.direction === "in" || log.direction === "out") ? [[log.punchTime.getTime(), log.direction] as const] : [])),
          // Later manual adjustments overwrite earlier ones for the same date.
          manual: new Map(
            adjustments
              .filter((adjustment) => adjustment.employeeId === employee.id && adjustment.type === "manual")
              .map((adjustment) => [isoDate(adjustment.workDate), toManualOverride(adjustment)])
          ),
          // Approved leave (AT-22) adds up per date; HR's manual figures still win over it.
          leave: toLeaveByDate(own.filter((adjustment) => adjustment.type === "leave")),
          ...requestInputs
        });

        const stored = new Map(existing.filter((row) => row.employeeId === employee.id).map((row) => [isoDate(row.workDate), row]));
        for (const day of days) {
          // Neighbouring days are context only for automatic jobs. A punch may have filled a gap since planning.
          if (automatic && (day.workDate < requested.from || day.workDate > requested.to ||
            !day.result || (requested.source === "backfill" && stored.has(day.workDate)))) continue;
          if (locked.has(day.workDate.slice(0, 7)) || protectedRanges.some(range =>
            range.first <= day.workDate && day.workDate <= range.last && range.ids.has(employee.id))) {
            totals.skipped += 1;
            continue;
          }
          const current = stored.get(day.workDate);
          compensatory.set(`${employee.id}|${day.workDate}`, day.result?.compensatoryMinutes ?? 0);
          if (day.result?.compensatoryMinutes && !compensation) day.result.flags.push("compensatory_unconfigured");
          if (!day.result) {
            if (current) {
              writes.push(this.prisma.attendanceDay.delete({ where: { id: current.id } }));
              totals.removed += 1;
            }
            continue;
          }

          totals.days += 1;
          const data = toRow(day);
          data.policySnapshot = {...data.policySnapshot as Prisma.InputJsonObject,requestCompensatoryCredits:requestInputs.requestCompensatoryCredits.get(day.workDate)??[]};
          if (current && sameFigures(current, data)) {
            // Same figures under different rules (e.g. a grace period nobody reached): keep the
            // snapshot current without counting a change or touching the change source.
            if (!sameSnapshot(current, data)) {
              writes.push(this.prisma.attendanceDay.update({ where: { id: current.id }, data: { policySnapshot: data.policySnapshot } }));
            }
            continue;
          }
          totals.changed += 1;
          writes.push(
            this.prisma.attendanceDay.upsert({
              where: { employeeId_workDate: { employeeId: employee.id, workDate: dbDate(day.workDate) } },
              create: { employeeId: employee.id, workDate: dbDate(day.workDate), ...data, lastChangeSource: options.source },
              update: { ...data, lastChangeSource: options.source, calculatedAt: new Date() }
            })
          );
        }
      }

      for (let start = 0; start < writes.length; start += WRITE_CHUNK) {
        await this.prisma.$transaction(writes.slice(start, start + WRITE_CHUNK));
      }
      await this.syncCompensatoryLeave(ids, compensatory, compensation);
      // Adjustments include neighbouring shifts. Only sync requests for a day this job processed.
      const affectedRequests = automatic ? new Set(adjustments
        .filter(row => row.type === "overtime" && compensatory.has(row.employeeId + "|" + isoDate(row.workDate)))
        .map(row => row.sourceRequestId)) : null;
      for (const request of overtimeRequests) {
        if (affectedRequests && !affectedRequests.has(request.id)) continue;
        if (!(request.payload as { compensatory?: unknown } | null)?.compensatory || !hasRequiredOvertimePunches(request.payload)) continue;
        await this.prisma.$transaction(tx=>syncRequestOvertimeCredits(tx,request.id));
      }
    }

    return totals;
  }

  // AT-30: keeps the compensatory leave credited for shift overtime (Nghỉ bù) equal to the minutes
  // of each recalculated date: each change is one more ledger row (shift-ot:<date>:<n>), so reruns
  // with the same figures post nothing and a lower figure posts the difference back.
  private async syncCompensatoryLeave(employeeIds: string[], minutesByDay: Map<string, number>, policy: OvertimeCompensationPolicy | null) {
    const rows = await this.prisma.leaveBalanceTransaction.findMany({
      where: { sourceKey: { startsWith: "shift-ot:" }, balance: { employeeId: { in: employeeIds } } },
      select: { amount: true, compensatoryMinutes:true, sourceKey: true, balance: { select: { employeeId: true, leaveTypeId: true } } }
    });
    const credited = new Map<string, { units: number; count: number;minutes:number }>();
    for (const row of rows) {
      const date = row.sourceKey!.split(":")[1];
      const key = `${row.balance.employeeId}|${date}|${row.balance.leaveTypeId}`;
      const entry = credited.get(key) ?? { units: 0, count: 0,minutes:0 };
      credited.set(key, { units: Math.round((entry.units + Number(row.amount)) * 100) / 100, count: entry.count + 1,minutes:entry.minutes+Number(row.compensatoryMinutes??Number(row.amount)*(policy?.minutesPerDay??480)) });
    }
    const targets = new Map<string, number>();
    const plans=await rulesFor(this.prisma,employeeIds,policy?.plan);
    for (const [day, minutes] of minutesByDay) {
      const rule=plans.get(day.split("|")[0]);
      if(policy?.plan&&!rule)continue;
      if (policy && minutes > 0) targets.set(`${day}|${policy.leaveTypeId}`, Math.floor((minutes * (rule?.ratio??1) * 100) / policy.minutesPerDay) / 100);
    }
    // Dates recalculated now whose credit is gone (or moved to another leave type) go back to zero.
    for (const key of credited.keys()) {
      const [employeeId, date] = key.split("|");
      if (minutesByDay.has(`${employeeId}|${date}`) && !targets.has(key)) targets.set(key, 0);
    }
    for (const [key, units] of targets) {
      const [employeeId, date, leaveTypeId] = key.split("|");
      const before = credited.get(key) ?? { units: 0, count: 0,minutes:0 };
      const amount = Math.round((units - before.units) * 100) / 100;
      const actual=units?(minutesByDay.get(employeeId+"|"+date)??0)*(plans.get(employeeId)?.ratio??1):0;
      const delta=Math.round((actual-before.minutes)*100)/100;
      if (amount === 0&&(!policy?.plan||!delta)) continue;
      const year = Number(date.slice(0, 4));
      const label = `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
      await this.prisma.$transaction(async (tx) => {
        const balance = await tx.leaveBalance.upsert({
          where: { employeeId_leaveTypeId_year: { employeeId, leaveTypeId, year } },
          create: { employeeId, leaveTypeId, year },
          update: {}
        });
        await tx.leaveBalanceTransaction.create({
          data: {
            balanceId: balance.id, kind: "adjust", field: "adjusted", amount, effectiveDate:dbDate(date),...(policy?.plan?{compensatoryMinutes:delta,compensatoryExpiry:plans.get(employeeId)?.expiry}:{}),
            reason: amount > 0 ? `Cộng nghỉ bù ca làm thêm ngày ${label}` : `Điều chỉnh nghỉ bù ca làm thêm ngày ${label}`,
            sourceKey: `shift-ot:${date}:${before.count + 1}`
          }
        });
        await tx.leaveBalance.update({ where: { id: balance.id }, data: { adjusted: { increment: amount } } });
      });
    }
  }
}

// Leave adjustments of one person, summed per date: units as paid / unpaid, and the windows of
// part-day leave (stored in checkIn / checkOut).
export function toLeaveByDate(
  adjustments: Array<{ workDate: Date; workUnits: Prisma.Decimal | null; paid: boolean | null; checkIn: Date | null; checkOut: Date | null; before?: Prisma.JsonValue }>
) {
  const byDate = new Map<string, DayLeave>();
  for (const adjustment of adjustments) {
    const date = isoDate(adjustment.workDate);
    const leave = byDate.get(date) ?? { paidUnits: 0, unpaidUnits: 0, windows: [] };
    const units = adjustment.workUnits === null ? 0 : Number(adjustment.workUnits);
    if (adjustment.paid) leave.paidUnits += units;
    else leave.unpaidUnits += units;
    if (adjustment.checkIn && adjustment.checkOut) leave.windows.push({ start: adjustment.checkIn, end: adjustment.checkOut });
    if ((adjustment.before as { actualDay?: boolean } | null)?.actualDay) leave.actualDay = true;
    byDate.set(date, leave);
  }
  return byDate;
}

// AT-55: removes the business trip of each date with leave, unless that leave was taken by the hour.
export function dropTripsUnderLeave(
  businessTrips: Map<string, unknown>,
  adjustments: Array<{ type: string; workDate: Date; sourceRequestId?: string | null }>,
  hourlyRequests: ReadonlySet<string>
) {
  for (const adjustment of adjustments) {
    if (adjustment.type === "leave" && !(adjustment.sourceRequestId && hourlyRequests.has(adjustment.sourceRequestId))) businessTrips.delete(isoDate(adjustment.workDate));
  }
}

type WindowAdjustment = { type: string; workDate: Date; paid: boolean | null; checkIn: Date | null; checkOut: Date | null; before?: Prisma.JsonValue; sourceRequestId?: string | null };

// Approved absence, overtime and explanation adjustments (AT-22, design §8) of one person, by date:
// absence = the window out (paid = on company business), overtime = the approved window, explanation
// = the check-in / check-out times to count as punches, business_trip = a day (or part) away on
// company business. AT-53: overtime from a request in overtimePunchRequests also counts its start / end
// as punches of its work date, like an explanation.
export function toRequestInputs(adjustments: WindowAdjustment[], options: { overnightToStartDay?: boolean; timeZone?: string; overtimePunchRequests?: ReadonlySet<string>; overtimeRequiredRequests?: ReadonlySet<string>; punchRequiredRequests?: ReadonlySet<string>; absenceActualPunches?: boolean; recordedPunches?: RecordedPunch[]; punchPairing?: Prisma.AttendancePolicyGetPayload<object>["punchPairing"] } = {}) {
  const absences = new Map<string, DayAbsence[]>();
  const overtime = new Map<string, number>();
  // AT-59: the approved windows themselves, so the engine can tell night overtime from day overtime.
  const overtimeWindows = new Map<string, Array<{ start: Date; end: Date }>>();
  const requestCompensatoryWindows = new Map<string, Array<{ start: Date; end: Date }>>();
  const requestCompensatoryCredits = new Map<string,Array<{requestId:string;minutes:number}>>();
  const explanations = new Map<string, Date[]>();
  const businessTrips = new Map<string, Array<{ start: Date | null; end: Date | null; requiresPunches?: boolean; sourceRequestId?: string }>>();
  const workRegimes = new Map<string, WorkRegimeAllowance>();
  const correctedPunches: RecordedPunch[] = adjustments.filter(adjustment => adjustment.type === "explanation").flatMap(adjustment => [
    ...(adjustment.checkIn ? [{time:adjustment.checkIn,direction:"in" as const}] : []),
    ...(adjustment.checkOut ? [{time:adjustment.checkOut,direction:"out" as const}] : [])
  ]);
  for (const adjustment of adjustments) {
    const date = isoDate(adjustment.workDate);
    const rowRequirement=adjustment.type==="absence"?(adjustment.before as {attendanceCloseRequested?:boolean}|null)?.attendanceCloseRequested:undefined;
    const requirement = (rowRequirement??(adjustment.sourceRequestId && options.punchRequiredRequests?.has(adjustment.sourceRequestId))) ? {requiresPunches: true} : {};
    const requiresOvertimePunches = (adjustment.before as {attendanceCloseRequested?:boolean}|null)?.attendanceCloseRequested ?? Boolean(adjustment.sourceRequestId && options.overtimeRequiredRequests?.has(adjustment.sourceRequestId));
    if (adjustment.type === "overtime" && adjustment.checkIn && adjustment.checkOut && adjustment.sourceRequestId && options.overtimePunchRequests?.has(adjustment.sourceRequestId) && !requiresOvertimePunches) {
      explanations.set(date, [...(explanations.get(date) ?? []), adjustment.checkIn, adjustment.checkOut]);
    }
    if (adjustment.type === "absence" && adjustment.checkIn && adjustment.checkOut) {
      absences.set(date, [...(absences.get(date) ?? []), { start: adjustment.checkIn, end: adjustment.checkOut, counted: adjustment.paid === true, ...requirement, ...(requirement.requiresPunches && options.absenceActualPunches ? { actualPunches: true } : {}) }]);
    } else if (adjustment.type === "overtime" && adjustment.checkIn && adjustment.checkOut) {
      const minutes = (from: number, to: number) => Math.max(0, Math.round((to - from) / 60_000));
      const start = adjustment.checkIn.getTime();
      const end = adjustment.checkOut.getTime();
      // AT-52 off: the part after the work date's midnight counts on the next date.
      const midnight = options.overnightToStartDay === false && options.timeZone ? zonedInstant(addDays(date, 1), 0, options.timeZone) : Number.POSITIVE_INFINITY;
      const add = (on: string, from: number, to: number) => {
        if (to <= from) return;
        const windows = adjustment.paid === false ? requestCompensatoryWindows : overtimeWindows;
        if (adjustment.paid !== false) overtime.set(on, (overtime.get(on) ?? 0) + minutes(from, to));
        windows.set(on, [...(windows.get(on) ?? []), { start: new Date(from), end: new Date(to) }]);
      };
      // Pair actual records before attributing the approved window to dates. In particular,
      // an overnight pair is not lost by splitting it into two single-punch dates first.
      const first = options.timeZone ? zonedInstant(date, 0, options.timeZone) : -Infinity;
      const until = options.timeZone ? zonedInstant(addDays(localDate(end, options.timeZone), 1), 0, options.timeZone) : Infinity;
      const recorded = requiresOvertimePunches ? [...(options.recordedPunches ?? []), ...correctedPunches]
        .filter(punch => punch.time.getTime() >= first && punch.time.getTime() < until) : [];
      const spans = requiresOvertimePunches ? recordedOvertimeSpans({start,end}, recorded, options.punchPairing, options.timeZone) : [{start,end}];
      if (adjustment.paid === false && adjustment.sourceRequestId) {
        const credits=requestCompensatoryCredits.get(date)??[];
        const credit=credits.find(credit=>credit.requestId === adjustment.sourceRequestId)??{requestId:adjustment.sourceRequestId,minutes:0};
        if (!credits.includes(credit)) credits.push(credit);
        credit.minutes+=spans.reduce((sum,span)=>sum+minutes(span.start,span.end),0);
        requestCompensatoryCredits.set(date,credits);
      }
      for (const span of spans) {
        add(date, span.start, Math.min(span.end, midnight));
        if (span.end > midnight) add(addDays(date, 1), Math.max(span.start, midnight), span.end);
      }
    } else if (adjustment.type === "business_trip") {
      businessTrips.set(date, [...(businessTrips.get(date) ?? []), { start: adjustment.checkIn, end: adjustment.checkOut, ...(adjustment.sourceRequestId ? {sourceRequestId:adjustment.sourceRequestId} : {}), ...requirement }]);
    } else if (adjustment.type === "explanation") {
      const times = [adjustment.checkIn, adjustment.checkOut].filter((value): value is Date => value !== null);
      if (times.length > 0) explanations.set(date, [...(explanations.get(date) ?? []), ...times]);
    } else if (adjustment.type === "work_regime" && adjustment.before) {
      const allowance = adjustment.before as Partial<WorkRegimeAllowance>;
      if (typeof allowance.late === "number" && typeof allowance.early === "number" && typeof allowance.total === "number" && typeof allowance.flexible === "boolean") {
        workRegimes.set(date, { late: allowance.late, early: allowance.early, total: allowance.total, flexible: allowance.flexible });
      }
    }
  }
  const explanationCheckins = new Set(correctedPunches
    .filter(punch => punch.direction === "in").map(punch => punch.time.getTime()));
  const explanationCheckouts = new Set(correctedPunches
    .filter(punch => punch.direction === "out").map(punch => punch.time.getTime()));
  return { absences, overtime, overtimeWindows, requestCompensatoryWindows, requestCompensatoryCredits,
    explanations, explanationCheckins, explanationCheckouts, businessTrips, workRegimes };
}

function toManualOverride(adjustment: {
  punchesSet: boolean;
  checkIn: Date | null;
  checkOut: Date | null;
  workUnits: Prisma.Decimal | null;
  status: ManualOverride["status"];
  overtimeMinutes?: number | null;
  workedMinutes?: number | null;
  lateMinutes?: number | null;
  earlyMinutes?: number | null;
}): ManualOverride {
  return {
    ...(adjustment.punchesSet ? { checkIn: adjustment.checkIn, checkOut: adjustment.checkOut } : {}),
    workUnits: adjustment.workUnits === null ? null : Number(adjustment.workUnits),
    status: adjustment.status,
    overtimeMinutes: adjustment.overtimeMinutes ?? null,
    workedMinutes: adjustment.workedMinutes ?? null,
    lateMinutes: adjustment.lateMinutes ?? null,
    earlyMinutes: adjustment.earlyMinutes ?? null
  };
}

function toRow(day: EmployeeDay) {
  const result = day.result!;
  // The request handler already credits these minutes. They belong in template
  // sources, but must never be posted again by syncCompensatoryLeave (shift OT).
  const requestNb = result.requestCompensatorySpans ?? [];
  const compensatoryMinutes = (result.compensatoryMinutes ?? 0) + requestNb.reduce((sum, span) => sum + Math.round((Date.parse(span.end) - Date.parse(span.start)) / 60_000), 0);
  const compensatorySpans = result.compensatorySpans === null ? null : [...(result.compensatorySpans ?? []), ...requestNb];
  return {
    shiftId: result.shiftId,
    scheduledStart: result.scheduledStart,
    scheduledEnd: result.scheduledEnd,
    checkIn: result.checkIn,
    checkOut: result.checkOut,
    workedMinutes: result.workedMinutes,
    lateMinutes: result.lateMinutes,
    earlyMinutes: result.earlyMinutes,
    outsideShiftMinutes: result.outsideShiftMinutes,
    nightMinutes: result.nightMinutes,
    overtimeMinutes: result.overtimeMinutes,
    otNormalDayMinutes: result.overtimeByKind.normalDay,
    otNormalNightMinutes: result.overtimeByKind.normalNight,
    otRestDayMinutes: result.overtimeByKind.restDay,
    otRestNightMinutes: result.overtimeByKind.restNight,
    otHolidayDayMinutes: result.overtimeByKind.holidayDay,
    otHolidayNightMinutes: result.overtimeByKind.holidayNight,
    workUnits: new Prisma.Decimal(result.workUnits),
    paidLeaveUnits: new Prisma.Decimal(result.paidLeaveUnits),
    status: result.status,
    flags: result.flags,
    holidayType: day.holidayType,
    punchCount: day.punchCount,
    policySnapshot: { shiftCode: day.shiftCode, ...day.policy, templateSourceVersion: 1, templateShiftCarry:result.templateShiftCarry??null, templateOverHours:result.templateOverHours??null, compensatoryMinutes,compensatorySpans,overtimeSpans:result.overtimeSpans===undefined?null:result.overtimeSpans, missionCredits:result.missionCredits===undefined?[]:result.missionCredits, shiftParts: day.shiftParts ?? [] } as Prisma.InputJsonValue
  };
}

type StoredFigures = Omit<ReturnType<typeof toRow>, "workUnits" | "paidLeaveUnits" | "policySnapshot"> & {
  workUnits: Prisma.Decimal | number;
  paidLeaveUnits: Prisma.Decimal | number;
  policySnapshot: unknown;
};

const time = (value: Date | null) => value?.getTime() ?? null;

// jsonb reorders object keys, so snapshots are compared with sorted keys.
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as object)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson((value as Record<string, unknown>)[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

// Whether a recalculation changed the day's figures; unchanged days keep their last change source.
export function sameFigures(stored: StoredFigures, next: ReturnType<typeof toRow>) {
  return (
    stored.shiftId === next.shiftId &&
    time(stored.scheduledStart) === time(next.scheduledStart) &&
    time(stored.scheduledEnd) === time(next.scheduledEnd) &&
    time(stored.checkIn) === time(next.checkIn) &&
    time(stored.checkOut) === time(next.checkOut) &&
    stored.workedMinutes === next.workedMinutes &&
    stored.lateMinutes === next.lateMinutes &&
    stored.earlyMinutes === next.earlyMinutes &&
    stored.outsideShiftMinutes === next.outsideShiftMinutes &&
    stored.nightMinutes === next.nightMinutes &&
    stored.overtimeMinutes === next.overtimeMinutes &&
    stored.otNormalDayMinutes === next.otNormalDayMinutes &&
    stored.otNormalNightMinutes === next.otNormalNightMinutes &&
    stored.otRestDayMinutes === next.otRestDayMinutes &&
    stored.otRestNightMinutes === next.otRestNightMinutes &&
    stored.otHolidayDayMinutes === next.otHolidayDayMinutes &&
    stored.otHolidayNightMinutes === next.otHolidayNightMinutes &&
    Number(stored.workUnits) === Number(next.workUnits) &&
    Number(stored.paidLeaveUnits) === Number(next.paidLeaveUnits) &&
    stored.status === next.status &&
    stored.flags.join(",") === next.flags.join(",") &&
    stored.holidayType === next.holidayType &&
    stored.punchCount === next.punchCount
  );
}

export function sameSnapshot(stored: Pick<StoredFigures, "policySnapshot">, next: Pick<ReturnType<typeof toRow>, "policySnapshot">) {
  return stableJson(stored.policySnapshot) === stableJson(next.policySnapshot);
}
