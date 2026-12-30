import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { IsOptional, IsUUID } from "class-validator";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EmployeeFieldsService } from "../employee-fields/employee-fields.service";
import { canReadEmployeeCustomFields } from "../employee-fields/employee-field-access";
import { canReadSalaryFieldFilters } from "../employee-fields/employee-salary-filter-access";
import {
  attendanceTemplateViewerWhere,
  visibleAttendanceTemplates,
} from "../attendance/attendance-template-access";
import {
  COMPANY_ATTENDANCE_TEMPLATE_ID,
  COMPANY_ATTENDANCE_TEMPLATE_NAME,
} from "../attendance/attendance-template-bootstrap";
import { loadTemplateSubjects } from "../attendance/attendance-template-filter-facts";
import { openAttendanceReport } from "../attendance/attendance-template-finance";
import { canReadTemplateHrFilters, usesTemplateHrFilters } from "../attendance/attendance-template-hr-filters";
import { shiftMoreRows } from "../attendance/attendance-template-shiftmore";
import { currentViewerGroups } from "../attendance/attendance-template-viewer-groups";
import { AttendanceTemplateService } from "../attendance/attendance-template.service";
import { loadTimesheetLeave } from "../attendance/timesheet-leave";
import { localDate } from "../attendance/engine/zoned-time";
import { ownEmployeeId } from "./my-profile.service";
import {
  profileMetrics,
  profilePeriods,
  profilePeriodTotals,
  type ProfilePeriod,
  type ProfileReportRow,
} from "./profile-attendance";

export class ProfileAttendanceQuery {
  @IsOptional() @IsUUID() boardId?: string;
}
const iso = (date: Date) => date.toISOString().slice(0, 10);
const unavailable = () => new NotFoundException("Không tìm thấy bảng công của hồ sơ này.");

@Injectable()
export class ProfileAttendanceService {
  constructor(
    private readonly db: PrismaService,
    private readonly templates: AttendanceTemplateService,
    private readonly scopes: DataScopeService,
    private readonly pii: PiiCipherService,
    private readonly fields: EmployeeFieldsService,
  ) {}

