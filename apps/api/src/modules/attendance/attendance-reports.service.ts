import { overtimeReportPage } from "./overtime-report-page";
import { leavePayloadOf } from "../leave/leave-request.handler";
import { reportOvertimeIndex } from "./attendance-report-overtime";
import {AttendanceTemplateService} from "./attendance-template.service";
import {sharedMembership, sharedRuleUnits} from "./attendance-template-relative-viewers";
import {currentViewerGroups, positionAtDepartment, viewerGroupCatalog, viewerRoles} from "./attendance-template-viewer-groups";
import {attendanceTemplateViewerWhere,visibleAttendanceTemplates} from "./attendance-template-access";
import {canReadTemplateHrFilters} from "./attendance-template-hr-filters";
import {canReadEmployeeCustomFields} from "../employee-fields/employee-field-access";
import {canReadSalaryFieldFilters} from "../employee-fields/employee-salary-filter-access";
import {Inject,Optional} from "@nestjs/common";
import {EmployeeFieldsService} from "../employee-fields/employee-fields.service";
import {loadTemplateSubjects} from "./attendance-template-filter-facts";
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { appliesToAbsence } from "../attendance-requests/absence-reasons";
import { ABSENCE_KIND_LABEL, absencePayloadOf } from "../attendance-requests/absence-request.handler";
import { overtimePayloadOf } from "../attendance-requests/overtime-request.handler";
import { ATTENDANCE_READ_PERMISSIONS, ATTENDANCE_SETUP_PERMISSION } from "./automatic-attendance.permissions";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import type { AttendanceReportQueryDto } from "./attendance-reports.dto";
import {
  ATTENDANCE_REPORTS, absenceReport, attendanceReportOf, dailyFine, canOpenReport, departmentHoursReport, leaveReport, overtimeActualReport,
  overtimeRequestReport, overtimePeriodReport, punctualityReport, summaryReport, workTimeReport,
  type AttendanceReportKey, type DaySource, type OvertimeSource, needsOvernightRecords, type OvernightRecords, type ReportPerson, type ReportRow
} from "./attendance-reports";
import { addDays, localDate, zonedInstant } from "./engine/zoned-time";

export function convertedOvertimeMinutes(row:{overtimeMinutes:number;otNormalDayMinutes:number;otNormalNightMinutes:number;otRestDayMinutes:number;otRestNightMinutes:number;otHolidayDayMinutes:number;otHolidayNightMinutes:number},rates:{overtimeWeekdayPercent:number;overtimeRestDayPercent:number;overtimeHolidayPercent:number}){
  const normal=row.otNormalDayMinutes+row.otNormalNightMinutes, rest=row.otRestDayMinutes+row.otRestNightMinutes, holiday=row.otHolidayDayMinutes+row.otHolidayNightMinutes;
  if(normal+rest+holiday!==row.overtimeMinutes)return null;
  return (normal*rates.overtimeWeekdayPercent+rest*rates.overtimeRestDayPercent+holiday*rates.overtimeHolidayPercent)/100;
}
const MAX_RANGE_DAYS = 366;
const person = { id: true, code: true, fullName: true, department: { select: { id: true, name: true } }, position: { select: { id: true, name: true } } } satisfies Prisma.EmployeeSelect;
// Reports listing people rather than events are paged by person.
const PAGED_BY_PERSON = new Set<AttendanceReportKey>(["work-time", "overtime-total"]);

