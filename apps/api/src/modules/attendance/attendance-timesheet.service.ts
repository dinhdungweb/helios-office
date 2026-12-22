import { holidayFor } from "../shifts/holiday-scope";
import { contractPayPeriods } from "../contracts/contract-salary-periods";
import { mealOrderBy, mealOrganizationScope, matchesMealFilter } from "./meal-sort";
import { loadTimesheetLeave, type TimesheetLeaveDay } from "./timesheet-leave";
import { effectivePlanDay } from "../shifts/assignment-plan";
import { loadAssignmentPlans } from "../shifts/assignment-plan-loader";
import { planPersonSelect } from "../shifts/assignment-plan";
import {attendanceTerms} from "../employees/attendance-terms";
import { assignmentFacts, shiftTypeTimeline, templateContractFacts, templateEmploymentDays, templateSalaryFacts, templateSegments, templateSplitModes } from "./attendance-template-segments";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import type { AttendanceDayStatus, Prisma } from "@prisma/client";
import { emptyOvertimeByKind, type OvertimeByKind } from "./engine/attendance-engine";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { pageArgs, paginated } from "../../common/pagination/list-query";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import type { AuthenticatedUser } from "../auth/auth.types";
import { datesBetween, resolveDayShift } from "../shifts/shift-resolver";
import { requiredMinutesFor } from "../shifts/shift-rules";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import { AttendanceConfirmationService } from "./attendance-confirmation.service";
import { AttendancePeriodService } from "./attendance-period.service";
import { StandardWorkdayService } from "./standard-workdays.service";
import type { TimesheetQueryDto } from "./attendance-query.dto";
import { addDays, isoWeekday, localDate, zonedInstant } from "./engine/zoned-time";
import { attendanceTabFilterWhere, parseAttendanceTabFilter } from "./attendance-tab-filter";

// Monthly timesheet (AT-16), like 1Office's Bảng chấm công: one row per person in scope, one cell
// per day from the engine's results (future days show the scheduled shift), and month totals.

export const TIMESHEET_PERMISSIONS = [
  "permission.attendance-timesheets.view",
  "permission.attendance-timesheets.manage",
  "permission.attendance.view",
  "permission.attendance.manage"
];

const WORK_STATUSES = new Set<AttendanceDayStatus>(["on_time", "late", "early_leave", "late_and_early", "missing_checkin", "missing_checkout", "absent"]);

const dbDate = (date: string) => new Date(`${date}T00:00:00.000Z`);
const isoDate = (value: Date) => value.toISOString().slice(0, 10);
const round2 = (value: number) => Math.round(value * 100) / 100;

export type TimesheetCell = {
  date: string;
  employed: boolean;
  // null when the day has no result yet (future, or not calculated).
  id: string | null;
  status: AttendanceDayStatus | null;
  shiftCode: string | null;
  shiftColor: string | null;
  checkIn: Date | null;
  checkOut: Date | null;
  workedMinutes: number;
  workUnits: number;
  paidLeaveUnits: number;
  holidayUnits: number;
  leavePaidUnits: number;
  leaveUnpaidUnits: number;
  leave: TimesheetLeaveDay[];
  lateMinutes: number;
  earlyMinutes: number;
  outsideShiftMinutes: number;
  overtimeMinutes: number;
  // AT-59: those minutes by day type and day / night hours.
  overtimeByKind: OvertimeByKind;
  // AT-41: overtime minutes as units at the day's shift ratio, for "Tổng công (bao gồm làm thêm)".
  overtimeUnits: number;
  adjusted: boolean;
  needsExplanation: boolean;
};

