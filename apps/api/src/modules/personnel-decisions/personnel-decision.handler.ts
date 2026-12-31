import { fillAutoDepartmentFields } from "../employee-fields/auto-department-fields";
import { BadRequestException, ConflictException, Injectable, OnModuleInit } from "@nestjs/common";
import { JobCatalogStatus, Prisma, type Request } from "@prisma/client";
import { PiiCipherService, type PiiField } from "../../common/pii/pii-cipher.service";
import { companyDay } from "../approvals/engine/company-day";
import { RequestTypeRegistry, type ConditionFieldDef, type HandlerContext, type RequestSummary, type RequestTypeHandler } from "../approvals/engine/request-types";
import { parsePayload } from "../attendance-requests/request-day";
import { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import { termsOf, writeWorkHistory, type Terms } from "../work-history/work-history";
import { CreatePersonnelDecisionDto, DECISION_KIND_LABEL, type DecisionKind } from "./personnel-decisions.dto";

// HR-19 (Phase 4 task 7, decision D4): personnel decisions go through the approval engine. Approval
// applies them on their effective date: now when the date has come, else by the worker
// (PersonnelDecisionsService.applyDue). Salary amounts are encrypted inside the payload.

export const DECISION_AMOUNT: PiiField = { table: "Request", column: "payload.personnel_decision.salary" };

type TermIds = { departmentId: string | null; positionId: string | null; jobTitleId: string | null; managerId: string | null };

export type DecisionItemPayload = {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  before: Terms & { ids: TermIds };
  after: Terms & { ids: TermIds };
  changesTerms: boolean;
  salary: { lines: { componentId: string; name: string; amount: string }[]; insuranceSalary: string | null } | null;
};

export type DecisionPayload = {
  kind: DecisionKind;
  kindLabel: string;
  number: string;
  decidedDate: string;
  effectiveDate: string;
  issuer: string | null;
  reason: string | null;
  note: string | null;
  items: DecisionItemPayload[];
  appliedAt: string | null;
};

export function decisionPayloadOf(request: Pick<Request, "payload">) {
  return request.payload as unknown as DecisionPayload;
}

const today = () => companyDay().toISOString().slice(0, 10);

// The terms a decision item changes: those whose new value differs from the value when drafted.
export function decisionChanges(before: TermIds, after: TermIds): Partial<TermIds> {
  return Object.fromEntries((Object.keys(after) as (keyof TermIds)[]).filter((key) => after[key] !== before[key] && after[key] !== null).map((key) => [key, after[key]])) as Partial<TermIds>;
}

@Injectable()
export class PersonnelDecisionHandler implements RequestTypeHandler<DecisionPayload>, OnModuleInit {
  readonly type = "personnel_decision" as const;
  readonly internalOnly = true;

  constructor(
    private readonly registry: RequestTypeRegistry,
    private readonly pii: PiiCipherService,
    private readonly salary: SalaryProfilesService
  ) {}

  onModuleInit() {
    this.registry.register(this);
  }

  async present(request: Request) {
    const payload = decisionPayloadOf(request);
    return {
      canCancel: !payload.appliedAt,
      payload: {
        ...payload,
        items: payload.items.map(({ salary, ...item }) => ({
          ...item,
          salary: salary ? { lines: salary.lines.map(({ componentId, name }) => ({ componentId, name })) } : null
        }))
      }
    };
  }

  async prepare(raw: unknown, context: HandlerContext): Promise<{ payload: DecisionPayload; summary: RequestSummary }> {
    const dto = await parsePayload(CreatePersonnelDecisionDto, raw, "Thông tin quyết định chưa hợp lệ: cần loại, ngày quyết định, ngày hiệu lực và ít nhất một nhân viên.");
    const number = (raw as { number?: string }).number?.trim();
    if (!number) throw new BadRequestException("Thiếu số quyết định.");
    if (dto.effectiveDate < dto.decidedDate) throw new BadRequestException("Ngày hiệu lực không được trước ngày quyết định.");
    const ids = dto.items.map((item) => item.employeeId);
    if (new Set(ids).size !== ids.length) throw new BadRequestException("Mỗi nhân viên chỉ có một dòng trong quyết định.");

    const tx = context.tx;
    const employees = await tx.employee.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, fullName: true, departmentId: true, positionId: true, jobTitleId: true, managerId: true, status: true } });
    const byId = new Map(employees.map((employee) => [employee.id, employee]));
    const componentIds = [...new Set(dto.items.flatMap((item) => item.salary?.lines.map((line) => line.componentId) ?? []))];
    const components = new Map((await tx.salaryComponent.findMany({ where: { id: { in: componentIds } } })).map((component) => [component.id, component]));

    const items: DecisionItemPayload[] = [];
    for (const item of dto.items) {
      const employee = byId.get(item.employeeId);
      if (!employee) throw new BadRequestException("Nhân viên trong quyết định không tồn tại.");
      if (employee.status === "resigned") throw new BadRequestException(`${employee.fullName} đã nghỉ việc.`);
      const beforeIds: TermIds = { departmentId: employee.departmentId, positionId: employee.positionId, jobTitleId: employee.jobTitleId, managerId: employee.managerId };
      const afterIds: TermIds = {
        departmentId: item.departmentId || beforeIds.departmentId,
        positionId: item.positionId || beforeIds.positionId,
        jobTitleId: item.jobTitleId || beforeIds.jobTitleId,
        managerId: item.managerId || beforeIds.managerId
      };
      if (afterIds.managerId === employee.id) throw new BadRequestException(`${employee.fullName} không thể là quản lý của chính mình.`);
      const [before, after] = await Promise.all([termsOf(tx, beforeIds), termsOf(tx, afterIds)]);
      if ((item.departmentId && !after.department) || (item.positionId && !after.position) || (item.jobTitleId && !after.jobTitle) || (item.managerId && !after.manager)) {
        throw new BadRequestException(`Phòng ban, vị trí, chức vụ hoặc quản lý mới của ${employee.fullName} không tồn tại.`);
      }
      const changesTerms = (Object.keys(afterIds) as (keyof TermIds)[]).some((key) => afterIds[key] !== beforeIds[key]);
      let salary: DecisionItemPayload["salary"] = null;
      if (item.salary) {
        const lines = item.salary.lines.map((line) => {
          const component = components.get(line.componentId);
          if (!component || component.status !== JobCatalogStatus.active) throw new BadRequestException("Khoản lương không tồn tại hoặc đã ngừng dùng.");
          return { componentId: component.id, name: component.name, amount: this.pii.encryptAmount(line.amount, DECISION_AMOUNT) };
        });
        salary = { lines, insuranceSalary: item.salary.insuranceSalary === undefined ? null : this.pii.encryptAmount(item.salary.insuranceSalary, DECISION_AMOUNT) };
      }
      if (dto.kind === "salary_adjustment" && !salary) throw new BadRequestException(`Nhập mức lương mới cho ${employee.fullName}.`);
      if (dto.kind !== "salary_adjustment" && !changesTerms && !salary) throw new BadRequestException(`Chọn phòng ban, vị trí, chức vụ hoặc quản lý mới cho ${employee.fullName}.`);
      items.push({ employeeId: employee.id, employeeCode: employee.code, employeeName: employee.fullName, before: { ...before, ids: beforeIds }, after: { ...after, ids: afterIds }, changesTerms, salary });
    }

    const payload: DecisionPayload = {
      kind: dto.kind,
      kindLabel: DECISION_KIND_LABEL[dto.kind],
      number,
      decidedDate: dto.decidedDate,
      effectiveDate: dto.effectiveDate,
      issuer: dto.issuer?.trim() || null,
      reason: dto.reason?.trim() || null,
      note: dto.note?.trim() || null,
      items,
      appliedAt: null
    };
    const effective = new Date(`${dto.effectiveDate}T00:00:00.000Z`);
    const names = items.map((item) => item.employeeName);
    return {
      payload,
      summary: { title: `${payload.kindLabel} ${number}: ${names.slice(0, 2).join(", ")}${names.length > 2 ? ` và ${names.length - 2} người khác` : ""}`, subType: dto.kind, fromDate: effective, toDate: effective, quantity: null, unit: null }
    };
  }

  conditionFields(): ConditionFieldDef[] {
    return [
      { key: "decision_kind", label: "Loại quyết định (transfer / appointment / dismissal / salary_adjustment)", kind: "text" },
      { key: "employee_count", label: "Số nhân viên trong quyết định", kind: "number" }
    ];
  }

  conditionRecord(request: Request) {
    const payload = decisionPayloadOf(request);
    return { decision_kind: payload.kind, employee_count: payload.items?.length ?? 0 };
  }

  // Approved: applied now if its date has come, else by the worker on that date.
  async onApproved(request: Request, context: HandlerContext) {
    if (decisionPayloadOf(request).effectiveDate <= today()) await this.apply(context.tx, request, context.actorId ?? null);
  }

  async onCancelledAfterApproval(request: Request) {
    if (decisionPayloadOf(request).appliedAt) throw new ConflictException("Quyết định đã có hiệu lực và đã áp vào hồ sơ; hãy lập quyết định mới để điều chỉnh.");
  }

  // Writes the new terms and salary, and the work history; marks the payload applied (once).
  async apply(tx: Prisma.TransactionClient, request: Request, actorId: string | null) {
    const payload = decisionPayloadOf(request);
    if (payload.appliedAt) return false;
    for (const item of payload.items) {
      if (item.changesTerms) {
        // Only what this decision changes is written: another decision may have changed the other
        // terms since this one was drafted. "Before" is read now, when the change happens.
        const changed = decisionChanges(item.before.ids, item.after.ids);
        const current = await tx.employee.findUniqueOrThrow({ where: { id: item.employeeId }, select: { departmentId: true, positionId: true, jobTitleId: true, managerId: true } });
        const afterIds = { ...current, ...changed };
        const title = changed.jobTitleId ? item.after.jobTitle?.name : undefined;
        await tx.employee.update({ where: { id: item.employeeId }, data: { ...changed, ...(title ? { title } : {}) } as Prisma.EmployeeUncheckedUpdateInput });
        if (changed.departmentId) await fillAutoDepartmentFields(tx, this.pii, [item.employeeId]);
        const [beforeNow, afterNow] = await Promise.all([termsOf(tx, current), termsOf(tx, afterIds)]);
        await writeWorkHistory(tx, {
          employeeId: item.employeeId,
          kind: "decision",
          effectiveDate: payload.effectiveDate,
          title: `${payload.kindLabel} ${payload.number}`,
          before: { ...beforeNow },
          after: { ...afterNow },
          sourceType: "decision",
          sourceId: request.id,
          note: payload.reason,
          createdById: actorId
        });
      }
      if (item.salary) {
        await this.salary.insert(tx, item.employeeId, {
          effectiveFrom: payload.effectiveDate,
          note: `${payload.kindLabel} ${payload.number}`,
          insuranceSalary: item.salary.insuranceSalary ? this.pii.decryptAmount(item.salary.insuranceSalary, DECISION_AMOUNT) : null,
          lines: item.salary.lines.map((line) => ({ componentId: line.componentId, amount: this.pii.decryptAmount(line.amount, DECISION_AMOUNT) })),
          sourceType: "decision",
          sourceId: request.id,
          createdById: actorId
        });
      }
    }
    await tx.request.update({ where: { id: request.id }, data: { payload: { ...payload, appliedAt: new Date().toISOString() } as unknown as Prisma.InputJsonValue } });
    return true;
  }
}