@Injectable()
export class AttendanceReportsService {
 @Optional() @Inject(AttendanceTemplateService) private readonly templates?:AttendanceTemplateService;
 @Optional() @Inject(EmployeeFieldsService) private readonly customFields?:EmployeeFieldsService;
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly audit: AuditService,
    private readonly calculation: AttendanceCalculationService
  ) {}

  private async isManager(user: AuthenticatedUser) {
    if (user.account?.adminRole === "system_admin") return true;
    if (!user.account?.effectivePermissionKeys?.includes(ATTENDANCE_SETUP_PERMISSION)) return false;
    // The viewer list controls a company-wide report, not just the rows the editor sees.
    return (await this.scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION])).level === "company";
  }

  private async groupOptions(user: AuthenticatedUser) {
    const query = { where: { status: "active", archivedAt: null }, select: { id: true, name: true },
      orderBy: { name: "asc" } } as const;
    const [departments, positions, jobTitles, roles] = await Promise.all([
      this.prisma.department.findMany(query), this.prisma.jobPosition.findMany(query),
      this.prisma.jobTitle.findMany(query), viewerRoles(this.prisma, user)
    ]);
    return viewerGroupCatalog({ departments, positions, jobTitles }, roles)
      .map(group => ({ id: group.id, fullName: group.name, code: group.category }));
  }

  private async viewersByReport() {
    const [rows, groups] = await this.prisma.$transaction([
      this.prisma.attendanceReportViewer.findMany({
        select: { reportKey: true, employee: { select: { id: true, code: true, fullName: true } } },
        orderBy: { createdAt: "asc" }
      }),
      this.prisma.attendanceReportViewerGroup.findMany({ orderBy: { createdAt: "asc" } })
    ], { isolationLevel: "RepeatableRead" });
    const map = new Map<string, Array<{ id: string; code: string; fullName: string }>>();
    for (const row of rows) map.set(row.reportKey, [...(map.get(row.reportKey) ?? []), row.employee]);
    for (const group of groups) {
      const current = map.get(group.reportKey) ?? [];
      current.push({ id: group.groupKey, code: group.category, fullName: group.label });
      map.set(group.reportKey, current);
    }
    return map;
  }

  // The report list (1Office "Danh sách báo cáo chấm công"): only reports the caller may open.
  async catalog(user: AuthenticatedUser) {
    const manager = await this.isManager(user);
    const companyReader = manager || (await this.scopes.resolve(user, ATTENDANCE_READ_PERMISSIONS)).level === "company";
    const groups = manager ? [] : (await sharedMembership(this.prisma, user, "rows"))?.keys ?? [];
    const viewers = await this.viewersByReport();
    const items = ATTENDANCE_REPORTS
      .filter((report) => canOpenReport((viewers.get(report.key) ?? []).map((viewer) => viewer.id), user.account?.employeeId, manager, groups, companyReader))
      .map((report) => ({ key: report.key, title: report.title, description: "description" in report ? report.description : null, viewers: manager ? viewers.get(report.key) ?? [] : (viewers.get(report.key) ?? []).filter(v => v.id === user.account?.employeeId || groups.includes(v.id)), configurable: report.viewers }));
    // Candidates for the viewer picker, only for people who may change viewers.
    const people = manager ? await this.prisma.employee.findMany({
      where: { OR: [{ endDate: null }, { endDate: { gte: new Date() } }] },
      select: { id: true, code: true, fullName: true },
      orderBy: [{ code: "asc" }, { id: "asc" }]
    }) : [];
    if (manager) people.push(...await this.groupOptions(user));
    return { items, canManage: manager, people };
  }

  private async assertCanOpen(user: AuthenticatedUser, key: AttendanceReportKey, companyReader: boolean): Promise<Prisma.EmployeeWhereInput> {
    if (await this.isManager(user)) return {};
    const [viewers, rules] = await this.prisma.$transaction([
      this.prisma.attendanceReportViewer.findMany({ where: { reportKey: key }, select: { employeeId: true } }),
      this.prisma.attendanceReportViewerGroup.findMany({ where: { reportKey: key }, select: { groupKey: true } })
    ], { isolationLevel: "RepeatableRead" });
    const member = rules.length ? await sharedMembership(this.prisma, user, "rows") : null;
    const memberships = member?.keys ?? [];
    if (!canOpenReport([...viewers.map(v => v.employeeId), ...rules.map(r => r.groupKey)], user.account?.employeeId, false, memberships, companyReader)) {
      throw new ForbiddenException("Bạn không nằm trong danh sách người xem báo cáo này.");
    }
    if (!member || viewers.some(v => v.employeeId === user.account?.employeeId)) return {};
    const matched = rules.filter(r => memberships.includes(r.groupKey));
    if (matched.some(r => !/^@(position|jobTitle)Relative:/.test(r.groupKey))) return {};
    const units = await this.prisma.department.findMany({
      where: {status:"active", archivedAt:null},
      select: {id:true, name:true, parentId:true, permissionStructure:true, isManagementUnit:true}
    });
    // Relative grants apply only inside their own boundary, including for downloads.
    const ids = matched.flatMap(r => sharedRuleUnits(member.departmentId, {employeeId:r.groupKey, mode:"all"}, units) ?? []);
    return { departmentId: { in: [...new Set(ids)] } };
  }

  private async range(query: AttendanceReportQueryDto, monthly: boolean, timeZone: string) {
    const today = localDate(Date.now(), timeZone);
    if (monthly) {
      const month = query.month ?? today.slice(0, 7);
      const year=month.slice(0,4);
      if(query.viewBy==="year")return {from:year+"-01-01",to:year+"-12-31",month};
      if(query.viewBy==="quarter"){
        const first=Math.floor((Number(month.slice(5))-1)/3)*3+1;
        const from=year+"-"+String(first).padStart(2,"0")+"-01";
        return {from,to:new Date(Date.UTC(Number(year),first+2,0)).toISOString().slice(0,10),month};
      }
      const from = `${month}-01`;
      return { from, to: addDays(`${addDays(from, 31).slice(0, 7)}-01`, -1), month };
    }
    const from = query.from ?? `${today.slice(0, 7)}-01`;
    const to = query.to ?? today;
    if (from > to) throw new BadRequestException("Từ ngày phải trước hoặc bằng đến ngày.");
    if ((Date.parse(to) - Date.parse(from)) / 86_400_000 >= MAX_RANGE_DAYS) throw new BadRequestException("Khoảng thời gian báo cáo tối đa 366 ngày.");
    return { from, to, month: to.slice(0, 7) };
  }

  async report(user: AuthenticatedUser, key: string, query: AttendanceReportQueryDto) {
    const definition = attendanceReportOf(key);
    if (!definition) throw new NotFoundException("Không tìm thấy báo cáo chấm công.");
    const scope = await this.scopes.resolve(user, ATTENDANCE_READ_PERMISSIONS);
    const viewerWhere = await this.assertCanOpen(user, definition.key, scope.level === "company");
    const timeZone = await this.calculation.timezone();
    const { from, to, month } = await this.range(query, "monthly" in definition && definition.monthly, timeZone);

    let templateWhere: Prisma.EmployeeWhereInput = {};
    if (definition.board && query.templateId) {
      const template = await this.prisma.attendanceTemplate.findFirst({
        where: { AND: [{ id: query.templateId, active: true }, visibleAttendanceTemplates(user,await canReadTemplateHrFilters(this.scopes,user),await canReadEmployeeCustomFields(this.scopes,user),await canReadSalaryFieldFilters(this.scopes,user),await currentViewerGroups(this.prisma,user))] }
      });
      if (!template) throw new NotFoundException("Không tìm thấy bảng chấm công.");
      const subjects = await loadTemplateSubjects(this.prisma,template, from, to,undefined,this.customFields);
      const departments = await this.prisma.department.findMany({select:{id:true,name:true,parentId:true,permissionStructure:true}});
      templateWhere = { AND:[subjects,await attendanceTemplateViewerWhere(this.prisma,user,template,departments)] };
    }
    const where: Prisma.EmployeeWhereInput = { AND: [
      this.scopes.employeeWhere(scope),
      viewerWhere,
      templateWhere,
      query.departmentIds?{departmentId:{in:query.departmentIds.split(",")}}:query.departmentId ? { departmentId: query.departmentId } : {},
      query.positionId ? { positionId: query.positionId } : {},
      query.q ? { OR: [{ code: { contains: query.q, mode: "insensitive" } }, { fullName: { contains: query.q, mode: "insensitive" } }] } : {},
      { startDate: { lt: new Date(zonedInstant(addDays(to, 1), 0, timeZone)) } },
      { OR: [{ endDate: null }, { endDate: { gte: new Date(zonedInstant(from, 0, timeZone)) } }] }
    ] };

    const pagedByPerson = PAGED_BY_PERSON.has(definition.key);
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(query.limit ?? 50, 200);
    let people: ReportPerson[];
    let totalPeople: number;
    if (definition.key === "overtime-total") {
      const batch = await overtimeReportPage(this.prisma, where, page, limit);
      totalPeople = batch.total;
      const details = batch.ids.length ? await this.prisma.employee.findMany({
        where: { AND: [where, { id: { in: batch.ids } }] }, select: person
      }) : [];
      const byId = new Map(details.map(row => [row.id, row]));
      people = batch.ids.flatMap(id => byId.get(id) ?? []);
    } else {
      [people, totalPeople] = await Promise.all([
        this.prisma.employee.findMany({
          where, select: person, orderBy: [{code:"asc"}, {id:"asc"}],
          ...(pagedByPerson ? { skip: (page - 1) * limit, take: limit } : {})
        }),
        pagedByPerson ? this.prisma.employee.count({ where }) : Promise.resolve(0)
      ]);
    }

    const [built, departmentPeople] = await Promise.all([
      this.build(definition.key, people, from, to, timeZone,user,query.templateId),
      this.prisma.employee.findMany({ where: { AND:[this.scopes.employeeWhere(scope), viewerWhere] }, select: { department: { select: { id: true, name: true } } }, distinct: ["departmentId"], orderBy: { department: { name: "asc" } } })
    ]);
    // Event reports are paged on their rows; people reports were paged in the query.
    const matching = definition.key === "overtime-actual" && query.workStatus
      ? built.rows.filter(row => row.cells.status === (query.workStatus === "yes" ? "Có" : "Không"))
      : built.rows;
    const total = pagedByPerson ? totalPeople : matching.length;
    const rows: ReportRow[] = pagedByPerson ? matching : matching.slice((page - 1) * limit, page * limit);
    return {
      key: definition.key, title: definition.title, heading:definition.key==="overtime-total"&&query.viewBy==="year"?"Báo cáo tổng số giờ làm thêm năm":definition.key==="overtime-total"&&query.viewBy==="quarter"?"Báo cáo tổng số giờ làm thêm quý":definition.heading, from, to, month,
      columns: built.columns, rows, total, page, limit, pageCount: Math.max(1, Math.ceil(total / limit)),
      departments: departmentPeople.flatMap((row) => (row.department ? [row.department] : []))
    };
  }

  private async build(key: AttendanceReportKey, people: ReportPerson[], from: string, to: string, timeZone: string,user:AuthenticatedUser,templateId?:string) {
    const ids = people.map((item) => item.id);
    switch (key) {
      case "leave": {
        const [requests, types] = await Promise.all([
          this.approved("leave", ids, from, to),
          this.prisma.leaveType.findMany({ where: { status: "active" }, select: { code: true, name: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }] })
        ]);
        const sources=requests.map(request=>{
          const payload=leavePayloadOf(request);
          return {
            employeeId:request.requesterId,
            leaveType:request.subType?.trim()||payload.leaveTypeCode.trim(),
            leaveTypeName:payload.leaveTypeName.trim(),
            days:payload.days.filter(day=>typeof day.date==="string"&&Number.isFinite(day.units)),
          };
        });
        return leaveReport(people,sources,types,from,to);
      }
      case "absence": {
        const [requests, reasons, targets] = await Promise.all([
          this.approved("absence", ids, from, to),
          this.prisma.absenceReason.findMany({
            where: { active: true, archived: false },
            select: { id: true, name: true, departmentIds: true, positionIds: true, accountIds: true }
          }),
          this.prisma.employee.findMany({
            where: { id: { in: ids } }, select: { departmentId: true, positionId: true, userAccountId: true }
          })
        ]);
        // Only expose configured reasons applicable to the scoped employees.
        const labels = new Map<string, string>(Object.entries(ABSENCE_KIND_LABEL));
        for (const reason of reasons) {
          if (targets.some(target => appliesToAbsence(target, reason))) labels.set(reason.id, reason.name);
        }
        const ranges = requests.flatMap(request => {
          const payload = absencePayloadOf(request);
          return payload.ranges.filter(range => range.date >= from && range.date <= to).map(range => {
            // Retain the approved snapshot if an old reason has been retired.
            if (range.reasonId && range.reasonName && !labels.has(range.reasonId)) {
              labels.set(range.reasonId, range.reasonName);
            }
            const kind = range.reasonId && labels.has(range.reasonId) ? range.reasonId : range.kind ?? payload.kind;
            return { employeeId: request.requesterId, kind, ranges: [range] };
          });
        });
        const kinds = Array.from(labels, ([key, label]) => ({ key, label }))
          .sort((a,b) => a.label.localeCompare(b.label, "vi") || a.key.localeCompare(b.key));
        return absenceReport(people, ranges, kinds, from, to);
      }
      case "overtime": {
        // Trial scopes only this report to the final calendar year. Clip the
        // rows as well as the query: a single approval can straddle New Year.
        const year = to.slice(0, 4);
        const start = year + "-01-01";
        const requests = await this.overtime(ids, start, year + "-12-31");
        return overtimeRequestReport(people, requests, from < start ? start : from, to);
      }
      case "late":
      case "early":
        return punctualityReport(people, await this.fineDays(ids,from,to,timeZone,user,templateId), key === "late" ? "lateMinutes" : "earlyMinutes");
      case "work-time":
        return workTimeReport(people, await this.templateTimeDays(ids, from, to, timeZone, user, templateId));
      case "department-hours":
        return departmentHoursReport(people, await this.templateTimeDays(ids, from, to, timeZone, user, templateId));
      case "summary":
        return summaryReport(people, await this.fineDays(ids,from,to,timeZone,user,templateId));
      case "overtime-total": {
        const [days, requests] = await Promise.all([this.days(ids, from, to, timeZone), this.overtime(ids, from, to)]);
        return overtimePeriodReport(people, days, requests, from,to);
      }
      case "overtime-actual": {
        const [requests, punches] = await Promise.all([this.overtime(ids, from, to), this.punches(ids, from, to, timeZone)]);
        const records = await this.overnightRecords(requests, from, to, timeZone);
        return overtimeActualReport(people, requests, punches, from, to, records);
      }
    }
  }

  private approved(type: string, ids: string[], from: string, to: string) {
    return this.prisma.request.findMany({
      where: { type, status: "approved", requesterId: { in: ids }, fromDate: { lte: new Date(to) }, toDate: { gte: new Date(from) } },
      select: { requesterId: true, subType: true, payload: true }
    });
  }

  private async overtime(ids: string[], from: string, to: string): Promise<OvertimeSource[]> {
    const requests = await this.approved("overtime", ids, from, to);
    if (!requests.length) return [];
    const jobs = await this.prisma.attendanceRecalcJob.findMany({
      where: { status: "done", overtimeReportFormula: { not: null },
        from: { lte: new Date(to) }, to: { gte: new Date(from) } },
      orderBy: [{ finishedAt: "desc" }, { createdAt: "desc" }, { id: "desc" }],
      select: { from: true, to: true, employeeIds: true, overtimeReportFormula: true },
    });
    const formulaFor = reportOvertimeIndex(jobs, new Set(requests.map(r => r.requesterId)));
    return requests.flatMap((request) => {
      const payload = overtimePayloadOf(request);
      // A single approval can mix paid and compensatory ranges and may
      // require punches for only some of them. Preserve the row settings.
      return (payload.ranges?.length ? payload.ranges : [payload]).map(range => {
        const mode = range.compensationMode ?? payload.compensationMode;
        const compensatory = mode ? mode === "leave" : !!payload.compensatory;
        const convert = compensatory ? undefined : formulaFor(request.requesterId, range.date);
        return {
          employeeId: request.requesterId,
          compensatory,
          ranges: [{
            date: range.date, fromTime: range.fromTime, toTime: range.toTime,
            minutes: range.minutes, kind: range.kind, convert,
            attendanceCloseRequested: range.attendanceCloseRequested ?? payload.attendanceCloseRequested,
            workWindows: range.workWindows,
          }],
        };
      });
    });
  }

  // Trial 584: actual overtime stays raw. The selected template supplies
  // converted hours and the daily total including missions and holidays.
  private async templateTimeDays(
    ids: string[],
    from: string,
    to: string,
    timeZone: string,
    user: AuthenticatedUser,
    templateId?: string,
  ) {
    const days = await this.days(ids, from, to, timeZone);
    if (!templateId || !this.templates) return days;
    const pending = new Map(days.map((d) => [d.employeeId + ":" + d.date, d]));
    const months = new Set(days.map((d) => d.date.slice(0, 7)));
    for (const month of months) {
      let pageCount = 1;
      for (let page = 1; page <= pageCount; page++) {
        const report = await this.templates.report(user, templateId, {
          month,
          page,
          limit: 100,
        });
        pageCount = report.pageCount;
        for (const row of report.items)
          for (const cell of row.cells) {
            const key = row.employee.id + ":" + cell.date;
            const day = pending.get(key);
            if (!day || !cell.result) continue;
            const core: Record<string, unknown> | undefined =
              cell.calculatedCore;
            const converted = core?.CAL_WORKHOUR_OVERTIME;
            const total = core?.CAL_WORKHOUR;
            day.convertedMinutes =
              typeof converted === "number"
                ? converted * 60
                : day.overtimeMinutes
                  ? null
                  : 0;
            if (typeof total === "number") {
              day.reportedMinutes = total * 60;
              if (!day.shift) day.workedMinutes = 0;
            }
            pending.delete(key);
          }
        if (!pending.size) break;
      }
      if (!pending.size) break;
    }
    return days;
  }

  private async fineDays(ids:string[],from:string,to:string,timeZone:string,user:AuthenticatedUser,templateId?:string){
    const days=await this.days(ids,from,to,timeZone);
    if(!templateId||!this.templates)return days;
    const pending=new Map(days.filter(d=>d.lateMinutes||d.earlyMinutes).map(d=>[d.employeeId+":"+d.date,d]));
    if(!pending.size)return days;
    // Trial 42 calculates fines per shift. A monthly penalty cannot be
    // safely attributed to an individual late arrival.
    for(const month of new Set([...pending.values()].map(d=>d.date.slice(0,7)))){
      let page=1, pageCount=1;
      while (page <= pageCount) {
        const report=await this.templates.report(user,templateId,{month,page,limit:100},"punctuality");
        for(const row of report.items)for(const cell of row.cells){
          const day=pending.get(row.employee.id+":"+cell.date);
          if(!day||!cell.result)continue;
          const values:Record<string,unknown>=cell.formulaValues??{};
          day.lateFine=dailyFine(values,"CAL_FINE_LATE");
          day.earlyFine=dailyFine(values,"CAL_FINE_SOON");
        }
        pageCount = report.pageCount;
        page++;
      }
    }
    return days;
  }

  private async days(ids: string[], from: string, to: string, timeZone: string): Promise<DaySource[]> {
    const time = new Intl.DateTimeFormat("vi-VN", { timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
    const rates=await this.calculation.getPolicy();
    const rows = await this.prisma.attendanceDay.findMany({
      where: { employeeId: { in: ids }, workDate: { gte: new Date(from), lte: new Date(to) } },
      select: { employeeId: true, workDate: true, createdAt: true, checkIn: true, checkOut: true, scheduledStart: true, scheduledEnd: true, workedMinutes: true, overtimeMinutes: true,
        otNormalDayMinutes:true,otNormalNightMinutes:true,otRestDayMinutes:true,otRestNightMinutes:true,otHolidayDayMinutes:true,otHolidayNightMinutes:true, lateMinutes: true, earlyMinutes: true,
        shift: { select: { code: true, requiredMinutes: true } } }
    });
    return rows.map((row) => ({
      employeeId: row.employeeId,
      date: row.workDate.toISOString().slice(0, 10),
      shift: row.shift?.code ?? null,
      recordedAt: row.createdAt.getTime(),
      checkIn: row.checkIn ? time.format(row.checkIn) : null,
      checkOut: row.checkOut ? time.format(row.checkOut) : null,
      convertedMinutes: convertedOvertimeMinutes(row,rates),
      workedMinutes: row.workedMinutes, overtimeMinutes: row.overtimeMinutes, lateMinutes: row.lateMinutes, earlyMinutes: row.earlyMinutes,
      scheduledMinutes: row.shift?.requiredMinutes ?? (row.scheduledStart && row.scheduledEnd ? Math.max(0, Math.round((row.scheduledEnd.getTime() - row.scheduledStart.getTime()) / 60_000)) : 0)
    }));
  }

  // AttendanceDay can be empty without a shift. Load real punches and approved
  // corrections for scoped overnight requests, including the day after the report.
  private async overnightRecords(requests: OvertimeSource[], from: string, to: string, timeZone: string): Promise<OvernightRecords | undefined> {
    const employees = new Set<string>();
    const byDay: OvernightRecords["byDay"] = new Map();
    for (const request of requests) {
      for (const range of request.ranges) {
        if (range.date < from || range.date > to || !needsOvernightRecords(request, range)) continue;
        employees.add(request.employeeId);
        for (const date of [range.date, addDays(range.date, 1)]) byDay.set(`${request.employeeId}:${date}`, []);
      }
    }
    if (!employees.size) return;
    const employeeId = { in: [...employees] };
    const [policy, logs, corrections] = await Promise.all([
      this.prisma.attendancePolicy.findUnique({ where: { id: "default" }, select: { punchPairing: true } }),
      this.prisma.attendanceRawLog.findMany({
        where: { employeeId, punchTime: {
          gte: new Date(zonedInstant(from, 0, timeZone)), lt: new Date(zonedInstant(addDays(to, 2), 0, timeZone)),
        } },
        select: { employeeId: true, punchTime: true, direction: true },
      }),
      this.prisma.attendanceAdjustment.findMany({
        where: { employeeId, type: "explanation", revokedAt: null,
          workDate: { gte: new Date(addDays(from, -1)), lte: new Date(addDays(to, 1)) } },
        select: { employeeId: true, checkIn: true, checkOut: true },
      }),
    ]);
    const add = (id: string, time: Date | null, direction: string | null) => {
      if (time) byDay.get(`${id}:${localDate(+time, timeZone)}`)?.push({
        time, direction: direction === "in" || direction === "out" ? direction : null,
      });
    };
    for (const log of logs) add(log.employeeId, log.punchTime, log.direction);
    for (const row of corrections) {
      add(row.employeeId, row.checkIn, "in");
      add(row.employeeId, row.checkOut, "out");
    }
    return { byDay, pairing: policy?.punchPairing ?? "first_last", timeZone };
  }

  // Punches as minutes after local midnight of the work date (past 1440 when the day ends after midnight).
  private async punches(ids: string[], from: string, to: string, timeZone: string) {
    const rows = await this.prisma.attendanceDay.findMany({
      where: { employeeId: { in: ids }, workDate: { gte: new Date(from), lte: new Date(addDays(to, 1)) } },
      select: { employeeId: true, workDate: true, checkIn: true, checkOut: true }
    });
    const map = new Map<string, { checkIn: number | null; checkOut: number | null }>();
    for (const row of rows) {
      const date = row.workDate.toISOString().slice(0, 10);
      const midnight = zonedInstant(date, 0, timeZone);
      const minute = (value: Date | null) => (value ? Math.round((value.getTime() - midnight) / 60_000) : null);
      map.set(`${row.employeeId}:${date}`, { checkIn: minute(row.checkIn), checkOut: minute(row.checkOut) });
    }
    return map;
  }

  // 1Office "Cập nhật người xem báo cáo": replace the viewer list, with an audit entry.
  async setViewers(user: AuthenticatedUser, key: string, employeeIds: string[], groupIds?: string[]) {
    if (!await this.isManager(user)) throw new ForbiddenException("Cần quyền quản lý bảng công toàn công ty để sửa người xem.");
    const definition = attendanceReportOf(key);
    if (!definition || !definition.viewers) throw new NotFoundException("Không tìm thấy báo cáo chấm công.");
    const unique = [...new Set(employeeIds)];
    const keys = [...new Set(groupIds ?? [])];
    if (unique.length + keys.length > 200) throw new BadRequestException("Tối đa 200 người xem và nhóm.");
    const baseGroups = keys.length ? await this.groupOptions(user) : [];
    const choices = new Map<string, {id:string; fullName:string; code:string}>(baseGroups.map(g => [g.id, g]));
    const catalog = baseGroups.map(g => ({id:g.id, category:g.code, name:g.fullName}));
    for (const id of keys) {
      if (choices.has(id)) continue;
      const group = positionAtDepartment(id, catalog);
      if (group) choices.set(id, {id, fullName:group.name, code:group.category});
    }
    const found = await this.prisma.employee.count({ where: { id: { in: unique } } });
    if (found !== unique.length) throw new BadRequestException("Có người xem không tồn tại.");
    return this.prisma.$transaction(async (tx) => {
      // Serialize replacement of both kinds of grant, including a previously empty list.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"report-viewers:" + definition.key}))`;
      const existing = await tx.attendanceReportViewerGroup.findMany({ where: { reportKey: definition.key } });
      if (existing.length && !Array.isArray(groupIds)) throw new BadRequestException("Hãy tải lại danh sách nhóm người xem.");
      const groups = keys.map(groupKey => {
        const option = choices.get(groupKey);
        const old = existing.find(row => row.groupKey === groupKey);
        if (!option && !old) throw new BadRequestException("Nhóm người xem không hợp lệ.");
        return { reportKey: definition.key, groupKey, label: option?.fullName ?? old!.label,
          category: option?.code ?? old!.category, createdById: old ? old.createdById : user.account?.id ?? null };
      });
      await tx.attendanceReportViewerGroup.deleteMany({ where: { reportKey: definition.key } });
      if (groups.length) await tx.attendanceReportViewerGroup.createMany({ data: groups });
      const before = (await tx.attendanceReportViewer.findMany({ where: { reportKey: definition.key }, select: { employeeId: true } })).map((row) => row.employeeId);
      await tx.attendanceReportViewer.deleteMany({ where: { reportKey: definition.key, employeeId: { notIn: unique } } });
      await tx.attendanceReportViewer.createMany({ data: unique.map((employeeId) => ({ reportKey: definition.key, employeeId, createdById: user.account?.id ?? null })), skipDuplicates: true });
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId ?? null, action: "attendance_report.viewers.update",
        entityType: "AttendanceReport", entityId: definition.key,
        beforeValue: { employeeIds: before, groupIds: existing.map(g => g.groupKey) } as Prisma.InputJsonValue, afterValue: { employeeIds: unique, groupIds: keys } as Prisma.InputJsonValue
      } });
      const viewers = await tx.attendanceReportViewer.findMany({ where: { reportKey: definition.key }, select: { employee: { select: { id: true, code: true, fullName: true } } }, orderBy: { createdAt: "asc" } });
      return { key: definition.key, viewers: [...viewers.map(row => row.employee), ...groups.map(g => ({id:g.groupKey,code:g.category,fullName:g.label}))] };
    });
  }
}