@Injectable()
export class AttendanceTimesheetService {
  @Inject(PiiCipherService) private readonly pii!: PiiCipherService;
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService,
    private readonly calculation: AttendanceCalculationService,
    private readonly periods: AttendancePeriodService,
    private readonly confirmations: AttendanceConfirmationService,
    private readonly standards: StandardWorkdayService
  ) {}

  async monthly(user: AuthenticatedUser, query: TimesheetQueryDto) {
    const scope = await this.dataScope.resolve(user, TIMESHEET_PERMISSIONS);
    return this.build(scope, query, true);
  }

  // The whole month for an export (AT-18): every person in the scope, no paging.
  async fullMonth(scope: ResolvedScope, query: Pick<TimesheetQueryDto, "month" | "departmentId">) {
    return this.build(scope, query, false);
  }

  private async calculationProgress(where: Prisma.EmployeeWhereInput, from: string, to: string, today: string, timeZone: string) {
    const last = to < today ? to : today;
    if (last < from) return 100;
    const [people, computed, pending] = await Promise.all([
      this.prisma.employee.findMany({ where, select: { startDate: true, endDate: true } }),
      this.prisma.attendanceDay.count({ where: { employee: where, workDate: { gte: dbDate(from), lte: dbDate(last) } } }),
      this.prisma.attendanceRecalcJob.count({ where: { status: { in: ["queued", "running"] }, from: { lte: dbDate(to) }, to: { gte: dbDate(from) } } })
    ]);
    const expected = people.reduce((sum, person) => {
      const start = [from, localDate(person.startDate.getTime(), timeZone)].sort()[1];
      const end = person.endDate ? [last, localDate(person.endDate.getTime(), timeZone)].sort()[0] : last;
      return sum + (end >= start ? datesBetween(start, end).length : 0);
    }, 0);
    return calculationProgress(expected, computed, pending > 0);
  }

  private async build(scope: ResolvedScope, query: TimesheetQueryDto, paged: boolean) {
    const policy = await this.calculation.getPolicy();
    const timeZone = policy.timezone;
    const today = localDate(Date.now(), timeZone);
    const month = query.month ?? today.slice(0, 7);
    const [year, monthNumber] = month.split("-").map(Number);
    if (!year || monthNumber < 1 || monthNumber > 12) throw new BadRequestException("Tháng phải có dạng YYYY-MM.");
    const from = `${month}-01`;
    const to = addDays(`${addDays(from, 31).slice(0, 7)}-01`, -1);
    const dates = datesBetween(from, to);
    // AT-57: a custom tab's filter (Phòng ban thuộc includes sub-departments).
    const tabFilter = parseAttendanceTabFilter(query.filter);
    const tabWhere = tabFilter.length
      ? attendanceTabFilterWhere(tabFilter, await this.prisma.department.findMany({ select: { id: true, parentId: true } }))
      : {};

    const baseWhere: Prisma.EmployeeWhereInput = {
      AND: [
        this.dataScope.employeeWhere(scope),
        query.departmentId ? { departmentId: query.departmentId } : {},
        tabWhere,
        query.q ? { OR: [{ fullName: { contains: query.q, mode: "insensitive" } }, { code: { contains: query.q, mode: "insensitive" } }] } : {},
        // Everyone employed at some point in the month, people who left during it included.
        { startDate: { lt: new Date(zonedInstant(addDays(to, 1), 0, timeZone)) } },
        { OR: [{ endDate: null }, { endDate: { gte: new Date(zonedInstant(from, 0, timeZone)) } }] }
      ]
    };
    const mealFilter = {departmentId:query.mealDepartmentId, positionId:query.positionId};
    const where = await mealOrganizationScope(this.prisma,baseWhere,mealFilter,from,
      policy.timesheetSplit?.includes("department_position") ? (person,changes)=>{
        const segments = splitSegments(from,to,changes,["department_position"],person);
        return segments.length > 1 ? segments : [person];
      } : undefined);
    const { skip, take } = paged ? pageArgs(query) : { skip: undefined, take: undefined };
    const [total, employees, departmentPeople] = await Promise.all([
      this.prisma.employee.count({ where }),
      this.prisma.employee.findMany({
        where,
        select: { ...planPersonSelect, standardWorkdays:policy.timesheetSplit?.some(mode=>mode==="standard"||mode==="job_standard")??false, profileData:policy.timesheetSplit?.includes("work_form")??false, position: { select: { id: true, name: true } }, startDate: true, endDate: true, department: { select: { id: true, name: true, defaultShiftId: true } } },
        orderBy: mealOrderBy(query) ?? [{ department: { name: "asc" } }, { code: "asc" }],
        skip,
        take
      }),
      paged ? this.prisma.employee.findMany({
        where: { AND: [
          this.dataScope.employeeWhere(scope),
          { startDate: { lt: new Date(zonedInstant(addDays(to, 1), 0, timeZone)) } },
          { OR: [{ endDate: null }, { endDate: { gte: new Date(zonedInstant(from, 0, timeZone)) } }] }
        ] },
        select: { department: { select: { id: true, name: true } } },
        distinct: ["departmentId"],
        orderBy: { department: { name: "asc" } }
      }) : Promise.resolve([])
    ]);
    const ids = employees.map((employee) => employee.id);
    const progress = paged ? await this.calculationProgress(where, from, to, today, timeZone) : null;

    const [results, assignments, holidays, shifts, period, answers, confirmationCounts, standardOf] = await Promise.all([
      this.prisma.attendanceDay.findMany({
        where: { employeeId: { in: ids }, workDate: { gte: dbDate(from), lte: dbDate(to) } },
        include: { shift: { select: { code: true, color: true } } }
      }),
      this.prisma.shiftAssignment.findMany({ where: { employeeId: { in: ids }, date: { gte: dbDate(from), lte: dbDate(to) } }, select: { employeeId: true, date: true, shiftId: true, updatedAt: true } }),
      this.prisma.holiday.findMany({ where: { date: { gte: dbDate(from), lte: dbDate(to) } } }),
      this.prisma.shift.findMany(),
      this.periods.view(month),
      this.confirmations.byEmployee(month, ids),
      this.confirmations.counts(month, this.dataScope.employeeWhere(scope)),
      this.standards.resolverFor(month)
    ]);
    const splitModes = (policy.timesheetSplit ?? []).filter(mode => mode !== "none");
    // Additional company options must also affect exports that use build().
    const extraModes = templateSplitModes({splitMode:"default"}, splitModes)
      .filter(mode=>["standard","position_salary","allowance","contract","job_standard","work_form","shift_type"].includes(mode));
    const kinds = [...(extraModes.includes("position_salary") ? ["salary" as const] : []),
      ...(extraModes.includes("allowance") ? ["allowance" as const] : [])];
    const [payProfiles,contracts] = await Promise.all([
      ids.length && kinds.length ? this.prisma.salaryProfile.findMany({
        where:{employeeId:{in:ids},effectiveFrom:{lte:dbDate(to)},OR:[{effectiveTo:null},{effectiveTo:{gte:dbDate(from)}}]},
        select:{employeeId:true,sourceType:true,sourceId:true,effectiveFrom:true,effectiveTo:true,lines:{
          where:{component:{kind:{in:kinds}}},select:{amount:true,component:{select:{id:true,kind:true}}}
        }},orderBy:[{effectiveFrom:"desc"},{createdAt:"desc"},{id:"desc"}]
      }) : [],
      ids.length && (extraModes.includes("work_form")||extraModes.includes("contract")) ? this.prisma.contract.findMany({
        where:{employeeId:{in:ids},startDate:{lte:dbDate(to)},status:{in:["active","superseded","terminated"]}},
        select:{id:true,employeeId:true,startDate:true,endDate:true,terminatedAt:true,workMode:true,
          appendices:{select:{effectiveFrom:true,effectiveTo:true,changes:true}}}
      }) : []
    ]);
    const pay = await contractPayPeriods(this.prisma, payProfiles, dbDate(from));
    // AT-41 "Theo cấp bậc": a job title belongs to a level, so a title change may change the level.
    const jobTitles = splitModes.includes("level")
      ? await this.prisma.jobTitle.findMany({ select: { id: true, level: { select: { id: true, name: true } } } })
      : [];
    const levelByTitle = new Map(jobTitles.map(({ id, level }) => [id, level]));
    const levelOf = (jobTitleId: string | null) => (jobTitleId ? levelByTitle.get(jobTitleId) ?? null : null);
    const [plans, leaveData, historyRows] = await Promise.all([
      loadAssignmentPlans(this.prisma, from, to),
      loadTimesheetLeave(this.prisma, ids, from, to, timeZone),
      // AT-41 Tách dòng: changes that start inside the month (the 1st does not split).
      splitModes.length
        ? this.prisma.employeeWorkHistory.findMany({ where: { employeeId: { in: ids }, effectiveDate: { gt: dbDate(from) } }, orderBy: [{ effectiveDate: "asc" },{createdAt:"asc"}], select: { employeeId: true, kind: true, effectiveDate: true, before: true, after: true } })
        : Promise.resolve([])
    ]);
    const factsForPlan=assignmentFacts(plans);
    const history = new Map<string, SplitChange[]>();
    for (const row of historyRows) history.set(row.employeeId, [...(history.get(row.employeeId) ?? []), { date: isoDate(row.effectiveDate), kind: row.kind, before: row.before as SplitTerms | null, after: row.after as SplitTerms | null }]);
    const resultByCell = new Map(results.map((result) => [`${result.employeeId}:${isoDate(result.workDate)}`, result]));
    const assignmentByCell = new Map(assignments.map((assignment) => [`${assignment.employeeId}:${isoDate(assignment.date)}`, assignment]));
    const holidayByDate = new Map(holidays.map((holiday) => [isoDate(holiday.date), holiday]));
    const shiftsById = new Map(shifts.map((shift) => [shift.id, shift]));
    const defaultShift = policy.defaultShiftId ? shiftsById.get(policy.defaultShiftId) : undefined;
    const defaultMinutes = defaultShift ? requiredMinutesFor(defaultShift) : 0;
    const fallbackRatio = defaultShift && defaultMinutes > 0 ? Number(defaultShift.sourceWorkUnits ?? defaultShift.workUnits) / defaultMinutes : 1 / 480;

    const rows = employees.flatMap((employee) => {
      const startDate = localDate(employee.startDate.getTime(), timeZone);
      const endDate = employee.endDate ? localDate(employee.endDate.getTime(), timeZone) : null;
      let standardUnits = 0;
      let standardMinutes = 0;
      // AT-41: per-day schedule standard, so a split row gets the standard of its own days.
      const dayStandard = new Map<string, { units: number; minutes: number }>();

      const typesByDate = new Map<string,string[]>();
      const cells: TimesheetCell[] = dates.map((date) => {
        const key = `${employee.id}:${date}`;
        const holiday = holidayFor(holidayByDate.get(date), employee);
        const employed = date >= startDate && (!endDate || date <= endDate);
        const assignment = assignmentByCell.get(key);
        const plan = effectivePlanDay(plans, employee, date, today, assignment, timeZone);
        const resolved = employed
          ? resolveDayShift({
              date,
              assignment: plan ? { shiftId: plan.shiftIds[0] ?? null } : assignment ? { shiftId: assignment.shiftId } : undefined,
              departmentDefaultShiftId: employee.department.defaultShiftId,
              companyDefaultShiftId: policy.defaultShiftId,
              workWeekdays: policy.workWeekdays,
              holiday
            })
          : { shiftId: null, source: "none" as const };
        const shift = resolved.shiftId ? shiftsById.get(resolved.shiftId) : undefined;
        const dayShifts = shift ? (plan?.shiftIds ?? [shift.id]).flatMap(id => { const item = shiftsById.get(id); return item ? [item] : []; }) : [];
        if(extraModes.includes("shift_type")&&shift)typesByDate.set(date,[factsForPlan(plan?.planId,true).SHIFT_TYPE]);
        const dayUnits = dayShifts.reduce((total, item) => total + Number(item.sourceWorkUnits ?? item.workUnits), 0);
        const dayMinutes = dayShifts.reduce((total, item) => total + requiredMinutesFor(item), 0);
        if (shift && !(holiday && holiday.type !== "compensatory_workday")) {
          standardUnits += dayUnits;
          standardMinutes += dayMinutes;
          dayStandard.set(date, { units: dayUnits, minutes: dayMinutes });
        }

        const result = resultByCell.get(key);
        const leave = employed ? leaveData.byDay.get(key) ?? [] : [];
        const totalPaid = result ? Number(result.paidLeaveUnits) : 0;
        const holidayDay = result?.status === "holiday" || Boolean((result?.holidayType ?? holiday?.type) && (result?.holidayType ?? holiday?.type) !== "compensatory_workday");
        const approvedPaid = leave.filter(l => l.paid).reduce((sum, l) => sum + l.units, 0);
        // The stored result remains the source of payable units. This only splits its labels.
        const leavePaidUnits = holidayDay ? Math.min(totalPaid, approvedPaid) : totalPaid;
        return {
          date,
          employed,
          id: result?.id ?? null,
          status: result?.status ?? null,
          shiftCode: (result?.policySnapshot as { shiftCode?: string } | null)?.shiftCode ?? result?.shift?.code ?? (plan?.shiftIds.map(id => shiftsById.get(id)?.code).filter(Boolean).join(" + ") || shift?.code) ?? null,
          shiftColor: result?.shift?.color ?? shift?.color ?? null,
          checkIn: result?.checkIn ?? null,
          checkOut: result?.checkOut ?? null,
          workedMinutes: result?.workedMinutes ?? 0,
          workUnits: result ? Number(result.workUnits) : 0,
          paidLeaveUnits: totalPaid,
          holidayUnits: round2(totalPaid - leavePaidUnits),
          leavePaidUnits: round2(leavePaidUnits),
          leaveUnpaidUnits: round2(leave.filter(l => !l.paid).reduce((sum, l) => sum + l.units, 0)),
          leave,
          lateMinutes: result?.lateMinutes ?? 0,
          earlyMinutes: result?.earlyMinutes ?? 0,
          outsideShiftMinutes: result?.outsideShiftMinutes ?? 0,
          overtimeMinutes: result?.overtimeMinutes ?? 0,
          overtimeByKind: {
            normalDay: result?.otNormalDayMinutes ?? 0,
            normalNight: result?.otNormalNightMinutes ?? 0,
            restDay: result?.otRestDayMinutes ?? 0,
            restNight: result?.otRestNightMinutes ?? 0,
            holidayDay: result?.otHolidayDayMinutes ?? 0,
            holidayNight: result?.otHolidayNightMinutes ?? 0
          },
          overtimeUnits: overtimeUnits(result?.overtimeMinutes ?? 0, dayUnits, dayMinutes, fallbackRatio),
          adjusted: result?.flags.includes("adjusted") ?? false,
          needsExplanation: result?.flags.includes("needs_explanation") ?? false
        };
      });

      const nightByDate = results.filter((result) => result.employeeId === employee.id).map((result) => [isoDate(result.workDate), result.nightMinutes] as const);
      const changes = history.get(employee.id) ?? [];
      const days=dates.filter(date=>date>=startDate&&(!endDate||date<=endDate));
      const states=templateEmploymentDays(days,{
        ...attendanceTerms(employee),department:employee.department,position:employee.position??null,
        jobTitle:employee.jobTitleId?{id:employee.jobTitleId,name:""}:null
      },changes);
      const standardForDate=(date:string,scheduled:{units:number;minutes:number})=>{
        const state=states.get(date);
        const base=standardOf({departmentId:state?.department.id??employee.department.id,positionId:state?state.position?.id??null:employee.position?.id??null},scheduled);
        const units=state?.standardWorkdays;
        if(base.ruleId||units==null||!(extraModes.includes("standard")||extraModes.includes("job_standard")))return base;
        return {...base,units,hours:round2(units/fallbackRatio/60),mode:"fixed" as const,ruleName:"Công chuẩn nhân sự"};
      };
      const rowFor = (segment: TimesheetSegment | null) => {
      const inSegment = (date: string) => !segment || (date >= segment.from && date <= segment.to);
      const rowCells = segment ? cells.map((cell) => (inSegment(cell.date) ? cell : outsideSegment(cell))) : cells;
      const segmentStandard = [...dayStandard].filter(([date]) => inSegment(date)).reduce((total, [, day]) => ({ units: total.units + day.units, minutes: total.minutes + day.minutes }), { units: 0, minutes: 0 });
      const worked = rowCells.filter((cell) => cell.status !== null);
      const sum = (pick: (cell: TimesheetCell) => number) => worked.reduce((totalValue, cell) => totalValue + pick(cell), 0);
      // AT-25: the group's rule decides; without one it is what the schedule gives.
      const department = segment?.department ?? { id: employee.department.id, name: employee.department.name };
      const position = segment ? segment.position : employee.position ?? null;
      const standard = standardForDate(segment&&segment.from>days[0]?segment.from:days[0], segment ? segmentStandard : { units: standardUnits, minutes: standardMinutes });
      const nightMinutes = nightByDate.filter(([date]) => inSegment(date)).reduce((totalValue, [, minutes]) => totalValue + minutes, 0);
      return {
        employee: { id: employee.id, code: employee.code, fullName: employee.fullName, position, department, level: segment ? segment.level : levelOf(employee.jobTitleId ?? null) },
        // AT-41 Tách dòng: the days this row covers; null = the whole month.
        segment: segment ? { from: segment.from, to: segment.to } : null,
        confirmation: answers.get(employee.id) ?? null,
        leavePeriod: leaveData.periods.get(employee.id)!,
        leaveTotals: Object.fromEntries(leaveData.reasons.map(reason => [reason.code, round2(rowCells.reduce((sum, cell) => sum + cell.leave.filter(l => l.code === reason.code).reduce((total, l) => total + l.units, 0), 0))])),
        cells: rowCells,
        totals: {
          lateCount: worked.filter((cell) => cell.lateMinutes > 0).length,
          lateMinutes: sum((cell) => cell.lateMinutes),
          earlyCount: worked.filter((cell) => cell.earlyMinutes > 0).length,
          earlyMinutes: sum((cell) => cell.earlyMinutes),
          missingPunchCount: worked.filter((cell) => cell.status === "missing_checkin" || cell.status === "missing_checkout").length,
          absentDays: worked.filter((cell) => cell.status === "absent").length,
          shiftUnits: round2(sum((cell) => cell.workUnits)),
          holidayUnits: round2(sum((cell) => cell.holidayUnits)),
          paidLeaveUnits: round2(sum((cell) => cell.leavePaidUnits)),
          unpaidLeaveUnits: round2(sum((cell) => cell.leaveUnpaidUnits)),
          nightHours: round2(nightMinutes / 60),
          outsideHours: round2(sum((cell) => cell.outsideShiftMinutes) / 60),
          // LV-18: overtime approved on requests.
          overtimeHours: round2(sum((cell) => cell.overtimeMinutes) / 60),
          // AT-59: the same hours by day type and day / night, as 1Office reports them.
          overtimeByKind: {
            normalDay: round2(sum((cell) => cell.overtimeByKind.normalDay) / 60),
            normalNight: round2(sum((cell) => cell.overtimeByKind.normalNight) / 60),
            restDay: round2(sum((cell) => cell.overtimeByKind.restDay) / 60),
            restNight: round2(sum((cell) => cell.overtimeByKind.restNight) / 60),
            holidayDay: round2(sum((cell) => cell.overtimeByKind.holidayDay) / 60),
            holidayNight: round2(sum((cell) => cell.overtimeByKind.holidayNight) / 60)
          },
          standardUnits: standard.units,
          standardHours: standard.hours,
          standardMode: standard.mode,
          standardRule: standard.ruleName,
          workedHours: round2(sum((cell) => cell.workedMinutes) / 60),
          totalUnits: round2(sum((cell) => cell.workUnits + cell.paidLeaveUnits)),
          workingDays: worked.filter((cell) => cell.status !== null && WORK_STATUSES.has(cell.status)).length
        }
      };
      };
      const boundaries: string[] = [];
      const profiles=pay.filter(row=>row.employeeId===employee.id);
      const terms=contracts.filter(row=>row.employeeId===employee.id);
      if(extraModes.length){
        const types = shiftTypeTimeline(days,date=>typesByDate.get(date)??[]);
        const salaryAt = templateSalaryFacts(profiles,
          v=>String(this.pii.decryptAmount(v,{table:"SalaryProfileLine",column:"amount"})));
        const more = templateSegments(days,states,extraModes,(date,state)=>({
          ...templateContractFacts(terms,date,state.workMode,from),level:"",allowance:salaryAt(date).allowance,salary:salaryAt(date).salary,shift_type:types.get(date),
          standard:String(standardForDate(date,
            {units:standardUnits,minutes:standardMinutes}).units)
        }));
        boundaries.push(...more.slice(1).map(row=>row.from));
      }
      // Only fall back to legacy history events when there is no effective
      // profile. An unrelated salary update is not an allowance change.
      const eventModes=splitModes.filter(mode=>!(mode==="salary"&&profiles.length || mode==="contract"&&terms.length));
      const segments = splitSegments(from, to, changes, eventModes,
        { department: { id: employee.department.id, name: employee.department.name }, position: employee.position ?? null, jobTitleId: employee.jobTitleId ?? null }, levelOf, boundaries);
      return segments.length > 1 ? segments.map(rowFor) : [rowFor(null)];
    });

    return {
      month,
      from,
      to,
      today,
      display: policy.timesheetDisplay,
      // AT-50 Định dạng thời gian.
      timeFormat: policy.timeFormat,
      // AT-41: Tách dòng chấm công, shown on the Chi tiết tab.
      split: splitModes,
      // AT-57: 1Office "Tiến trình tính công: x%" under the board title.
      progress,
      period,
      confirmations: confirmationCounts,
      leaveReasons: leaveData.reasons,
      departments: [...new Map(departmentPeople.map((person) => [person.department.id, { id: person.department.id, name: person.department.name }])).values()],
      dates: dates.map((date) => {
        const holiday = holidayFor(holidayByDate.get(date));
        return { date, weekday: isoWeekday(date), holiday: holiday ? { name: holiday.name, type: holiday.type } : null };
      }),
      ...paginated(rows.filter(row=>matchesMealFilter(row.employee,mealFilter)), total, query)
    };
  }
}

