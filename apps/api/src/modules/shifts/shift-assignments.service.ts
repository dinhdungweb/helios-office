import { calendarRows, dayMap } from "../shifts/holiday-calendar";
import {canReadSalaryFieldFilters} from "../employee-fields/employee-salary-filter-access";
import {canReadEmployeeCustomFields} from "../employee-fields/employee-field-access";
import {Inject} from "@nestjs/common";
import {EmployeeFieldsService} from "../employee-fields/employee-fields.service";
import {canReadTemplateHrFilters} from "../attendance/attendance-template-hr-filters";
import {loadTemplateSubjects} from "../attendance/attendance-template-filter-facts";
import { ScheduleSummaryService } from "./schedule-summary.service";
import { attendanceTemplateViewerWhere, visibleAttendanceTemplates } from "../attendance/attendance-template-access";
import { effectivePlanDay, planScopeContains, type PlanConfig } from "./assignment-plan";
import { loadAssignmentPlans } from "./assignment-plan-loader";
import { planPersonSelect } from "./assignment-plan";
import { BadRequestException, Injectable, NotFoundException, Optional } from "@nestjs/common";
import { EmployeeStatus, JobCatalogStatus, Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { AttendancePeriodService } from "../attendance/attendance-period.service";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { boardProgress } from "../attendance/attendance-coverage";
import { addDays, localDate } from "../attendance/engine/zoned-time";
import { parseCalendarDate } from "./holidays.service";
import { planBulkCells, previewBulk, type BulkCell, type BulkRule } from "./shift-bulk";
import { patternDays } from "./shift-patterns.service";
import { dayOffMark, datesBetween, resolveDayShift } from "./shift-resolver";
import { requiredMinutesFor } from "./shift-rules";
import { MAX_BULK_DAYS, type AssignShiftsDto, type CalendarAssignmentsDto, type BulkAssignDto, type ClearAssignmentsDto, type MyScheduleQueryDto, type ScheduleQueryDto } from "./shift-assignments.dto";
import { ATTENDANCE_READ_PERMISSIONS, ATTENDANCE_SETUP_PERMISSION } from "./shifts.controller";

const MAX_RANGE_DAYS = 62;
const MAX_CELLS = 5000;
const MAX_BULK_CELLS = 20000;

const dateKey = (date: Date) => date.toISOString().slice(0, 10);

function chunk<T>(items: T[], size: number) {
  const groups: T[][] = [];
  for (let index = 0; index < items.length; index += size) groups.push(items.slice(index, index + size));
  return groups;
}

// Shift scheduling (AT-07): the week/month grid and per-person, per-date assignments. Everyone you
// schedule must be in your data scope for the attendance setup permission; people outside it are
// reported as missing.
@Injectable()
export class ShiftAssignmentsService {
 @Optional() @Inject(EmployeeFieldsService) private readonly customFields?:EmployeeFieldsService;
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService,
    private readonly audit: AuditService,
    private readonly recalc: AttendanceRecalcService,
    private readonly periods: AttendancePeriodService,
    @Optional() private readonly summaries?: ScheduleSummaryService
  ) {}

  async schedule(user: AuthenticatedUser, query: ScheduleQueryDto) {
    const dates = this.range(query.from, query.to);
    const scope = await this.dataScope.resolve(user, ATTENDANCE_READ_PERMISSIONS);
    const canManage = user.account?.adminRole === "system_admin" || user.account?.effectivePermissionKeys?.includes(ATTENDANCE_SETUP_PERMISSION);
    const writeScope = canManage ? await this.dataScope.resolve(user, [ATTENDANCE_SETUP_PERMISSION]) : null;
    const from = parseCalendarDate(query.from);
    const to = parseCalendarDate(query.to);

    const template = query.templateId ? await this.prisma.attendanceTemplate.findFirst({
      where: { AND: [{ id: query.templateId, active: true }, visibleAttendanceTemplates(user,await canReadTemplateHrFilters(this.dataScope,user),await canReadEmployeeCustomFields(this.dataScope,user),await canReadSalaryFieldFilters(this.dataScope,user))] }
    }) : null;
    if (query.templateId && !template) throw new NotFoundException("Mẫu bảng công không tồn tại hoặc bạn không có quyền xem.");
    const templateWhere: Prisma.EmployeeWhereInput[] = template ? [
      await loadTemplateSubjects(this.prisma,template, query.from, query.to,undefined,this.customFields),
      await attendanceTemplateViewerWhere(this.prisma, user, template,
        await this.prisma.department.findMany({ select: { id: true, name: true, code: true, parentId: true, permissionStructure: true } }))
    ] : [];

    const memberships = await this.templateMembers(user, query);
    const [employees, assignments, holidays, policy, shifts] = await Promise.all([
      this.prisma.employee.findMany({
        where: {
          AND: [
            this.dataScope.employeeWhere(scope),
            ...templateWhere,
            query.departmentId ? { departmentId: query.departmentId } : {},
            // People still employed at some point in the range.
            { startDate: { lte: to } },
            { OR: [{ endDate: null }, { endDate: { gte: from } }] },
            { status: { not: EmployeeStatus.resigned } }
          ]
        },
        select: { ...planPersonSelect, jobTitle: { select: { id: true, name: true } }, position: { select: { id: true, name: true } }, department: { select: { id: true, name: true, defaultShiftId: true, parent: { select: { name: true } } } } },
        orderBy: [{ department: { name: "asc" } }, { code: "asc" }]
      }),
      this.prisma.shiftAssignment.findMany({
        where: { date: { gte: from, lte: to } },
        select: { id: true, employeeId: true, date: true, shiftId: true, note: true, updatedAt: true }
      }),
      calendarRows(this.prisma,from,to),
      this.prisma.attendancePolicy.findUnique({ where: { id: "default" } }),
      this.prisma.shift.findMany({ orderBy: [{ status: "asc" }, { startMinute: "asc" }] })
    ]);

    const plans = await loadAssignmentPlans(this.prisma, query.from, query.to);
    const today = localDate(Date.now(), policy?.timezone ?? "Asia/Ho_Chi_Minh");
    const assignmentByCell = new Map(assignments.map((assignment) => [`${assignment.employeeId}:${dateKey(assignment.date)}`, assignment]));


    const grid = {
      from: query.from,
      to: query.to,
      shifts: shifts.map((shift) => ({
        id: shift.id,
        code: shift.code,
        name: shift.name,
        color: shift.color,
        workUnits: Number(shift.workUnits),
        requiredMinutes: requiredMinutesFor(shift),
        startMinute: shift.startMinute,
        endMinute: shift.endMinute,
        status: shift.status
      })),
      holidays: [...dayMap(holidays).values()].map((holiday) => ({ date: dateKey(holiday.date), name: holiday.name, type: holiday.type })),
      employees: employees.map((employee) => ({
        id: employee.id,
        code: employee.code,
        fullName: employee.fullName,
        position: employee.position ?? null,
        jobTitle: employee.jobTitle ?? null,
        ...(memberships ? { templateIds: memberships.filter(({ people }) => people.has(employee.id)).map(({ id }) => id) } : {}),
        startDate: employee.startDate ? localDate(employee.startDate.getTime(), policy?.timezone ?? "Asia/Ho_Chi_Minh") : null,
        endDate: employee.endDate ? localDate(employee.endDate.getTime(), policy?.timezone ?? "Asia/Ho_Chi_Minh") : null,
        department: { id: employee.department.id, name: employee.department.name, parentName: employee.department.parent?.name ?? null },
        days: dates.map((date) => {
          const assignment = assignmentByCell.get(`${employee.id}:${date}`);
          const plan = effectivePlanDay(plans, employee, date, today, assignment, policy?.timezone ?? "Asia/Ho_Chi_Minh");
          const holiday = dayMap(holidays,employee).get(date);
          const resolved = resolveDayShift({
            date,
            assignment: plan ? { shiftId: plan.shiftIds[0] ?? null } : assignment ? { shiftId: assignment.shiftId } : undefined,
            departmentDefaultShiftId: employee.department.defaultShiftId,
            companyDefaultShiftId: policy?.defaultShiftId,
            workWeekdays: policy?.workWeekdays ?? [1, 2, 3, 4, 5],
            holiday
          });
          const shiftIds = plan?.shiftIds ?? (resolved.shiftId ? [resolved.shiftId] : []);
          const planConfig = plan && plans.find((row) => row.id === plan.planId)?.config as PlanConfig | undefined;
          // Scheduled for that very day: "Ca kíp", a support shift, or a shift set on the single date.
          const setForDay = planConfig ? planConfig.category === "rotating" || planConfig.kind === "mobile" : resolved.source === "assignment";
          const mark = setForDay ? null : dayOffMark(holiday, shiftIds.length > 0 || plan?.kind === "auto");
          return { date, ...(holiday && mark !== null ? { holiday: { name: holiday.name, mark } } : {}), ...resolved, shiftIds, plan: plan ? { ...plan, canEdit: !!writeScope && planScopeContains(writeScope, plans.find(p => p.id === plan.planId)!.scope as { level: string; departmentIds?: string[]; employeeIds?: string[] }) } : null, assignmentId: plan ? null : assignment?.id ?? null, note: plan?.title ?? assignment?.note ?? null };
        })
      }))
    };
    if (!this.summaries) return grid;
    const [summaries, progress] = await Promise.all([
      this.summaries.load(query.from, query.to, grid.employees, grid.shifts, policy?.workWeekdays ?? [1, 2, 3, 4, 5], template?.standardRules),
      // "Tiến trình tính công" under the board's heading, counted like the timesheet does.
      boardProgress(this.prisma, { id: { in: employees.map(({ id }) => id) } }, query.from, query.to, today, policy?.timezone ?? "Asia/Ho_Chi_Minh")
    ]);
    return { ...grid, progress, employees: grid.employees.map((employee) => ({ ...employee, summary: summaries.get(employee.id) })) };
  }

  // "Loại bảng công" in the search panel: who belongs to each asked-for template the viewer may open.
  private async templateMembers(user: AuthenticatedUser, { memberOf, from, to }: ScheduleQueryDto) {
    if (!memberOf) return null;
    const [templates, departments] = await Promise.all([
      this.prisma.attendanceTemplate.findMany({ where: { AND: [
        { id: { in: memberOf.split(",") }, active: true },
        visibleAttendanceTemplates(user, await canReadTemplateHrFilters(this.dataScope, user), await canReadEmployeeCustomFields(this.dataScope, user), await canReadSalaryFieldFilters(this.dataScope, user))
      ] } }),
      this.prisma.department.findMany({ select: { id: true, name: true, code: true, parentId: true, permissionStructure: true } })
    ]);
    return Promise.all(templates.map(async (template) => {
      const people = await this.prisma.employee.findMany({
        where: { AND: [
          await loadTemplateSubjects(this.prisma, template, from, to, undefined, this.customFields),
          await attendanceTemplateViewerWhere(this.prisma, user, template, departments)
        ] },
        select: { id: true }
      });
      return { id: template.id, people: new Set(people.map(({ id }) => id)) };
    }));
  }

  async assign(user: AuthenticatedUser, dto: AssignShiftsDto) {
    this.limitCells(dto.employeeIds.length, dto.dates.length);
    await this.periods.assertOpen(dto.dates);
    await this.assertInScope(user, dto.employeeIds);

    if (dto.shiftId) {
      const shift = await this.prisma.shift.findUnique({ where: { id: dto.shiftId }, select: { status: true } });
      if (!shift || shift.status !== JobCatalogStatus.active) {
        throw new BadRequestException("Chỉ xếp được ca đang hoạt động.");
      }
    }

    const actorId = user.account?.employeeId ?? undefined;
    const dates = dto.dates.map(parseCalendarDate);
    const current = await this.prisma.shiftAssignment.findMany({
      where: { employeeId: { in: dto.employeeIds }, date: { in: dates } },
      select: { employeeId: true, date: true, shiftId: true, createdAt: true }
    });
    const taken = new Set(current.map((row) => `${row.employeeId}:${dateKey(row.date)}`));
    await this.assertScheduleLimits(
      dto.employeeIds.flatMap((employeeId) => dto.dates.filter((date) => !taken.has(`${employeeId}:${date}`))),
      current.filter((row) => row.shiftId !== (dto.shiftId ?? null))
    );
    await this.prisma.$transaction(
      dto.employeeIds.flatMap((employeeId) =>
        dates.map((date) =>
          this.prisma.shiftAssignment.upsert({
            where: { employeeId_date: { employeeId, date } },
            create: { employeeId, date, shiftId: dto.shiftId, note: dto.note ?? null, createdById: actorId },
            update: { shiftId: dto.shiftId, note: dto.note ?? null }
          })
        )
      )
    );
    await this.writeAudit("shift_assignment.assign", "ShiftAssignment", "bulk", null, {
      employeeIds: dto.employeeIds,
      dates: dto.dates,
      shiftId: dto.shiftId
    }, actorId);
    await this.recalc.scheduleChanged(dto.employeeIds, dto.dates, actorId);

    return { assigned: dto.employeeIds.length * dto.dates.length };
  }

  // Back to the department/company default on those dates.
  async clear(user: AuthenticatedUser, dto: ClearAssignmentsDto) {
    this.limitCells(dto.employeeIds.length, dto.dates.length);
    await this.periods.assertOpen(dto.dates);
    await this.assertInScope(user, dto.employeeIds);

    const where = { employeeId: { in: dto.employeeIds }, date: { in: dto.dates.map(parseCalendarDate) } };
    await this.assertScheduleLimits([], await this.prisma.shiftAssignment.findMany({ where, select: { employeeId: true, date: true, createdAt: true } }));
    const result = await this.prisma.shiftAssignment.deleteMany({ where });
    await this.writeAudit("shift_assignment.clear", "ShiftAssignment", "bulk", null, { employeeIds: dto.employeeIds, dates: dto.dates }, user.account?.employeeId ?? undefined);
    await this.recalc.scheduleChanged(dto.employeeIds, dto.dates, user.account?.employeeId ?? undefined);
    return { cleared: result.count };
  }

  // AT-09: the signed-in person's own shifts, for their attendance calendar. Needs no attendance
  // permission; days outside their employment carry no shift.
  async mySchedule(user: AuthenticatedUser, query: MyScheduleQueryDto) {
    const dates = this.range(query.from, query.to);
    const employeeId = user.account?.employeeId;
    if (!employeeId) throw new NotFoundException("Tài khoản chưa gắn với hồ sơ nhân sự.");

    const from = parseCalendarDate(query.from);
    const to = parseCalendarDate(query.to);
    const [employee, assignments, holidays, policy, shifts] = await Promise.all([
      this.prisma.employee.findUnique({
        where: { id: employeeId },
        select: { ...planPersonSelect, department: { select: { defaultShiftId: true } } }
      }),
      this.prisma.shiftAssignment.findMany({ where: { employeeId, date: { gte: from, lte: to } }, select: { date: true, shiftId: true, note: true, updatedAt: true } }),
      calendarRows(this.prisma,from,to),
      this.prisma.attendancePolicy.findUnique({ where: { id: "default" } }),
      this.prisma.shift.findMany()
    ]);
    if (!employee) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");

    const plans = await loadAssignmentPlans(this.prisma, query.from, query.to);
    const today = localDate(Date.now(), policy?.timezone ?? "Asia/Ho_Chi_Minh");
    const timeZone = policy?.timezone ?? "Asia/Ho_Chi_Minh";
    const startDate = localDate(employee.startDate.getTime(), timeZone);
    const endDate = employee.endDate ? localDate(employee.endDate.getTime(), timeZone) : null;
    const assignmentByDate = new Map(assignments.map((assignment) => [dateKey(assignment.date), assignment]));

    const shiftsById = new Map(shifts.map((shift) => [shift.id, shift]));

    return {
      from: query.from,
      to: query.to,
      days: dates.map((date) => {
        const holiday = dayMap(holidays,employee).get(date);
        const assignment = assignmentByDate.get(date);
        const employed = date >= startDate && (!endDate || date <= endDate);
        const plan = effectivePlanDay(plans, employee, date, today, assignment, policy?.timezone ?? "Asia/Ho_Chi_Minh");
        const resolved = employed
          ? resolveDayShift({
              date,
              assignment: plan ? { shiftId: plan.shiftIds[0] ?? null } : assignment ? { shiftId: assignment.shiftId } : undefined,
              departmentDefaultShiftId: employee.department.defaultShiftId,
              companyDefaultShiftId: policy?.defaultShiftId,
              workWeekdays: policy?.workWeekdays ?? [1, 2, 3, 4, 5],
              holiday
            })
          : { shiftId: null, source: "none" as const };
        const selected = (plan?.shiftIds ?? (resolved.shiftId ? [resolved.shiftId] : [])).flatMap(id => { const item = shiftsById.get(id); return item ? [item] : []; }).sort((a,b) => a.startMinute - b.startMinute);
        const primary = selected[0];
        const last = selected.reduce((last, item) => (item.endMinute <= item.startMinute ? item.endMinute + 1440 : item.endMinute) > (last.endMinute <= last.startMinute ? last.endMinute + 1440 : last.endMinute) ? item : last, primary);
        const shift = primary ? { ...primary, code: selected.map(item => item.code).join(" + "), name: selected.map(item => item.name).join(" + "), endMinute: last.endMinute, workUnits: selected.reduce((n,item) => n + Number(item.workUnits),0) } : undefined;
        return {
          date,
          employed,
          source: resolved.source,
          note: plan?.title ?? assignment?.note ?? null,
          shifts: (plan?.shiftIds ?? (resolved.shiftId ? [resolved.shiftId] : [])).flatMap(id => { const s = shiftsById.get(id); return s ? [{ id: s.id, code: s.code, name: s.name, startMinute: s.startMinute, endMinute: s.endMinute }] : []; }),
          supportDepartmentId: plan?.departmentId ?? null,
          autoAttendance: plan?.autoAttendance ?? false,
          holiday: holiday ? { name: holiday.name, type: holiday.type, paid: holiday.paid } : null,
          shift: shift
            ? {
                id: shift.id,
                code: shift.code,
                name: shift.name,
                type: shift.type,
                color: shift.color,
                startMinute: shift.startMinute,
                endMinute: shift.endMinute,
                breakStartMinute: shift.breakStartMinute,
                breakEndMinute: shift.breakEndMinute,
                requiredMinutes: selected.reduce((n,item) => n + requiredMinutesFor(item),0),
                workUnits: Number(shift.workUnits)
              }
            : null
        };
      })
    };
  }

  // AT-08: one shift on chosen weekdays, or a repeating pattern, over a date range for people and
  // whole departments in scope. `preview` only counts; `overwrite: false` keeps existing assignments.
  async bulk(user: AuthenticatedUser, dto: BulkAssignDto) {
    parseCalendarDate(dto.from);
    parseCalendarDate(dto.to);
    if (dto.to < dto.from) throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu.");
    if (datesBetween(dto.from, dto.to).length > MAX_BULK_DAYS) throw new BadRequestException(`Xếp tối đa ${MAX_BULK_DAYS} ngày một lần.`);
    if (!dto.employeeIds?.length && !dto.departmentIds?.length) throw new BadRequestException("Chọn ít nhất một nhân sự hoặc phòng ban.");
    await this.periods.assertRangeOpen(dto.from, dto.to);
    if (dto.employeeIds?.length) await this.assertInScope(user, dto.employeeIds);

    const rule = await this.bulkRule(dto);
    const scope = await this.dataScope.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    const from = parseCalendarDate(dto.from);
    const to = parseCalendarDate(dto.to);
    const [policy, employees] = await Promise.all([
      this.prisma.attendancePolicy.findUnique({ where: { id: "default" }, select: { timezone: true } }),
      this.prisma.employee.findMany({
        where: {
          AND: [
            this.dataScope.employeeWhere(scope),
            { OR: [{ id: { in: dto.employeeIds ?? [] } }, { departmentId: { in: dto.departmentIds ?? [] } }] },
            { status: { not: EmployeeStatus.resigned } },
            { startDate: { lte: to } },
            { OR: [{ endDate: null }, { endDate: { gte: from } }] }
          ]
        },
        select: { id: true, startDate: true, endDate: true }
      })
    ]);
    const timeZone = policy?.timezone ?? "Asia/Ho_Chi_Minh";

    const cells = planBulkCells(
      employees.map((employee) => ({
        id: employee.id,
        startDate: localDate(employee.startDate.getTime(), timeZone),
        endDate: employee.endDate ? localDate(employee.endDate.getTime(), timeZone) : null
      })),
      dto.from,
      dto.to,
      rule
    );
    if (cells.length > MAX_BULK_CELLS) {
      throw new BadRequestException(`Mỗi lần xếp tối đa ${MAX_BULK_CELLS} ô (người × ngày), lần này là ${cells.length}. Hãy chia nhỏ khoảng ngày hoặc nhóm người.`);
    }

    const existingRows = await this.prisma.shiftAssignment.findMany({
      where: { employeeId: { in: employees.map((employee) => employee.id) }, date: { gte: from, lte: to } },
      select: { employeeId: true, date: true, shiftId: true, createdAt: true }
    });
    const existing = new Map(existingRows.map((row) => [`${row.employeeId}:${dateKey(row.date)}`, row.shiftId]));
    const counts = previewBulk(cells, existing);
    const overwrite = dto.overwrite ?? true;
    const summary = { ...counts, employees: employees.length, written: counts.create + (overwrite ? counts.overwrite : 0) };
    if (dto.preview) return { ...summary, saved: false };

    const key = (cell: BulkCell) => `${cell.employeeId}:${cell.date}`;
    const replaced = overwrite ? cells.filter((cell) => existing.has(key(cell)) && existing.get(key(cell)) !== cell.shiftId) : [];
    const created = cells.filter((cell) => !existing.has(key(cell)));
    const replacedKeys = new Set(replaced.map(key));
    await this.assertScheduleLimits(
      created.map((cell) => cell.date),
      existingRows.filter((row) => replacedKeys.has(`${row.employeeId}:${dateKey(row.date)}`))
    );
    const actorId = user.account?.employeeId ?? undefined;
    const rows = [...created, ...replaced].map((cell) => ({
      employeeId: cell.employeeId,
      date: parseCalendarDate(cell.date),
      shiftId: cell.shiftId,
      note: dto.note ?? null,
      createdById: actorId
    }));

    const byEmployee = new Map<string, Date[]>();
    replaced.forEach((cell) => byEmployee.set(cell.employeeId, [...(byEmployee.get(cell.employeeId) ?? []), parseCalendarDate(cell.date)]));
    const deletes = [...byEmployee.entries()].map(([employeeId, dates]) => ({ employeeId, date: { in: dates } }));

    await this.prisma.$transaction([
      ...chunk(deletes, 200).map((group) => this.prisma.shiftAssignment.deleteMany({ where: { OR: group } })),
      ...chunk(rows, 5000).map((group) => this.prisma.shiftAssignment.createMany({ data: group, skipDuplicates: true }))
    ]);
    await this.writeAudit("shift_assignment.bulk", "ShiftAssignment", "bulk", null, {
      from: dto.from,
      to: dto.to,
      mode: dto.mode,
      shiftId: dto.shiftId,
      patternId: dto.patternId,
      weekdays: dto.weekdays,
      employeeIds: dto.employeeIds,
      departmentIds: dto.departmentIds,
      overwriteExisting: overwrite,
      ...summary
    }, actorId);
    const written = [...created, ...replaced];
    await this.recalc.scheduleChanged([...new Set(written.map((cell) => cell.employeeId))], [...new Set(written.map((cell) => cell.date))], actorId);

    return { ...summary, saved: true };
  }

  // AT-31: validate every cell before the single transaction; never leave half a form saved.
  async calendar(user: AuthenticatedUser, dto: CalendarAssignmentsDto) {
    if (!dto.title.trim()) throw new BadRequestException("Nhập tiêu đề phân ca.");
    if (!dto.cells.length || dto.cells.length > MAX_CELLS) throw new BadRequestException(`Mỗi lần xếp từ 1 đến ${MAX_CELLS} ô.`);
    const keys = dto.cells.map((cell) => `${cell.employeeId}:${cell.date}`);
    if (new Set(keys).size !== keys.length) throw new BadRequestException("Một nhân sự chỉ được chọn một ca trong cùng ngày.");
    const employeeIds = [...new Set(dto.cells.map((cell) => cell.employeeId))];
    const dates = [...new Set(dto.cells.map((cell) => cell.date))].sort();
    dates.forEach(parseCalendarDate);
    if (datesBetween(dates[0], dates[dates.length - 1]).length > MAX_BULK_DAYS) throw new BadRequestException("Xếp tối đa 366 ngày một lần.");
    await this.assertInScope(user, employeeIds);
    await this.assertActiveShifts(dto.cells.flatMap((cell) => cell.shiftId ? [cell.shiftId] : []));
    await this.periods.assertOpen(dates);
    const [employees, policy, existing] = await Promise.all([
      this.prisma.employee.findMany({ where: { id: { in: employeeIds } }, select: { id: true, startDate: true, endDate: true, status: true } }),
      this.prisma.attendancePolicy.findUnique({ where: { id: "default" }, select: { timezone: true } }),
      this.prisma.shiftAssignment.findMany({ where: { employeeId: { in: employeeIds }, date: { in: dates.map(parseCalendarDate) } }, select: { employeeId: true, date: true, shiftId: true, createdAt: true } })
    ]);
    const timezone = policy?.timezone ?? "Asia/Ho_Chi_Minh";
    const byId = new Map(employees.map((employee) => [employee.id, employee]));
    for (const cell of dto.cells) {
      const employee = byId.get(cell.employeeId);
      if (!employee || employee.status === EmployeeStatus.resigned || cell.date < localDate(employee.startDate.getTime(), timezone) || (employee.endDate && cell.date > localDate(employee.endDate.getTime(), timezone))) {
        throw new BadRequestException("Có ngày phân ca nằm ngoài thời gian làm việc của nhân sự.");
      }
    }
    const previous = new Map(existing.map((row) => [`${row.employeeId}:${dateKey(row.date)}`, row]));
    const changed = dto.cells.filter((cell) => !previous.has(`${cell.employeeId}:${cell.date}`) || previous.get(`${cell.employeeId}:${cell.date}`)?.shiftId !== cell.shiftId);
    await this.assertScheduleLimits(
      changed.filter((cell) => !previous.has(`${cell.employeeId}:${cell.date}`)).map((cell) => cell.date),
      changed.flatMap((cell) => { const old = previous.get(`${cell.employeeId}:${cell.date}`); return old ? [old] : []; })
    );
    const actorId = user.account?.employeeId ?? undefined;
    await this.prisma.$transaction(changed.map((cell) => this.prisma.shiftAssignment.upsert({
      where: { employeeId_date: { employeeId: cell.employeeId, date: parseCalendarDate(cell.date) } },
      create: { employeeId: cell.employeeId, date: parseCalendarDate(cell.date), shiftId: cell.shiftId, note: dto.title.trim(), createdById: actorId },
      update: { shiftId: cell.shiftId, note: dto.title.trim() }
    })));
    await this.writeAudit("shift_assignment.calendar", "ShiftAssignment", "calendar", null, { title: dto.title.trim(), cells: dto.cells, written: changed.length }, actorId);
    if (changed.length) await this.recalc.scheduleChanged([...new Set(changed.map((cell) => cell.employeeId))], [...new Set(changed.map((cell) => cell.date))], actorId);
    return { assigned: changed.length, employees: employeeIds.length };
  }

  private async bulkRule(dto: BulkAssignDto): Promise<BulkRule> {
    if (dto.mode === "shift") {
      if (dto.shiftId === undefined) throw new BadRequestException("Chọn ca hoặc ngày nghỉ.");
      if (dto.shiftId) await this.assertActiveShifts([dto.shiftId]);
      return { kind: "shift", shiftId: dto.shiftId, weekdays: dto.weekdays ?? [] };
    }

    const pattern = await this.prisma.shiftPattern.findUnique({ where: { id: dto.patternId! } });
    if (!pattern || pattern.status !== JobCatalogStatus.active) throw new NotFoundException("Không tìm thấy mẫu xếp ca.");
    const days = patternDays(pattern);
    await this.assertActiveShifts(days.filter((day): day is string => day !== null));
    return { kind: "pattern", days, anchor: dto.from };
  }

  private async assertActiveShifts(ids: string[]) {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return;
    const active = await this.prisma.shift.count({ where: { id: { in: unique }, status: JobCatalogStatus.active } });
    if (active !== unique.length) throw new BadRequestException("Chỉ xếp được ca đang hoạt động.");
  }

  async remove(user: AuthenticatedUser, id: string) {
    const assignment = await this.prisma.shiftAssignment.findUnique({ where: { id } });
    if (!assignment) throw new NotFoundException(`Shift assignment ${id} was not found`);
    await this.periods.assertOpen([dateKey(assignment.date)]);
    await this.assertInScope(user, [assignment.employeeId]);
    await this.assertScheduleLimits([], [assignment]);

    await this.prisma.shiftAssignment.delete({ where: { id } });
    await this.writeAudit("shift_assignment.delete", "ShiftAssignment", id, { ...assignment, date: dateKey(assignment.date) }, null, user.account?.employeeId ?? undefined);
    await this.recalc.scheduleChanged([assignment.employeeId], [dateKey(assignment.date)], user.account?.employeeId ?? undefined);
    return { id, deleted: true };
  }

  async setDepartmentDefault(user: AuthenticatedUser, departmentId: string, shiftId: string | null) {
    const scope = await this.dataScope.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    const department = await this.prisma.department.findUnique({ where: { id: departmentId }, select: { id: true, defaultShiftId: true } });

    if (!department || !this.dataScope.departmentInScope(scope, departmentId)) {
      throw new NotFoundException(`Department ${departmentId} was not found`);
    }
    if (shiftId) {
      const shift = await this.prisma.shift.findUnique({ where: { id: shiftId }, select: { status: true } });
      if (!shift || shift.status !== JobCatalogStatus.active) throw new BadRequestException("Ca mặc định phải là một ca đang hoạt động.");
    }

    const updated = await this.prisma.department.update({
      where: { id: departmentId },
      data: { defaultShiftId: shiftId },
      select: { id: true, name: true, defaultShiftId: true }
    });
    await this.writeAudit("department.default_shift", "Department", departmentId, department, updated, user.account?.employeeId ?? undefined);
    if (department.defaultShiftId !== shiftId) {
      const people = await this.prisma.employee.findMany({ where: { departmentId }, select: { id: true } });
      await this.recalc.rulesChanged("department_default", user.account?.employeeId ?? undefined, people.map((person) => person.id));
    }
    return updated;
  }

  private range(from: string, to: string) {
    parseCalendarDate(from);
    parseCalendarDate(to);
    if (to < from) throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu.");
    const dates = datesBetween(from, to);
    if (dates.length > MAX_RANGE_DAYS) throw new BadRequestException(`Xem tối đa ${MAX_RANGE_DAYS} ngày một lần.`);
    return dates;
  }

  private limitCells(employees: number, dates: number) {
    if (employees * dates > MAX_CELLS) {
      throw new BadRequestException(`Mỗi lần xếp tối đa ${MAX_CELLS} ô (người × ngày). Hãy chia nhỏ.`);
    }
  }

  // AT-28, like 1Office: shifts may be scheduled at most N days ahead, and an assignment may be
  // changed or removed only within N days of being created. Unset limits allow anything.
  // `newDates` are dates of cells to create (one per cell, repeats allowed); `changed` are
  // existing cells about to be replaced or removed.
  private async assertScheduleLimits(newDates: string[], changed: Array<{ date: Date; createdAt: Date }>) {
    const policy = await this.prisma.attendancePolicy.findUnique({
      where: { id: "default" },
      select: { shiftCreateAheadDays: true, shiftEditWindowDays: true }
    });
    if (!policy) return;
    const label = (date: string) => date.split("-").reverse().join("/");
    // As 1Office: "tính từ ngày sớm nhất trong phân ca" — one assignment may span at most N days
    // after its earliest date.
    if (typeof policy.shiftCreateAheadDays === "number" && newDates.length > 0) {
      const sorted = [...newDates].sort();
      const last = addDays(sorted[0], policy.shiftCreateAheadDays);
      const tooFar = sorted.filter((date) => date > last);
      if (tooFar.length > 0) {
        throw new BadRequestException(
          `Mỗi lần chỉ xếp ca tối đa ${policy.shiftCreateAheadDays} ngày tính từ ngày sớm nhất (${label(sorted[0])} → ${label(last)}); ngày ${label(tooFar[0])} quá xa.`
        );
      }
    }
    if (typeof policy.shiftEditWindowDays === "number" && changed.length > 0) {
      const oldest = Date.now() - policy.shiftEditWindowDays * 86_400_000;
      const frozen = changed.filter((row) => row.createdAt.getTime() < oldest).map((row) => dateKey(row.date)).sort();
      if (frozen.length > 0) {
        throw new BadRequestException(
          `Phân ca chỉ sửa được trong ${policy.shiftEditWindowDays} ngày kể từ lúc tạo; ${frozen.length} ô đã quá hạn (ví dụ ngày ${label(frozen[0])}).`
        );
      }
    }
  }

  private async assertInScope(user: AuthenticatedUser, employeeIds: string[]) {
    const scope = await this.dataScope.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    const visible = await this.prisma.employee.count({ where: { AND: [{ id: { in: employeeIds } }, this.dataScope.employeeWhere(scope)] } });
    if (visible !== employeeIds.length) {
      throw new NotFoundException("Một số nhân sự không tồn tại hoặc ngoài phạm vi của bạn.");
    }
  }

  private async writeAudit(action: string, entityType: string, entityId: string, before: unknown, after: unknown, actorId?: string) {
    const json = (value: unknown) => (value === null ? undefined : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue));
    await this.prisma.auditLog.create({
      data: { ...this.audit.contextFields(), actorId, action, entityType, entityId, beforeValue: json(before), afterValue: json(after) }
    });
  }
}