  // The /me route cannot supply a target. Administrative callers have already
  // established both HR access and attendance scope for this exact employee.
  async read(user: AuthenticatedUser, query: ProfileAttendanceQuery, targetId?: string) {
    const personal = targetId === undefined;
    const employeeId = targetId ?? ownEmployeeId(user);
    const [person, policy] = await Promise.all([
      this.db.employee.findUniqueOrThrow({
        where: { id: employeeId },
        select: { code: true, startDate: true, endDate: true },
      }),
      this.db.attendancePolicy.findUniqueOrThrow({
        where: { id: "default" },
        select: { timezone: true, personalTimesheetMonths: true },
      }),
    ]);
    const today = localDate(Date.now(), policy.timezone);
    const start = localDate(person.startDate.getTime(), policy.timezone);
    const end = person.endDate ? localDate(person.endDate.getTime(), policy.timezone) : today;
    const limit = personal ? policy.personalTimesheetMonths : 0;
    const [access, departments] = await Promise.all([
      personal ? null : this.adminBoards(user),
      personal
        ? []
        : this.db.department.findMany({
            select: { id: true, name: true, parentId: true, permissionStructure: true, isManagementUnit: true },
          }),
    ]);
    const templates = await this.db.attendanceTemplate.findMany({
      where: { AND: [{ active: true }, access?.where ?? {}] },
      select: {
        id: true,
        name: true,
        fromDay: true,
        toDay: true,
        endNextMonth: true,
        effectiveFrom: true,
        effectiveTo: true,
        createdById: true,
        viewerRules: true,
        subjectMode: true,
        matchMode: true,
        employeeIds: true,
        departmentIds: true,
        positionIds: true,
        jobTitleIds: true,
        criteriaGroups: true,
        includeSecondary: true,
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    const [saved, days, changes, extensions] = await Promise.all([
      this.db.attendanceTemplatePeriod.findMany({
        where: { templateId: { in: templates.map((t) => t.id) }, month: { lte: today.slice(0, 7) } },
        select: { templateId: true, month: true, from: true, to: true, lockedAt: true, employeeIds: true },
      }),
      limit
        ? []
        : this.db.attendanceDay.findMany({
            where: { employeeId, workDate: { lte: new Date(today) } },
            select: { workDate: true },
          }),
      limit
        ? []
        : this.db.attendanceAdjustment.findMany({
            where: {
              employeeId,
              revokedAt: null,
              workDate: { lte: new Date(today) },
              type: { in: ["business_trip", "leave", "overtime"] },
            },
            select: { workDate: true, type: true },
          }),
      this.db.request.findMany({
        where: {
          requesterId: employeeId,
          type: "shift_extension",
          status: "approved",
          fromDate: { lte: new Date(today) },
          toDate: { gte: new Date(start) },
        },
        select: { id: true, requesterId: true, code: true, payload: true, updatedAt: true },
      }),
    ]);
    // An approved shift extension may be the only activity of a period.
    const dates = new Set([...days, ...changes].map((d) => iso(d.workDate)));
    if (!limit) for (const key of shiftMoreRows(extensions, start, today).keys()) dates.add(key.slice(-10));
    const workDates = [...dates];
    const candidates: { id: string; name: string; periods: ProfilePeriod[] }[] = [];
    for (const template of templates) {
      if (access && !access.hr && usesTemplateHrFilters(template.criteriaGroups)) continue;
      const periods = profilePeriods(
        template,
        workDates,
        saved
          .filter((p) => p.templateId === template.id)
          .map((p) => ({
            month: p.month,
            from: iso(p.from),
            to: iso(p.to),
            lockedAt: p.lockedAt,
            member: p.employeeIds.includes(employeeId),
          })),
        today,
        limit,
        start,
        end,
      );
      if (!periods.length) continue;
      if (!personal) {
        const rule = await attendanceTemplateViewerWhere(this.db, user, template, departments);
        if (
          Object.keys(rule).length &&
          !(await this.db.employee.count({ where: { AND: [{ id: employeeId }, rule] } }))
        )
          continue;
      }
      let allowed = periods.some((p) => p.locked);
      // Find a membership witness for the menu. Each live report checks that
      // period again, including criteria that depend on employment history.
      for (const p of periods) {
        if (allowed) break;
        if (template.subjectMode === "list") {
          allowed = template.employeeIds.includes(employeeId);
          break;
        }
        const subjects = await loadTemplateSubjects(this.db, template, p.from, p.to, [employeeId], this.fields);
        allowed = !!(await this.db.employee.count({ where: { AND: [{ id: employeeId }, subjects] } }));
      }
      if (allowed) candidates.push({ id: template.id, name: template.name, periods });
    }
    const boards = candidates.map(({ id, name }) => ({ id, name }));
    const selected = query.boardId
      ? candidates.find((t) => t.id === query.boardId)
      : (candidates.find((t) => t.id === COMPANY_ATTENDANCE_TEMPLATE_ID) ??
        candidates.find((t) => t.name.trim() === COMPANY_ATTENDANCE_TEMPLATE_NAME) ??
        candidates[0]);
    if (!selected) {
      if (query.boardId) throw unavailable();
      return { boards, boardId: null, metrics: profileMetrics([]) };
    }

    const from = selected.periods.reduce((first, p) => (p.from < first ? p.from : first), today);
    const leave = changes.some((c) => c.type === "leave")
      ? await loadTimesheetLeave(this.db, [employeeId], from, today, policy.timezone, true)
      : null;
    const leaveSymbols = new Map<string, string[]>();
    for (const [key, values] of leave?.byDay ?? [])
      leaveSymbols.set(
        key.slice(-10),
        values.map((item) => item.symbol),
      );
    const results: ReturnType<typeof profilePeriodTotals>[] = [];
    // Bound report concurrency. Never load a full history of company snapshots
    // into memory, or return any of the other people's rows to the web client.
    for (let i = 0; i < selected.periods.length; i += 2) {
      const batch = await Promise.all(
        selected.periods.slice(i, i + 2).map(async (period) => {
          const { rows, lockedAt } = await this.periodRows(
            user,
            selected.id,
            period,
            employeeId,
            person.code,
            personal,
          );
          if (!rows.length) return null;
          const hours = new Map<string, number>();
          const shifts = shiftMoreRows(
            extensions.filter((r) => !lockedAt || r.updatedAt <= lockedAt),
            period.from,
            period.to,
          );
          for (const [key, parts] of shifts)
            hours.set(
              key.slice(-10),
              parts.reduce((n, x) => n + Number(x.TOTAL_HOUR), 0),
            );
          return profilePeriodTotals(period, rows, today, hours, leaveSymbols);
        }),
      );
      for (const entry of batch) if (entry) results.push(entry);
    }
    return { boards, boardId: selected.id, metrics: profileMetrics(results) };
  }

  private async adminBoards(user: AuthenticatedUser) {
    const [hr, custom, salary, groups] = await Promise.all([
      canReadTemplateHrFilters(this.scopes, user),
      canReadEmployeeCustomFields(this.scopes, user),
      canReadSalaryFieldFilters(this.scopes, user),
      currentViewerGroups(this.db, user),
    ]);
    return { hr, where: visibleAttendanceTemplates(user, hr, custom, salary, groups) };
  }

  private async periodRows(
    user: AuthenticatedUser,
    id: string,
    period: ProfilePeriod,
    employeeId: string,
    code: string,
    personal: boolean,
  ) {
    const { month } = period;
    if (period.locked) {
      const saved = await this.db.attendanceTemplatePeriod.findUnique({
        where: { templateId_month: { templateId: id, month } },
        select: { lockedAt: true, snapshot: true, employeeIds: true },
      });
      if (!saved?.lockedAt || !saved.employeeIds.includes(employeeId)) throw unavailable();
      if (!saved.snapshot) throw new BadRequestException("Kỳ đã chốt chưa có kết quả lưu.");
      const report = openAttendanceReport<{ items: ProfileReportRow[] }>(saved.snapshot, this.pii, id, month);
      const rows = report.items.filter((row) => row.employee.id === employeeId);
      if (!rows.length) throw unavailable();
      return { rows, lockedAt: saved.lockedAt };
    }
    // q is a substring search. Never use the first match, even for a single code.
    for (let page = 1; ; page++) {
      const report = await this.templates.report(
        user,
        id,
        { month, page, limit: personal ? 1 : 20, ...(personal ? {} : { q: code }) },
        false,
        personal,
      );
      const rows = report.items.filter((row) => row.employee.id === employeeId);
      if (rows.length || page >= report.pageCount) return { rows, lockedAt: null };
    }
  }
}