// AT-57: share of the days that should already have a result (each person's employed days up to
// today) that do; while a recalculation covering the month is queued or running it stays below 100.
export function calculationProgress(expected: number, computed: number, pending: boolean) {
  const percent = expected ? Math.min(100, Math.floor((computed * 100) / expected)) : 100;
  return pending ? Math.min(percent, 99) : percent;
}

// AT-41: a day's overtime in units, at that day's shift ratio (units per minute); a day without a
// shift uses the company default shift, else 1 công = 8 giờ.
export function overtimeUnits(minutes: number, dayUnits: number, dayMinutes: number, fallbackRatio: number) {
  if (minutes <= 0) return 0;
  const ratio = dayUnits > 0 && dayMinutes > 0 ? dayUnits / dayMinutes : fallbackRatio;
  return Math.round(minutes * ratio * 100) / 100;
}

// AT-41 "Tách dòng chấm công của nhân sự" (1Office): one row per stretch of the month between changes.
type Ref = { id: string; name: string } | null;
type SplitTerms = { department?: Ref; position?: Ref; jobTitle?: Ref; contract?: unknown } & Record<string, unknown>;
export type SplitChange = { date: string; kind: string; before: SplitTerms | null; after: SplitTerms | null };
export type TimesheetSegment = { from: string; to: string; department: { id: string; name: string } | null; position: Ref; level: Ref };
// AT-41 "Theo cấp bậc": the level a job title belongs to (JobTitle.level), for rows split by level.
export type LevelLookup = (jobTitleId: string | null) => Ref;

