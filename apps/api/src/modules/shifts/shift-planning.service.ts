import {canReadSalaryFieldFilters} from "../employee-fields/employee-salary-filter-access";
import {canReadEmployeeCustomFields} from "../employee-fields/employee-field-access";
import {canReadTemplateHrFilters} from "../attendance/attendance-template-hr-filters";
import { visibleAttendanceTemplates } from "../attendance/attendance-template-access";
import { BadRequestException, Injectable } from "@nestjs/common";
import type { Prisma, RequestStatus } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { PlanningQuery, PlanListQuery, RegistrationListQuery } from "./shift-planning.controller";
import { planScopeContains, type PlanConfig } from "./assignment-plan";
import { matchesReport, parseReportFilter, type ReportFields } from "../leave/leave-report-filter";
import { exportHistory } from "../contracts/contract-history-filter";
import { localDate } from "../attendance/engine/zoned-time";
import { planApprovalSelect } from "./shift-plan-approval.service";
import { ATTENDANCE_READ_PERMISSIONS, ATTENDANCE_SETUP_PERMISSION } from "./shifts.controller";

export const PLAN_EXPORT_TYPE = "shift-plans";
const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });
const statuses: RequestStatus[] = ["pending", "approved", "returned", "rejected", "cancelled"];

// AT-58: the "Tìm kiếm" panel of both lists, with the condition names Trial offers.
export const PLAN_FILTER_FIELDS: ReportFields = {
  id: "text", title: "text", kind: "set", category: "set", departmentId: "set", positionId: "set", jobTitleId: "set",
  employeeId: "set", mode: "set", from: "date", to: "date", createdAt: "date", status: "set", interval: "number", dueAt: "date", approverId: "set",
  creatorId: "set", source: "set", autoAttendance: "set", fileCount: "number", today: "date"
};
export const REGISTRATION_FILTER_FIELDS: ReportFields = {
  fullName: "text", departmentId: "set", positionId: "set", shiftId: "set", today: "date"
};
const TIMEZONE = "Asia/Ho_Chi_Minh";

// "Chưa Duyệt" on Trial: everything not approved yet, rejected and withdrawn slips included.
function awaitingApproval(row: { active: boolean; withdrawnAt: Date | null; approvalRequest: { status: RequestStatus } | null }) {
  if (row.active) return false;
  return Boolean(row.withdrawnAt) || Boolean(row.approvalRequest && row.approvalRequest.status !== "approved");
}

const currentSteps = <T extends { round: number }>(request: { round: number; steps: T[] } | null) =>
  (request?.steps ?? []).filter(({ round }) => round === request?.round);

// "Thời hạn duyệt" of the step still waiting, or of the last one once decided.
function dueDay(request: { round: number; steps: { round: number; status: string; dueAt: Date | null }[] } | null, day: (value: Date) => string) {
  const steps = currentSteps(request);
  const due = (steps.find(({ status }) => status === "active") ?? steps.at(-1))?.dueAt;
  return due ? day(due) : undefined;
}

function optionList(items: { id: string; name: string }[]) {
  return [...new Map(items.map(({ id, name }) => [id, { id, name }])).values()].sort((left, right) => collator.compare(left.name, right.name));
}

const person = {
  id: true, code: true, fullName: true,
  department: { select: { id: true, name: true } },
  position: { select: { id: true, name: true } }
} satisfies Prisma.EmployeeSelect;

function paginate<T>(rows: T[], query: PlanningQuery) {
  const limit = query.export === "all" ? Math.max(1, rows.length) : 50;
  const total = rows.length;
  const pageCount = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(query.page ?? 1, pageCount);
  return { items: rows.slice((page - 1) * limit, page * limit), total, page, pageCount, limit };
}

type RegistrationEntry = {
  date: string; shiftId: string; code: string; name: string;
  status: RequestStatus; requestId: string; requestCode: string;
};

function registeredEntries(request: { id: string; code: string; status: RequestStatus; payload: Prisma.JsonValue }, month: string): RegistrationEntry[] {
  const entries = (request.payload as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry: Partial<RegistrationEntry> | null) => {
    if (!entry || typeof entry.date !== "string" || !entry.date.startsWith(month + "-")
      || typeof entry.shiftId !== "string" || typeof entry.code !== "string" || typeof entry.name !== "string") return [];
    return [{
      date: entry.date, shiftId: entry.shiftId, code: entry.code, name: entry.name,
      status: request.status, requestId: request.id, requestCode: request.code
    }];
  });
}

