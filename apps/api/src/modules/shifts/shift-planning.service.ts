import { Injectable } from "@nestjs/common";
import type { Prisma, RequestStatus } from "@prisma/client";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { PlanningQuery, PlanListQuery, RegistrationListQuery } from "./shift-planning.controller";
import { planScopeContains, type PlanConfig } from "./assignment-plan";
import { planApprovalSelect } from "./shift-plan-approval.service";
import { ATTENDANCE_READ_PERMISSIONS, ATTENDANCE_SETUP_PERMISSION } from "./shifts.controller";

const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });
const statuses: RequestStatus[] = ["pending", "approved", "returned", "rejected", "cancelled"];
const person = {
  id: true, code: true, fullName: true,
  department: { select: { id: true, name: true } },
  position: { select: { id: true, name: true } }
} satisfies Prisma.EmployeeSelect;

function paginate<T>(rows: T[], query: PlanningQuery) {
  const limit = 50;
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

  async plans(user: AuthenticatedUser, query: PlanListQuery) {
    const scope = await this.scopes.resolve(user, [ATTENDANCE_SETUP_PERMISSION]);
    const rows = await this.prisma.shiftAssignmentPlan.findMany({
      where: query.q?.trim() ? { title: { contains: query.q.trim(), mode: "insensitive" } } : {},
      select: { id: true, title: true, active: true, from: true, to: true, createdAt: true, config: true, scope: true, approvalRequest: { select: planApprovalSelect } }
    });
    const visible = rows.flatMap(({ config: value, scope: savedScope, ...row }) => {
      if (!savedScope || !planScopeContains(scope, savedScope as unknown as typeof scope)) return [];
      const config = value as unknown as PlanConfig;
      return [{ ...row, kind: config.kind, category: config.category, mode: config.mode, config }];
    });
    const counts = {
      all: visible.length,
      groups: visible.filter((row) => row.kind === "groups").length,
      individual: visible.filter((row) => row.kind === "individual").length,
      mobile: visible.filter((row) => row.kind === "mobile").length,
      pending: visible.filter((row) => row.approvalRequest?.status === "pending").length
    };
    const sort = query.sort ?? "createdAt";
    const direction = (query.direction ?? (query.sort ? "asc" : "desc")) === "asc" ? 1 : -1;
    const sorted = visible.filter((row) => (!query.kind || row.kind === query.kind) && (!query.status || row.approvalRequest?.status === query.status))
      .sort((left, right) => {
        const value = (row: typeof left) => sort === "active" ? row.active ? "active" : row.approvalRequest?.status ?? "inactive" : row[sort];
        const comparable = (row: typeof left) => {
          const field = value(row);
          return field instanceof Date ? field.toISOString() : String(field ?? "");
        };
        return direction * collator.compare(comparable(left), comparable(right)) || left.id.localeCompare(right.id);
      });
    const page = paginate(sorted, query);
    const employeeIds = [...new Set(page.items.flatMap(({ config }) => config.rows.flatMap((row) => row.employeeIds)))];
    const departmentIds = [...new Set(page.items.flatMap(({ config }) =>
      config.conditions.flat().filter((condition) => condition.field === "departmentId" && condition.operator === "in").flatMap(({ values }) => values)))];
    const [employees, departments] = await Promise.all([
      this.prisma.employee.findMany({ where: { AND: [{ id: { in: employeeIds } }, this.scopes.employeeWhere(scope)] }, select: { id: true, department: { select: { name: true } } } }),
      this.prisma.department.findMany({ where: { id: { in: scope.level === "company" ? departmentIds : departmentIds.filter((id) => scope.departmentIds.includes(id)) } }, select: { id: true, name: true } })
    ]);
    const names = new Map(departments.map(({ id, name }) => [id, name]));
    const personDepartments = new Map(employees.map(({ id, department }) => [id, department.name]));
    return {
      ...page,
      counts,
      items: page.items.map(({ config, ...row }) => ({
        ...row,
        departments: [...new Set([
          ...config.conditions.flat().filter(({ field, operator }) => field === "departmentId" && operator === "in").flatMap(({ values }) => values.map((id) => names.get(id))),
          ...config.rows.flatMap(({ employeeIds }) => employeeIds.map((id) => personDepartments.get(id)))
        ].filter((value): value is string => Boolean(value)))].sort(collator.compare)
      }))
    };
  }

  async registrations(user: AuthenticatedUser, query: RegistrationListQuery) {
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
    const rows = [...employees.values()].sort((a, b) => direction * collator.compare(sortValue(a.employee), sortValue(b.employee)) || collator.compare(a.employee.code, b.employee.code) || a.employee.id.localeCompare(b.employee.id));
    return paginate(rows, query);
  }
}