const refId = (value: unknown) => (value && typeof value === "object" && "id" in value ? String((value as { id: unknown }).id) : null);

function movesDepartmentOrPosition(change: SplitChange) {
  if (!change.before || !change.after) return false;
  return (["department", "position"] as const).some((key) => key in change.after! && refId(change.after![key]) !== refId(change.before![key]));
}

function movesLevel(change: SplitChange, levelOf: LevelLookup) {
  if (!change.before || !change.after || !("jobTitle" in change.after)) return false;
  return refId(levelOf(refId(change.after.jobTitle))) !== refId(levelOf(refId(change.before.jobTitle ?? null)));
}

export function splitSegments(from: string, to: string, changes: SplitChange[], modes: string[],
  current: { department: { id: string; name: string }; position: Ref; jobTitleId?: string | null },
  levelOf: LevelLookup = () => null, boundaries: string[] = []): TimesheetSegment[] {
  const relevant = changes.filter((change) =>
    change.date > from && change.date <= to && (
      (modes.includes("department_position") && movesDepartmentOrPosition(change)) ||
      (modes.includes("level") && movesLevel(change, levelOf)) ||
      (modes.includes("contract") && change.kind === "contract") ||
      (modes.includes("salary") && change.kind === "salary_change")
    ));
  if (relevant.length === 0 && !boundaries.length) return [];
  const moves = relevant.filter(movesDepartmentOrPosition);
  const levelMoves = relevant.filter((change) => movesLevel(change, levelOf));
  // Where the person was on the 1st: before the first move of the month, else where they are now.
  const first = moves[0]?.before;
  let department = (first && "department" in first ? (first.department as Ref) : null) ?? current.department;
  let position = first && "position" in first ? (first.position as Ref) : current.position;
  const firstLevel = levelMoves[0]?.before;
  let level = firstLevel && "jobTitle" in firstLevel ? levelOf(refId(firstLevel.jobTitle)) : levelOf(current.jobTitleId ?? null);
  const starts = [...new Set([...relevant.map((change) => change.date), ...boundaries])].sort();
  const segments: TimesheetSegment[] = [];
  let start = from;
  for (const date of starts) {
    segments.push({ from: start, to: addDays(date, -1), department, position, level });
    for (const move of moves.filter((change) => change.date === date)) {
      if ("department" in move.after! && move.after!.department) department = move.after!.department as { id: string; name: string };
      if ("position" in move.after!) position = (move.after!.position as Ref) ?? null;
    }
    for (const move of levelMoves.filter((change) => change.date === date)) level = levelOf(refId(move.after!.jobTitle));
    start = date;
  }
  segments.push({ from: start, to, department, position, level });
  return segments;
}

// A day outside a split row: blank on that row, like a day before hire.
function outsideSegment(cell: TimesheetCell): TimesheetCell {
  return {
    ...cell, employed: false, id: null, status: null, checkIn: null, checkOut: null, workedMinutes: 0, workUnits: 0, paidLeaveUnits: 0,
    holidayUnits: 0, leavePaidUnits: 0, leaveUnpaidUnits: 0, leave: [], lateMinutes: 0, earlyMinutes: 0, outsideShiftMinutes: 0,
    overtimeMinutes: 0, overtimeByKind: emptyOvertimeByKind(), overtimeUnits: 0, adjusted: false, needsExplanation: false
  };
}
