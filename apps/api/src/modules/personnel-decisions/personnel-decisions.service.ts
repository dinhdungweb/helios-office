import { ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import type { Request } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { companyDay } from "../approvals/engine/company-day";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EMPLOYEE_DIRECTORY_KEYS, EMPLOYEE_MANAGE_KEYS } from "../employees/employee-permissions";
import { RequestsService } from "../requests/requests.service";
import { SALARY_VIEW_PERMISSIONS, SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import { DECISION_AMOUNT, PersonnelDecisionHandler, decisionPayloadOf, type DecisionPayload } from "./personnel-decision.handler";
import type { CreatePersonnelDecisionDto, DecisionListQueryDto } from "./personnel-decisions.dto";

// HR-19 (Phase 4 task 7): the "Quyết định" module. Decisions are requests of type personnel_decision
// (approval, delegation, deadlines and timeline come from the engine); this service checks the
// permissions the generic requests API does not know and lists decisions by the people they concern.

const STATUS_GROUP: Record<string, "pending" | "approved" | "rejected" | "other"> = {
  pending: "pending",
  returned: "pending",
  draft: "other",
  approved: "approved",
  rejected: "rejected",
  cancelled: "rejected",
  recalled: "rejected"
};

@Injectable()
export class PersonnelDecisionsService {
  private readonly logger = new Logger("PersonnelDecisions");

  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService,
    private readonly requests: RequestsService,
    private readonly handler: PersonnelDecisionHandler,
    private readonly salary: SalaryProfilesService,
    private readonly pii: PiiCipherService,
    private readonly audit: AuditService
  ) {}

  async create(user: AuthenticatedUser, dto: CreatePersonnelDecisionDto) {
    if (!user.account?.employeeId) throw new ForbiddenException("Tài khoản cần gắn hồ sơ nhân sự để lập quyết định.");
    const employees = await this.prisma.employee.findMany({ where: { id: { in: dto.items.map((item) => item.employeeId) } }, select: { id: true, departmentId: true, fullName: true } });
    for (const employee of employees) {
      if (!(await this.inScope(user, EMPLOYEE_MANAGE_KEYS, employee))) throw new ForbiddenException(`Cần quyền quản lý hồ sơ của ${employee.fullName}.`);
      const item = dto.items.find((row) => row.employeeId === employee.id);
      if (item?.salary && !(await this.salary.canManageDepartment(user, employee.departmentId))) throw new ForbiddenException(`Cần quyền quản lý lương của ${employee.fullName}.`);
    }
    const number = dto.number?.trim() || (await this.nextNumber(dto.decidedDate));
    const { followerIds, ...payload } = dto;
    const created = await this.requests.create(user, { type: "personnel_decision", payload: { ...payload, number }, submit: true, followerIds }, { internal: true });
    return { id: (created as { id: string }).id, number };
  }

  async list(user: AuthenticatedUser, query: DecisionListQueryDto) {
    const rows = await this.prisma.request.findMany({ where: { type: "personnel_decision" }, include: { requester: { select: { id: true, fullName: true } } }, orderBy: [{ fromDate: "desc" }, { createdAt: "desc" }] });
    const visible = [];
    for (const row of rows) {
      if (!(await this.canView(user, row))) continue;
      const group = STATUS_GROUP[row.status] ?? "other";
      if (query.status && query.status !== "all" && group !== query.status) continue;
      visible.push(this.summary(row));
    }
    return visible;
  }

  async detail(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.request.findFirst({
      where: { id, type: "personnel_decision" },
      include: {
        requester: { select: { id: true, fullName: true } },
        steps: { orderBy: [{ round: "asc" }, { openedAt: "asc" }], include: { assignees: { include: { employee: { select: { id: true, fullName: true } } } } } }
      }
    });
    if (!row || !(await this.canView(user, row))) throw new NotFoundException("Không tìm thấy quyết định.");
    const payload = decisionPayloadOf(row);
    const items = [];
    const salaryViews = new Set<string>();
    for (const item of payload.items) {
      const canSeeSalary = item.salary && await this.canViewSalary(user, item.employeeId);
      items.push({
        ...item,
        salary: item.salary
          ? {
              hidden: !canSeeSalary,
              lines: item.salary.lines.map((line) => ({ componentId: line.componentId, name: line.name, amount: canSeeSalary ? this.pii.decryptAmount(line.amount, DECISION_AMOUNT) : null })),
              insuranceSalary: canSeeSalary && item.salary.insuranceSalary ? this.pii.decryptAmount(item.salary.insuranceSalary, DECISION_AMOUNT) : null
            }
          : null
      });
      if (canSeeSalary && user.account?.employeeId !== item.employeeId) salaryViews.add(item.employeeId);
    }
    if (salaryViews.size) {
      const context = this.audit.contextFields();
      await this.prisma.auditLog.createMany({ data: [...salaryViews].map((employeeId) => ({
        ...context, actorId: user.account?.employeeId, action: "salary.view", entityType: "Employee",
        entityId: employeeId, afterValue: { requestId: row.id }
      })) });
    }
    return {
      ...this.summary(row),
      issuer: payload.issuer,
      reason: payload.reason,
      note: payload.note,
      appliedAt: payload.appliedAt,
      items,
      steps: row.steps.map((step) => ({
        id: step.id,
        name: step.name,
        status: step.status,
        assignees: step.assignees.map((assignee) => ({ id: assignee.employee.id, fullName: assignee.employee.fullName, status: assignee.status }))
      }))
    };
  }

  // Run by the worker: approved decisions whose effective date has come and that are not applied yet.
  async applyDue() {
    const due = await this.prisma.request.findMany({ where: { type: "personnel_decision", status: "approved", fromDate: { lte: companyDay() } } });
    let applied = 0;
    for (const request of due) {
      if (decisionPayloadOf(request).appliedAt) continue;
      try {
        const done = await this.prisma.$transaction(async (tx) => {
          // Re-read inside the transaction so two workers cannot apply it twice.
          const fresh = await tx.request.findUniqueOrThrow({ where: { id: request.id } });
          if (fresh.status !== "approved") return false;
          return this.handler.apply(tx, fresh, null);
        });
        if (done) applied += 1;
      } catch (error) {
        this.logger.warn(`Decision ${request.code} not applied: ${error instanceof Error ? error.message : error}`);
      }
    }
    return { applied };
  }

  private summary(row: Request & { requester: { id: string; fullName: string } }) {
    const payload = decisionPayloadOf(row);
    return {
      id: row.id,
      code: row.code,
      status: row.status,
      statusGroup: STATUS_GROUP[row.status] ?? "other",
      kind: payload.kind,
      kindLabel: payload.kindLabel,
      number: payload.number,
      decidedDate: payload.decidedDate,
      effectiveDate: payload.effectiveDate,
      applied: Boolean(payload.appliedAt),
      requester: row.requester,
      employees: payload.items.map((item) => ({ id: item.employeeId, code: item.employeeCode, fullName: item.employeeName, departmentName: (item.after.department ?? item.before.department)?.name ?? null })),
      hasSalary: payload.items.some((item) => item.salary),
      createdAt: row.createdAt
    };
  }

  private async canView(user: AuthenticatedUser, row: Pick<Request, "requesterId" | "payload">) {
    const own = user.account?.employeeId;
    const payload = row.payload as unknown as DecisionPayload;
    if (own && (row.requesterId === own || payload.items.some((item) => item.employeeId === own))) return true;
    const employees = await this.prisma.employee.findMany({ where: { id: { in: payload.items.map((item) => item.employeeId) } }, select: { id: true, departmentId: true } });
    for (const employee of employees) if (await this.inScope(user, EMPLOYEE_DIRECTORY_KEYS, employee)) return true;
    return false;
  }

  private async canViewSalary(user: AuthenticatedUser, employeeId: string) {
    if (user.account?.employeeId === employeeId) return true;
    const employee = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true, departmentId: true } });
    return Boolean(employee) && this.inScope(user, SALARY_VIEW_PERMISSIONS, employee!);
  }

  private async inScope(user: AuthenticatedUser, keys: readonly string[], employee: { id: string; departmentId: string }) {
    const account = user.account;
    if (!account) return false;
    if (account.adminRole !== "system_admin" && (await this.dataScope.grantsFor(account.id, keys)).length === 0) return false;
    const scope = await this.dataScope.resolve(user, keys);
    if (scope.level === "company") return true;
    return scope.employeeIds.includes(employee.id) || scope.departmentIds.includes(employee.departmentId);
  }

  // QĐ-2026-001, per year of the decision date.
  private async nextNumber(decidedDate: string) {
    const year = decidedDate.slice(0, 4);
    const prefix = `QĐ-${year}-`;
    const rows = await this.prisma.request.findMany({ where: { type: "personnel_decision" }, select: { payload: true } });
    const max = rows.reduce((highest, row) => {
      const number = (row.payload as { number?: string } | null)?.number;
      const value = number?.startsWith(prefix) ? Number(number.slice(prefix.length)) : 0;
      return Number.isInteger(value) && value > highest ? value : highest;
    }, 0);
    return `${prefix}${String(max + 1).padStart(3, "0")}`;
  }
}