@Injectable()
export class ShiftPlanningService {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService) {}

  async templates(user: AuthenticatedUser) {
    return this.prisma.attendanceTemplate.findMany({
      where: { AND: [{ active: true }, visibleAttendanceTemplates(user,await canReadTemplateHrFilters(this.scopes,user),await canReadEmployeeCustomFields(this.scopes,user),await canReadSalaryFieldFilters(this.scopes,user))] },
      select: { id: true, name: true },
      orderBy: [{ name: "asc" }, { id: "asc" }]
    });
  }

  async plans(user: AuthenticatedUser, query: PlanListQuery) {
    return this.planList(await this.scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION]), query);
  }

  // The export job runs without a session, so it brings the scope saved when it was requested.
  async planList(scope: ResolvedScope, query: PlanListQuery) {
    const filter = parseReportFilter(query.filter, PLAN_FILTER_FIELDS);
    const rows = await this.prisma.shiftAssignmentPlan.findMany({
      select: { id: true, title: true, active: true, from: true, to: true, createdAt: true, updatedAt: true, createdById: true, config: true, scope: true, withdrawnAt: true, approvalLink: { select: { request: { select: planApprovalSelect } } } }
    });
    const visible = rows.flatMap(({ config: value, scope: savedScope, approvalLink, ...row }) => {
      if (!savedScope || !planScopeContains(scope, savedScope as unknown as typeof scope)) return [];
      const config = value as unknown as PlanConfig & { sourceRequestId?: string };
      // LV-28: lịch của đơn đăng ký ca đi theo đơn, không sửa hay hoàn duyệt ở danh sách Phân ca.
      if (config.sourceRequestId) return [];
      return [{ ...row, approvalRequest: approvalLink?.request ?? null, kind: config.kind, category: config.category, mode: config.mode, config }];
    });

    const conditionIds = (config: PlanConfig, kind: string) => config.conditions.flat()
      .filter(({ field, operator }) => field === kind && operator === "in").flatMap(({ values }) => values);
    const employeeIds = [...new Set(visible.flatMap(({ config }) => config.rows.flatMap((row) => row.employeeIds)))];
    const departmentIds = [...new Set(visible.flatMap(({ config }) => [
      ...conditionIds(config, "departmentId"), ...config.rows.flatMap(({ departmentId }) => departmentId ? [departmentId] : [])
    ]))];
    const positionIds = [...new Set(visible.flatMap(({ config }) => [
      ...conditionIds(config, "positionId"), ...config.rows.flatMap(({ positionId }) => positionId ? [positionId] : [])
    ]))];
    const titleIds = [...new Set(visible.flatMap(({ config }) => conditionIds(config, "jobTitleId")))];
    const creators = [...new Set(visible.map(({ createdById }) => createdById))];
    const named = { select: { id: true, name: true } } as const;
    const [employees, departments, positions, jobTitles, accounts] = await Promise.all([
      this.prisma.employee.findMany({ where: { AND: [{ id: { in: employeeIds } }, this.scopes.employeeWhere(scope)] }, select: { id: true, fullName: true, code: true, department: named, position: named, jobTitle: named } }),
      this.prisma.department.findMany({ where: { id: { in: scope.level === "company" ? departmentIds : departmentIds.filter((id) => scope.departmentIds.includes(id)) } }, select: { id: true, name: true } }),
      this.prisma.jobPosition.findMany({ where: { id: { in: positionIds } }, select: { id: true, name: true } }),
      this.prisma.jobTitle.findMany({ where: { id: { in: titleIds } }, select: { id: true, name: true } }),
      this.prisma.userAccount.findMany({ where: { id: { in: creators } }, select: { id: true, displayName: true } })
    ]);
    const byId = (items: { id: string; name: string }[]) => new Map(items.map((item) => [item.id, item]));
    const departmentsById = byId(departments);
    const positionsById = byId(positions);
    const titlesById = byId(jobTitles);
    const creatorsById = new Map(accounts.map(({ id, displayName }) => [id, displayName]));
    const roster = new Map(employees.map((employee) => [employee.id, employee]));
    const present = <T>(values: (T | null | undefined)[]) => values.filter((value): value is T => Boolean(value));
    const names = (items: { name: string }[]) => [...new Set(items.map(({ name }) => name))].sort(collator.compare);
    const ids = (items: { id: string }[]) => [...new Set(items.map(({ id }) => id).filter(Boolean))];

    const described = visible.map((row) => {
      const { config } = row;
      const people = present([...new Set(config.rows.flatMap(({ employeeIds }) => employeeIds))].map((id) => roster.get(id)));
      return {
        ...row,
        people,
        departments: present([
          ...conditionIds(config, "departmentId").map((id) => departmentsById.get(id)),
          ...config.rows.map(({ departmentId, departmentName }) => departmentId ? departmentsById.get(departmentId) ?? (departmentName ? { id: "", name: departmentName } : null) : null),
          ...people.map(({ department }) => department)
        ]),
        positions: present([
          ...conditionIds(config, "positionId").map((id) => positionsById.get(id)),
          ...config.rows.map(({ positionId, positionName }) => positionId ? positionsById.get(positionId) ?? (positionName ? { id: "", name: positionName } : null) : null),
          ...people.map(({ position }) => position)
        ]),
        jobTitles: present([...conditionIds(config, "jobTitleId").map((id) => titlesById.get(id)), ...people.map(({ jobTitle }) => jobTitle)]),
        approvers: currentSteps(row.approvalRequest).flatMap(({ assignees }) => assignees.map(({ employee }) => employee)),
        autoAttendance: config.kind === "mobile" ? config.rows.some(({ autoAttendance }) => autoAttendance) : null
      };
    });

    const day = (value: Date) => localDate(value.getTime(), TIMEZONE);
    const today = localDate(Date.now(), TIMEZONE);
    const search = query.q?.trim().toLocaleLowerCase("vi");
    const found = described.filter((row) => (!search || row.title.toLocaleLowerCase("vi").includes(search)) && matchesReport({
      id: row.id, title: row.title, kind: row.kind, category: row.category, mode: row.mode,
      departmentId: ids(row.departments), positionId: ids(row.positions), jobTitleId: ids(row.jobTitles), employeeId: ids(row.people),
      from: row.from.toISOString().slice(0, 10), to: row.to?.toISOString().slice(0, 10), createdAt: day(row.createdAt),
      status: row.active ? "approved" : row.withdrawnAt ? "pending" : row.approvalRequest?.status,
      interval: row.to ? Math.round((row.to.getTime() - row.from.getTime()) / 86400000) : undefined,
      dueAt: dueDay(row.approvalRequest, day), source: row.config.source ?? "normal",
      approverId: ids(row.approvers), creatorId: row.createdById,
      autoAttendance: row.autoAttendance === null ? null : row.autoAttendance ? "yes" : "no",
      fileCount: row.config.fileIds?.length ?? 0
    }, filter, today, PLAN_FILTER_FIELDS));
    const counts = {
      all: found.length,
      groups: found.filter((row) => row.kind === "groups").length,
      individual: found.filter((row) => row.kind === "individual").length,
      mobile: found.filter((row) => row.kind === "mobile").length,
      pending: found.filter(awaitingApproval).length
    };
    const sort = query.sort ?? "createdAt";
    const direction = (query.direction ?? (query.sort ? "asc" : "desc")) === "asc" ? 1 : -1;
    const sorted = found.filter((row) => (!query.kind || row.kind === query.kind) && (!query.status || awaitingApproval(row)))
      .sort((left, right) => {
        const value = (row: typeof left) => sort === "active" ? row.active ? "active" : row.withdrawnAt ? "pending" : row.approvalRequest?.status ?? "inactive" : row[sort];
        const comparable = (row: typeof left) => {
          const field = value(row);
          return field instanceof Date ? field.toISOString() : String(field ?? "");
        };
        return direction * collator.compare(comparable(left), comparable(right)) || left.id.localeCompare(right.id);
      });
    const page = paginate(sorted, query);

    return {
      ...page,
      counts,
      // Choices for the search panel: only what appears on slips this person may see.
      options: {
        departmentId: optionList(described.flatMap((row) => row.departments.filter(({ id }) => id))),
        positionId: optionList(described.flatMap((row) => row.positions.filter(({ id }) => id))),
        jobTitleId: optionList(described.flatMap((row) => row.jobTitles)),
        employeeId: optionList(described.flatMap((row) => row.people.map(({ id, code, fullName }) => ({ id, name: `${code} · ${fullName}` })))),
        approverId: optionList(described.flatMap((row) => row.approvers.map(({ id, fullName }) => ({ id, name: fullName })))),
        creatorId: optionList(accounts.flatMap(({ id, displayName }) => displayName ? [{ id, name: displayName }] : []))
      },
      items: page.items.map(({ config, createdById, approvers: _approvers, ...row }) => ({
        ...row,
        creator: creatorsById.get(createdById) ?? null,
        fileCount: config.fileIds?.length ?? 0,
        people: names(row.people.map(({ code, fullName }) => ({ name: `${code} · ${fullName}` }))),
        departments: names(row.departments),
        positions: names(row.positions),
        jobTitles: names(row.jobTitles)
      }))
    };
  }

  // Like Trial, the history lists everyone's exports; people who manage part of the company see their own.
  async exportHistory(user: AuthenticatedUser, page: number, query: Record<string, unknown>) {
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000) throw new BadRequestException("Trang không hợp lệ.");
    const owner = user.account?.id ?? "";
    const everyone = (await this.scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION])).level === "company";
    const [history, authors] = await Promise.all([
      exportHistory(this.prisma, { owner, query, page, limit: 50, type: PLAN_EXPORT_TYPE, title: "Phân ca làm việc", everyone }),
      everyone ? this.prisma.userAccount.findMany({ where: { exportJobs: { some: { type: PLAN_EXPORT_TYPE } } }, select: { id: true, displayName: true } }) : []
    ]);
    return { ...history, authors: optionList(authors.map(({ id, displayName }) => ({ id, name: displayName ?? "—" }))) };
  }

  async registrations(user: AuthenticatedUser, query: RegistrationListQuery) {
    const filter = parseReportFilter(query.filter, REGISTRATION_FILTER_FIELDS);
    const scope = await this.scopes.resolve(user, ATTENDANCE_READ_PERMISSIONS);
    const from = new Date(query.month + "-01T00:00:00Z");
    const next = new Date(from);
    next.setUTCMonth(next.getUTCMonth() + 1);
    const search = query.q?.trim();
    const requests = await this.prisma.request.findMany({
      where: {
        type: "shift_registration",
        status: { in: query.status ? [query.status] : statuses },
        fromDate: { lt: next }, toDate: { gte: from },
        requester: {
          AND: [
            this.scopes.employeeWhere(scope),
            ...(search ? [{ OR: [{ code: { contains: search, mode: "insensitive" as const } }, { fullName: { contains: search, mode: "insensitive" as const } }] }] : [])
          ]
        }
      },
      select: { id: true, code: true, status: true, payload: true, requester: { select: person } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }]
    });
    const employees = new Map<string, { employee: typeof requests[number]["requester"]; entries: RegistrationEntry[] }>();
    for (const request of requests) {
      const entries = registeredEntries(request, query.month);
      if (!entries.length) continue;
      const existing = employees.get(request.requester.id);
      if (existing) existing.entries.push(...entries);
      else employees.set(request.requester.id, { employee: request.requester, entries });
    }
    const sortValue = (employee: typeof requests[number]["requester"]) => {
      if (query.sort === "department") return employee.department.name;
      if (query.sort === "position") return employee.position?.name ?? "";
      return employee.code;
    };
    const direction = query.direction === "desc" ? -1 : 1;
    const all = [...employees.values()];
    const today = localDate(Date.now(), TIMEZONE);
    const found = filter.length ? all.filter(({ employee, entries }) => matchesReport({
      fullName: employee.fullName, departmentId: employee.department.id, positionId: employee.position?.id,
      shiftId: entries.map(({ shiftId }) => shiftId)
    }, filter, today, REGISTRATION_FILTER_FIELDS)) : all;
    const rows = found.sort((a, b) => direction * collator.compare(sortValue(a.employee), sortValue(b.employee)) || collator.compare(a.employee.code, b.employee.code) || a.employee.id.localeCompare(b.employee.id));
    return {
      ...paginate(rows, query),
      options: {
        departmentId: optionList(all.map(({ employee }) => employee.department)),
        positionId: optionList(all.flatMap(({ employee }) => employee.position ? [employee.position] : [])),
        shiftId: optionList(all.flatMap(({ entries }) => entries.map(({ shiftId, code, name }) => ({ id: shiftId, name: code === name ? name : `${code} · ${name}` }))))
      }
    };
  }
}
