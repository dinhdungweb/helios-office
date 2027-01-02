import { changeRecordComment, commentRights, replyRoot, visibleComment, type RecordThread } from "../../common/discussion/comment-thread";
import { readCommentSettings } from "../../common/discussion/comment-settings";
import type { EditRecordCommentDto } from "../../common/discussion/thread.dto";
import { prepareComment, withCommentFiles } from "../../common/discussion/comment-content";
import { ObjectStorageService } from "../../common/files/object-storage.service";
import { applicableReasons, appendixDescription, appendixMeta, type AppendixTermination } from "./appendix-content";
import type { TerminateAppendixDto } from "./contracts.dto";
import { activeParent, appendixPeriodIds, availableAppendixCode, checkAppendixDates } from "./appendix-rules";
import { decisionPayloadOf } from "../personnel-decisions/personnel-decision.handler";
import { planWidget, sources, type InsuranceEntry, type MetricRow, type WidgetQuery } from "./contract-statistics";
import { EMPLOYEE_MANAGE_KEYS, EMPLOYEE_DIRECTORY_KEYS } from "../employees/employee-permissions";
import { maskedPeriods } from "./contract-masked-pay";
import { SALARY_VIEW_PERMISSIONS } from "../salary-profiles/salary-profiles.service";
import type { ContractPay } from "./contract-export-pay";
import { editorField, validateEditorContent, salaryCells, snapshotCells } from "./contract-directory";
import type { ContractEditorInput } from "./contracts.dto";
import type { Request as WorkflowRequest } from "@prisma/client";
import { ApprovalEngineService } from "../approvals/engine/approval-engine.service";
import { legacyContractTypeNames, type ContractTypeReference } from "./contract-type-names";
import { contractNumber } from "./contract-number";
import { directContractPolicy, lockContractSettings, readContractSettings } from "./contract-settings";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { JobCatalogStatus, Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { companyDay } from "../approvals/engine/company-day";
import type { AuthenticatedUser } from "../auth/auth.types";
import { SALARY_PII, SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import { componentCode } from "../salary-profiles/salary-profiles.service";
import { readGradeChoices } from "../salary-profiles/salary-grade-choices";
import { resolveSalaryGrade } from "../salary-profiles/salary-grade-rules";
import { termsOf, writeWorkHistory } from "../work-history/work-history";
import { addDays, displayStatus, effectiveEnd, overlapping, suggestEndDate, type ContractDates } from "./contract-rules";
import { lockContractEmployees } from "./contract-transfer-access";
import type {
  ContractListQueryDto,
  ContractTermsDto,
  ContractTypeDto,
  CreateContractAppendixDto,
  CreateContractDto,
  RenewContractDto,
  TerminateContractDto,
  UpdateContractAppendixDto,
  UpdateContractDto,
  UpdateContractTypeDto
} from "./contracts.dto";

// CT-01 → CT-12 (Phase 4 task 5). Contracts are read by HR within their data scope; the salary
// written on a contract (CT-09) only by the employee and HR holding permission.salary.view.
export const CONTRACT_VIEW_KEYS = ["permission.hrm-contracts.view", "permission.hrm-contracts.manage", "employees.department.manage", "system.accounts.manage"];
export const CONTRACT_MANAGE_KEYS = ["permission.hrm-contracts.manage", "employees.department.manage"];

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);
const iso = (value: Date | null | undefined) => (value ? value.toISOString().slice(0, 10) : null);
const today = () => iso(companyDay())!;
const byGrade = (data: Prisma.JsonValue) => !!data && typeof data === "object" && !Array.isArray(data) && data.salaryForm === "grade";

const contractInclude = {
  employee: { select: { id: true, code: true, fullName: true, status: true, departmentId: true, department: { select: { name: true } } } },
  contractType: true,
  appendices: { orderBy: { effectiveFrom: "asc" } }
} satisfies Prisma.ContractInclude;
type ContractRow = Prisma.ContractGetPayload<{ include: typeof contractInclude }>;

const datesOf = (row: { status: string; startDate: Date; endDate: Date | null; terminatedAt: Date | null }): ContractDates => ({
  status: row.status,
  startDate: iso(row.startDate)!,
  endDate: iso(row.endDate),
  terminatedAt: iso(row.terminatedAt)
});

type ContractChange = { employeeId: string; departmentId: string } & (
  | { operation: "create"; dto: CreateContractDto }
  | { operation: "update"; id: string; dto: UpdateContractDto }
  | { operation: "renew"; id: string; dto: RenewContractDto }
);
type ContractDraft = { change: ContractChange; actorId: string; version?: string };
type NumberPolicy = Awaited<ReturnType<typeof readContractSettings>>;
const draftField = { table: "ContractApprovalDraft", column: "dataCipher" };

const discussionFields = {
  id: true, parentId: true, body: true, bodyHtml: true, authorName: true, authorId: true,
  createdAt: true, updatedAt: true, editedAt: true
} as const;

async function contractMessages(prisma: PrismaService, user: AuthenticatedUser,
  comments: Prisma.ContractCommentGetPayload<{ select: typeof discussionFields }>[],
  purpose: "contract_comment_attachment" | "appendix_comment_attachment") {
  if (!comments.length) return [];
  const [messages, settings] = await Promise.all([
    withCommentFiles(prisma, comments, purpose), readCommentSettings(prisma)
  ]);
  return messages.map(({ authorId, ...message }) => ({
    ...message, ...commentRights({ authorId, createdAt: message.createdAt }, user.account?.id ?? null, settings.commentEditLimitHours)
  }));
}

@Injectable()
export class ContractsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService,
    private readonly audit: AuditService,
    private readonly pii: PiiCipherService,
    private readonly salary: SalaryProfilesService,
    private readonly approvals?: ApprovalEngineService,
    private readonly storage?: ObjectStorageService
  ) {}

  // --- contract types (CT-08) -----------------------------------------------------------------------

  listTypes(includeArchived = false) {
    return this.prisma.contractType.findMany({ where: includeArchived ? undefined : { status: JobCatalogStatus.active }, orderBy: [{ isProbation: "desc" }, { name: "asc" }] });
  }

  async createType(user: AuthenticatedUser, dto: ContractTypeDto) {
    const code = dto.code ?? componentCode(dto.name);
    if (await this.prisma.contractType.findUnique({ where: { code } })) throw new ConflictException(`Mã loại hợp đồng ${code} đã có.`);
    const created = await this.prisma.contractType.create({ data: { code, name: dto.name.trim(), durationMonths: dto.durationMonths ?? null, isProbation: dto.isProbation ?? false, description: dto.description } });
    await this.writeAudit(user, "contract_type.create", "ContractType", created.id, null, created);
    return created;
  }

  async updateType(user: AuthenticatedUser, id: string, dto: UpdateContractTypeDto) {
    const before = await this.prisma.contractType.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("Không tìm thấy loại hợp đồng.");
    if (dto.code && dto.code !== before.code && (await this.prisma.contractType.findUnique({ where: { code: dto.code } }))) throw new ConflictException(`Mã loại hợp đồng ${dto.code} đã có.`);
    const status = dto.status === undefined ? undefined : dto.status === "archived" ? JobCatalogStatus.archived : JobCatalogStatus.active;
    const updated = await this.prisma.contractType.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        code: dto.code,
        durationMonths: dto.durationMonths === undefined ? undefined : dto.durationMonths,
        isProbation: dto.isProbation,
        description: dto.description,
        ...(status ? { status, archivedAt: status === JobCatalogStatus.archived ? (before.archivedAt ?? new Date()) : null } : {})
      }
    });
    await this.writeAudit(user, "contract_type.update", "ContractType", id, before, updated);
    return updated;
  }

  async deleteType(user: AuthenticatedUser, id: string) {
    const before = await this.prisma.contractType.findUnique({ where: { id }, include: { _count: { select: { contracts: true } } } });
    if (!before) throw new NotFoundException("Không tìm thấy loại hợp đồng.");
    if (before._count.contracts > 0) throw new ConflictException("Loại này đã có hợp đồng; chuyển sang Không hoạt động thay vì xoá.");
    await this.prisma.contractType.delete({ where: { id } });
    await this.writeAudit(user, "contract_type.delete", "ContractType", id, before, null);
    return { id };
  }

  // --- contracts ------------------------------------------------------------------------------------

  private async editorAccess(user: AuthenticatedUser, slot: string, employeeId: string, salary: boolean) {
    const employee = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true, departmentId: true } });
    if (!employee || !(await this.canManage(user, employee)) || (salary && !(await this.canSetEmployeeSalary(user, employee)))) {
      throw new ForbiddenException("Không còn quyền mở bản nháp này.");
    }
    if (slot === "create") return undefined;
    const source = await this.prisma.contract.findFirst({
      where: { id: slot.split(":")[1], employeeId, status: "active" },
      select: { updatedAt: true }
    });
    if (!source) throw new ConflictException("Hợp đồng gốc không còn hiệu lực.");
    return source.updatedAt.toISOString();
  }

  async editorDraft(user: AuthenticatedUser, slot: string) {
    const accountId = user.account!.id;
    const entry = await this.prisma.contractFormDraft.findUnique({ where: { accountId_slot: { accountId, slot } } });
    if (!entry) return { draft: null };
    const info = { id: entry.id, version: entry.updatedAt };
    try {
      const version = await this.editorAccess(user, slot, entry.employeeId, entry.salary);
      const data = JSON.parse(this.pii.decrypt(entry.dataCipher, editorField));
      if (data.sourceVersion !== version) return { draft: info, stale: true };
      await this.writeAudit(user, "contract.draft.read", "ContractFormDraft", entry.id, null, null);
      return { draft: info, content: data.content as string };
    } catch (e) {
      if (e instanceof ForbiddenException || e instanceof ConflictException) return { draft: info, stale: true };
      throw e;
    }
  }

  async saveEditorDraft(user: AuthenticatedUser, input: ContractEditorInput) {
    const accountId = user.account!.id;
    const { slot, employeeId, content } = input;
    const salary = validateEditorContent(content, employeeId);
    const sourceVersion = await this.editorAccess(user, slot, employeeId, salary);
    const conflict = new ConflictException("Bản nháp hoặc hợp đồng đã thay đổi. Hãy tải lại trang.");
    if (sourceVersion !== input.sourceVersion) throw conflict;
    const dataCipher = this.pii.encrypt(JSON.stringify({ content, sourceVersion }), editorField);
    const data = { accountId, slot, employeeId, salary, dataCipher };
    try {
      const saved = input.version
        ? await this.prisma.contractFormDraft.update({
            where: { accountId_slot: { accountId, slot }, updatedAt: new Date(input.version) },
            data
          })
        : await this.prisma.contractFormDraft.create({ data });
      await this.writeAudit(user, "contract.draft.save", "ContractFormDraft", saved.id, null, null);
      return { id: saved.id, version: saved.updatedAt };
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2025"].includes(e.code)) throw conflict;
      throw e;
    }
  }

  async discardEditorDraft(user: AuthenticatedUser, id: string, updatedAt: string) {
    const { count } = await this.prisma.contractFormDraft.deleteMany({
      where: { id, accountId: user.account!.id, updatedAt: new Date(updatedAt) }
    });
    if (!count) throw new ConflictException("Bản nháp đã thay đổi hoặc đã bị xóa.");
    await this.writeAudit(user, "contract.draft.delete", "ContractFormDraft", id, null, null);
    return { id };
  }

  private async directoryScope(user: AuthenticatedUser, keys: readonly string[]) {
    const account = user.account!;
    if (account.adminRole !== "system_admin" && !(await this.dataScope.grantsFor(account.id, keys)).length) return null;
    return this.dataScope.employeeWhere(await this.dataScope.resolve(user, keys));
  }

  async directoryOptions(user: AuthenticatedUser) {
    const actor = user.account?.employeeId;
    const view = await this.directoryScope(user, CONTRACT_VIEW_KEYS);
    if (!view) return { components: [], pending: [], salary: false };
    const salary = !!(await this.salaryWhere(user, view));
    const components = salary
      ? await this.prisma.salaryComponent.findMany({
          where: { status: "active" },
          orderBy: [{ kind: "desc" }, { catalogNumber: "asc" }],
          select: { id: true, name: true }
        })
      : [];
    const requests = actor
      ? await this.prisma.request.findMany({
          where: {
            type: "labor_contract",
            status: "pending",
            OR: [
              { requesterId: actor },
              { steps: { some: { status: "active", assignees: { some: { employeeId: actor, status: "pending" } } } } }
            ]
          },
          orderBy: { submittedAt: "desc" },
          select: {
            id: true,
            code: true,
            payload: true,
            round: true,
            steps: {
              where: { status: { in: ["active", "approved"] } },
              select: {
                name: true,
                status: true,
                round: true,
                assignees: { where: { status: "pending" }, select: { employee: { select: { fullName: true } } } }
              }
            }
          }
        })
      : [];
    const pending = requests.map((row) => {
      const payload = row.payload as Prisma.JsonObject;
      const active = row.steps.filter((s) => s.status === "active" && s.round === row.round);
      return {
        id: row.id,
        number: row.code,
        code: String(payload.code ?? ""),
        employee: String(payload.employeeName ?? ""),
        sourceId: typeof payload.sourceId === "string" ? payload.sourceId : null,
        approvalStatus: row.steps.some((s) => s.status === "approved" && s.round === row.round) ? "Đang duyệt" : "Chờ duyệt",
        approvers: active.flatMap((s) => s.assignees.map((a) => a.employee.fullName)),
        step: active.map((s) => s.name).join(", ") || "Chờ duyệt"
      };
    });
    return { components, pending, salary };
  }

  private async salaryWhere(user: AuthenticatedUser, view: Prisma.EmployeeWhereInput) {
    const actor = user.account?.employeeId;
    const permission = await this.directoryScope(user, SALARY_VIEW_PERMISSIONS);
    if (permission && !Object.keys(permission).length) return { employee: view };
    const OR: Prisma.ContractWhereInput[] = permission ? [{ employee: permission }] : [];
    if (actor) {
      OR.push({ employeeId: actor });
      if ((await readContractSettings(this.prisma)).allowSalaryView) OR.push({ createdById: actor });
    }
    return OR.length ? { employee: view, OR } : null;
  }

  private async readableSalary(user: AuthenticatedUser) {
    const view = await this.directoryScope(user, CONTRACT_VIEW_KEYS);
    return view && this.salaryWhere(user, view);
  }

  async salaryExportComponents(user: AuthenticatedUser) {
    // Field labels are visible to contract readers. Actual amounts require separate row-level grants.
    if (!await this.directoryScope(user, CONTRACT_VIEW_KEYS)) return null;
    return this.prisma.salaryComponent.findMany({
      where: { status: "active" }, orderBy: [{ kind: "desc" }, { catalogNumber: "asc" }],
      select: { id: true, name: true }
    });
  }

  async assertExportScope(user: AuthenticatedUser, ids: string[]) {
    const employee = await this.directoryScope(user, CONTRACT_VIEW_KEYS);
    if (!employee || !ids.length || await this.prisma.contract.count({ where: { employee, id: { in: ids } } }) !== ids.length)
      throw new ForbiddenException("Phạm vi hợp đồng đã thay đổi. Vui lòng export lại.");
  }

  async salaryExportIds(user: AuthenticatedUser, ids: string[]) {
    const where = await this.readableSalary(user);
    if (!where || !ids.length) return [];
    const rows = await this.prisma.contract.findMany({ where: { ...where, id: { in: ids } }, select: { id: true } });
    return rows.map(r => r.id);
  }

  async directorySalaries(user: AuthenticatedUser, ids: string[]) {
    const pay = await this.contractPay(user, ids);
    return Object.fromEntries(Object.entries(pay).map(([id, value]) => [id, value.cells]));
  }

  // Shared with the directory so effective dates, appendix precedence and decryption have one source.
  async contractPay(user: AuthenticatedUser, ids: string[]): Promise<Record<string, ContractPay>> {
    const where = await this.readableSalary(user);
    if (!where || !ids.length) return {};
    const rows = await this.prisma.contract.findMany({ where: { ...where, id: { in: ids } }, include: contractInclude });
    if (!rows.length) return {};
    const profiles = await this.prisma.salaryProfile.findMany({
      where: {
        OR: [
          { sourceType: "contract", sourceId: { in: rows.map((r) => r.id) } },
          {
            sourceType: "appendix",
            id: { in: rows.flatMap((r) => r.appendices.flatMap(appendixPeriodIds)) }
          }
        ]
      },
      include: { lines: {
        orderBy: [{ component: { kind: "desc" } }, { component: { catalogNumber: "asc" } }],
        include: { component: { select: { kind: true, code: true, name: true } } }
      } },
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }]
    });
    const now = today();
    const bySource = new Map<string, typeof profiles>();
    for (const profile of profiles) {
      if (!profile.sourceId || (profile.effectiveTo && profile.effectiveTo < profile.effectiveFrom)) continue;
      const key = profile.sourceType + ":" + profile.sourceId;
      const list = bySource.get(key) ?? [];
      list.push(profile);
      bySource.set(key, list);
    }
    const result: Record<string, ContractPay> = {};
    for (const row of rows) {
      const candidates = [
        ...(bySource.get("contract:" + row.id) ?? []),
        ...row.appendices.flatMap(a => (bySource.get("appendix:" + a.id) ?? []).filter(p => appendixPeriodIds(a).includes(p.id)))
      ].filter(p => p.employeeId === row.employeeId)
       .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime() || b.createdAt.getTime() - a.createdAt.getTime());
      const profile = candidates.find(p => iso(p.effectiveFrom)! <= now) ?? candidates.at(-1);
      if (profile) {
        const lines = profile.lines.map(line => ({
          id: line.componentId, kind: line.component.kind, code: line.component.code, name: line.component.name,
          amount: this.pii.decryptAmount(line.amount, SALARY_PII.lineAmount)
        }));
        const insurance = profile.insuranceSalary ? this.pii.decryptAmount(profile.insuranceSalary, SALARY_PII.insuranceSalary) : null;
        result[row.id] = { cells: salaryCells(lines, insurance), effectiveFrom: profile.effectiveFrom, lines };
      } else {
        const snapshot = this.contractSalary(row);
        const lines = snapshot.basicSalary == null ? [] : [{ name: "Lương cơ bản", amount: snapshot.basicSalary }];
        result[row.id] = { cells: snapshotCells(snapshot), effectiveFrom: row.startDate, lines: [...lines, ...snapshot.allowances] };
      }
    }
    await this.writeAudit(user, "contract.salary.columns", "Contract", rows[0].id, null, { ids: rows.map((r) => r.id) });
    return result;
  }

  private async insuranceScope(user: AuthenticatedUser) {
    const view = await this.directoryScope(user, CONTRACT_VIEW_KEYS);
    const manage = await this.directoryScope(user, EMPLOYEE_MANAGE_KEYS);
    if (!view || !manage) throw new ForbiddenException();
    return { AND: [view, manage] };
  }

  async insuranceRegister(user: AuthenticatedUser, search = "", employeeId?: string) {
    const scope = await this.insuranceScope(user);
    if (typeof search !== "string") throw new BadRequestException("Từ khóa không hợp lệ.");
    const contains = search.trim().slice(0, 100);
    const filter = { contains, mode: "insensitive" as const };
    if (employeeId !== undefined && (typeof employeeId !== "string" || !/^[\w-]{1,100}$/.test(employeeId))) {
      throw new BadRequestException("Mã hồ sơ không hợp lệ.");
    }
    const where = { ...scope, ...(employeeId ? { id: employeeId } : contains ? { OR: [{ code: filter }, { fullName: filter }] } : {}) };
    const [employees, movements] = await Promise.all([
      this.prisma.employee.findMany({ where, take: 30, orderBy: { code: "asc" }, select: { id: true, code: true, fullName: true } }),
      this.prisma.insuranceMovement.findMany({
        where: { employee: where },
        take: employeeId ? undefined : 50,
        orderBy: [{ effectiveDate: "desc" }, { createdAt: "desc" }],
        select: { id: true, kind: true, effectiveDate: true, employee: { select: { code: true, fullName: true } } }
      })
    ]);
    return { employees, movements };
  }

  async changeInsurance(user: AuthenticatedUser, input: InsuranceEntry | string) {
    const scope = await this.insuranceScope(user);
    try {
      return await this.prisma.$transaction(async (tx) => {
        let entry;
        if (typeof input === "string") {
          entry = await tx.insuranceMovement.findFirst({ where: { id: input, employee: scope } });
          if (!entry) throw new NotFoundException("Không tìm thấy biến động.");
          await tx.insuranceMovement.delete({ where: { id: entry.id } });
        } else {
          if (!(await tx.employee.findFirst({ where: { ...scope, id: input.employeeId }, select: { id: true } })))
            throw new ForbiddenException();
          entry = await tx.insuranceMovement.create({
            data: {
              employeeId: input.employeeId,
              kind: input.kind,
              effectiveDate: day(input.effectiveDate),
              createdByAccountId: user.account!.id
            }
          });
        }
        const remove = typeof input === "string";
        const record = {
          employeeId: entry.employeeId,
          kind: entry.kind,
          effectiveDate: iso(entry.effectiveDate),
          accountId: user.account!.id
        };
        await tx.auditLog.create({
          data: {
            ...this.audit.contextFields(),
            actorId: user.account!.employeeId ?? null,
            action: remove ? "insurance.movement.delete" : "insurance.movement.create",
            entityType: "InsuranceMovement",
            entityId: entry.id,
            ...(remove ? { beforeValue: record } : { afterValue: record })
          }
        });
        return { id: entry.id };
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
        throw new ConflictException("Đã có biến động cùng loại trong ngày.");
      throw e;
    }
  }

  async directoryStatistics(user: AuthenticatedUser, input?: WidgetQuery) {
    const view = await this.directoryScope(user, CONTRACT_VIEW_KEYS);
    if (!view) throw new ForbiddenException();
    const now = today();
    const plans = (input?.widgets ?? Object.keys(sources).map((id) => ({ id }))).map((w) => planWidget(w, now));
    const needs = (source: string) => plans.some((p) => p.source === source);
    const data: Record<string, MetricRow[]> = {};
    const actor = user.account!.employeeId;
    const hr = await this.directoryScope(user, EMPLOYEE_DIRECTORY_KEYS);
    const manage = needs("insurance") ? await this.directoryScope(user, EMPLOYEE_MANAGE_KEYS) : null;
    const employeeFields = {
      id: true,
      code: true,
      fullName: true,
      status: true,
      department: { select: { name: true } },
      position: { select: { name: true } },
      jobTitle: { select: { name: true } }
    } as const;
    const identity = (e: Prisma.EmployeeGetPayload<{ select: typeof employeeFields }>) => ({
      today: now,
      employeeCode: e.code,
      name: e.fullName,
      employee: e.code + " - " + e.fullName,
      department: e.department.name,
      position: e.position?.name,
      jobTitle: e.jobTitle?.name,
      employeeStatus: { active: "Đang làm việc", offboarding: "Đang nghỉ việc", onboarding: "Đang tiếp nhận", resigned: "Đã nghỉ việc" }[
        e.status
      ]
    });
    if (needs("contract")) {
      const contracts = await this.prisma.contract.findMany({
        where: { employee: view },
        orderBy: { startDate: "desc" },
        select: {
          id: true,
          employeeId: true,
          code: true,
          createdAt: true,
          createdById: true,
          departmentId: true,
          positionId: true,
          jobTitleId: true,
          workplaceId: true,
          jobLevelId: true,
          signerId: true,
          workingHours: true,
          workMode: true,
          note: true,
          terminationReason: true,
          startDate: true,
          endDate: true,
          status: true,
          terminatedAt: true,
          signedDate: true,
          type: true,
          contractType: { select: { name: true } },
          employee: { select: employeeFields },
          renewedFromId: true,
          appendices: { select: { code: true } },
          authorizationNumber: true,
          currencyCode: true,
          exchangeRate: true
        }
      });
      const select = { id: true, name: true };
      const names = (rows: { id: string; name: string }[]) => new Map(rows.map((r) => [r.id, r.name]));
      const ids = [...new Set(contracts.flatMap((c) => [c.signerId, c.createdById]).filter((id): id is string => !!id))];
      const [departments, positions, jobs, levels, places, people, typeNames] = await Promise.all([
        this.prisma.department.findMany({ select }).then(names),
        this.prisma.jobPosition.findMany({ select }).then(names),
        this.prisma.jobTitle.findMany({ select }).then(names),
        this.prisma.jobLevel.findMany({ select }).then(names),
        this.prisma.workplace.findMany({ select }).then(names),
        this.prisma.employee.findMany({ where: { AND: [view, { id: { in: ids } }] }, select: { id: true, fullName: true } }),
        legacyContractTypeNames(this.prisma, contracts)
      ]);
      // Do not expose generated salary files through counts or filter predicates.
      const needFiles = input?.widgets.some(w=>w.column==="files" || w.menu?.some(r=>r.field==="files") ||
        w.groups?.some(g=>g.rules.some(r=>r.field==="files")));
      const files = needFiles ? await this.prisma.storedFile.groupBy({
        by:["ownerId"], where:{ownerId:{in:contracts.map(c=>c.id)}, purpose:{in:["contract_scan","contract_generated"]}, status:"ready"},
        _count:{_all:true}
      }) : [];
      const attachmentCount=new Map(files.map(f=>[f.ownerId,f._count._all]));
      const authors = new Map(people.map((p) => [p.id, p.fullName]));
      const codes = new Map(contracts.map((c) => [c.id, c.code]));
      data.contract = contracts.map((c) => {
        const e = identity(c.employee);
        return {
          employeeId: c.employeeId,
          mine: !!actor && c.createdById === actor,
          values: {
            ...e,
            code: c.code,
            type: c.contractType?.name ?? typeNames.get(c.type) ?? c.type,
            start: iso(c.startDate),
            end: iso(c.endDate),
            signed: iso(c.signedDate),
            terminated: iso(c.terminatedAt),
            created: iso(companyDay(c.createdAt)),
            reason:
              (
                { resignation: "Thôi việc", new_contract: "Ký hợp đồng mới", termination_decision: "Quyết định chấm dứt HĐLĐ" } as Record<
                  string,
                  string
                >
              )[c.terminationReason ?? ""] ?? c.terminationReason,
            hours: c.workingHours,
            workMode:
              (
                {
                  fulltime: "Toàn thời gian",
                  parttime: "Bán thời gian",
                  collaborator: "Cộng tác viên",
                  expert: "Chuyên gia",
                  shift: "Theo ca",
                  product: "Khoán sản phẩm",
                  task: "Khoán công việc",
                  remote: "Làm việc từ xa",
                  hybrid: "Kết hợp"
                } as Record<string, string>
              )[c.workMode ?? ""] ?? c.workMode,
            note: c.note,
            department: departments.get(c.departmentId ?? "") ?? e.department,
            position: positions.get(c.positionId ?? "") ?? e.position,
            jobTitle: jobs.get(c.jobTitleId ?? "") ?? e.jobTitle,
            level: levels.get(c.jobLevelId ?? ""),
            workplace: places.get(c.workplaceId ?? ""),
            files: String(attachmentCount.get(c.id)??0),
            signerId: c.signerId && authors.has(c.signerId) ? c.signerId : null,
            parentId: c.renewedFromId && codes.has(c.renewedFromId) ? c.renewedFromId : null,
            signer: authors.get(c.signerId ?? ""),
            creator: authors.get(c.createdById ?? ""),
            parent: codes.get(c.renewedFromId ?? ""),
            appendix: c.appendices.map((a) => a.code).join(", "),
            authorization: c.authorizationNumber,
            currency: c.currencyCode,
            rate: c.exchangeRate,
            status: {
              active: "Đang hiệu lực",
              expired: "Hết hiệu lực",
              terminated: "Đã thanh lý",
              not_started: "Chờ hiệu lực",
              superseded: "Đã gia hạn"
            }[displayStatus(datesOf(c), now)]
          }
        };
      });
    }
    if (manage) {
      const rows = await this.prisma.insuranceMovement.findMany({
        where: { employee: { AND: [view, manage] } },
        select: {
          employeeId: true,
          createdAt: true,
          effectiveDate: true,
          kind: true,
          createdByAccountId: true,
          employee: { select: employeeFields }
        }
      });
      data.insurance = rows.map((r) => ({
        employeeId: r.employeeId,
        mine: r.createdByAccountId === user.account!.id,
        values: {
          ...identity(r.employee),
          created: iso(companyDay(r.createdAt)),
          effective: iso(r.effectiveDate),
          direction: r.kind === "increase" ? "Tăng" : "Giảm"
        }
      }));
    }
    if (hr && (needs("staff") || needs("decision"))) {
      const staff = await this.prisma.employee.findMany({
        where: { AND: [view, hr] },
        select: { ...employeeFields, startDate: true, endDate: true, createdAt: true, profileData: true }
      });
      const created =
        actor && input?.widgets.some((w) => w.mine)
          ? await this.prisma.auditLog.findMany({
              where: { actorId: actor, action: "employee.create", entityType: "Employee" },
              select: { entityId: true }
            })
          : [];
      const mine = new Set(created.map((c) => c.entityId));
      data.staff = staff.map((e) => {
        const p = e.profileData as Prisma.JsonObject | null;
        return {
          employeeId: e.id,
          mine: mine.has(e.id),
          values: {
            ...identity(e),
            created: iso(companyDay(e.createdAt)),
            joined: iso(e.startDate),
            left: iso(e.endDate),
            working: e.status !== "resigned" && iso(e.startDate)! <= now && (!e.endDate || iso(e.endDate)! >= now) ? "Có" : "Không",
            gender: p?.gender === "male" ? "Nam" : p?.gender === "female" ? "Nữ" : typeof p?.gender === "string" ? p.gender : null,
            education: typeof p?.highestEducation === "string" ? p.highestEducation : null
          }
        };
      });
      if (needs("decision")) {
        const byId = new Map(staff.map((e) => [e.id, e]));
        const decisions = await this.prisma.request.findMany({
          where: { type: "personnel_decision", status: "approved" },
          select: { id: true, payload: true, requesterId: true, createdAt: true }
        });
        data.decision = decisions.flatMap((r) => {
          const d = decisionPayloadOf(r);
          return d.items.flatMap((i) => {
            const e = byId.get(i.employeeId);
            return e
              ? [
                  {
                    employeeId: e.id,
                    recordId: r.id,
                    mine: r.requesterId === actor,
                    values: { ...identity(e), created: iso(companyDay(r.createdAt)), decided: d.decidedDate, kind: d.kindLabel }
                  }
                ]
              : [];
          });
        });
      }
    }
    const results: Record<string, number | Record<string, number>> = {};
    for (const plan of plans) if (data[plan.source]) results[plan.id] = plan.calculate(data[plan.source]);
    return results;
  }

  async list(user: AuthenticatedUser, query: ContractListQueryDto) {
    const scope = await this.dataScope.resolve(user, CONTRACT_VIEW_KEYS);
    const q = query.q?.trim();
    const rows = await this.prisma.contract.findMany({
      where: {
        employee: this.dataScope.employeeWhere(scope),
        ...(query.employeeId ? { employeeId: query.employeeId } : {}),
        ...(q ? { OR: [{ code: { contains: q, mode: "insensitive" } }, { employee: { fullName: { contains: q, mode: "insensitive" } } }, { employee: { code: { contains: q, mode: "insensitive" } } }] } : {})
      },
      include: contractInclude,
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }]
    });
    const account = user.account;
    const canEdit = account && (account.adminRole === "system_admin" ||
      (await this.dataScope.grantsFor(account.id, CONTRACT_MANAGE_KEYS)).length > 0);
    const [names, management, events] = await Promise.all([
      this.names(rows),
      canEdit ? this.dataScope.resolve(user, CONTRACT_MANAGE_KEYS) : null,
      this.prisma.auditLog.findMany({
        where: { entityType: "Contract", entityId: { in: rows.map(r => r.id) }, action: { in: ["contract.create", "contract.update", "contract.renew", "contract.import"] } },
        select: { entityId: true, action: true, actorAccount: { select: { displayName: true } }, afterValue: true },
        orderBy: { createdAt: "asc" }
      })
    ]);
    const creators = new Map<string, string>();
    const reviewed = new Set<string>();
    const direct = new Set<string>();
    for (const event of events) {
      if (event.actorAccount && !creators.has(event.entityId) && ["contract.create", "contract.import"].includes(event.action)) {
        creators.set(event.entityId, event.actorAccount.displayName);
      }
      if ((event.afterValue as Prisma.JsonObject | null)?.requestId) reviewed.add(event.entityId);
      else if (event.action === "contract.create") direct.add(event.entityId);
    }
    const now = today();
    return rows.map(row => ({
      ...this.summary(row, names, now),
      creatorName: (row.createdById && names.signers.get(row.createdById)) || creators.get(row.id) || null,
      updatedAt: row.updatedAt,
      authorizationNumber: row.authorizationNumber,
      exchangeRate: row.exchangeRate,
      currencyCode: row.currencyCode,
      approved: reviewed.has(row.id),
      savedDirectly: direct.has(row.id) && !reviewed.has(row.id),
      canManage: !!management && (management.level === "company" || management.employeeIds.includes(row.employeeId) ||
        management.departmentIds.includes(row.employee.departmentId))
    })).filter((row) => !query.status || row.status === query.status);
  }

  async mine(user: AuthenticatedUser) {
    const employeeId = user.account?.employeeId;
    if (!employeeId) throw new ForbiddenException("Tài khoản chưa gắn hồ sơ nhân sự.");
    const rows = await this.prisma.contract.findMany({
      where: { employeeId },
      include: contractInclude,
      orderBy: [{ startDate: "desc" }, { createdAt: "desc" }]
    });
    const names = await this.names(rows);
    const now = today();
    return rows.map((row) => this.summary(row, names, now));
  }

  async detail(user: AuthenticatedUser, id: string) {
    const row = await this.load(user, id, "view");
    const names = await this.appendixNames(row);
    const access = await this.salary.access(user, row.employeeId);
    const [files, renewals, salaryRows] = await Promise.all([
      this.prisma.storedFile.findMany({ where: { purpose: { in: ["contract_scan", "contract_generated", ...(access.canView ? ["contract_generated_salary"] : [])] }, ownerId: row.id, status: "ready" }, select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true, purpose: true, uploadedBy: { select: { displayName: true } } }, orderBy: { createdAt: "desc" } }),
      this.prisma.contract.findMany({ where: { OR: [{ renewedFromId: row.id }, ...(row.renewedFromId ? [{ id: row.renewedFromId }] : [])] }, select: { id: true, code: true, renewedFromId: true } }),
      access.canView ? this.salary.list(user, row.employeeId).then((history) => history.history.filter((item) => (item.sourceType === "contract" && item.sourceId === row.id) || (item.sourceType === "appendix" && row.appendices.some(a => a.id === item.sourceId && appendixPeriodIds(a).includes(item.id))))) : this.salary.contractPartyPeriods(user, row)
    ]);
    const manage = await this.canManage(user, row.employee);
    // Derive units only from rows the caller can already read, without exposing catalogue amounts.
    const allowanceIds = new Set(salaryRows?.flatMap(p => p.sourceType === "appendix"
      ? p.lines.filter(l => l.kind === "allowance").map(l => l.componentId) : []));
    const [units, comments, history] = await Promise.all([
      allowanceIds.size ? this.prisma.contractComponentSettings.findMany({
        where: { id: { in: [...allowanceIds] }, unit: { not: null } },
        select: { id: true, unit: true }
      }) : [],
      this.prisma.contractComment.findMany({ where: { contractId: id, ...visibleComment }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: discussionFields }),
      this.prisma.auditLog.findMany({ where: { entityType: "Contract", entityId: id, source: "domain" },
        orderBy: { createdAt: "desc" }, select: { id: true, action: true, createdAt: true,
          actorAccount: { select: { displayName: true } }, employee: { select: { fullName: true } } } })
    ]);
    return {
      ...this.summary(row, names, today()),
      employeeStatus: row.employee.status,
      updatedAt: row.updatedAt,
      authorizationNumber: row.authorizationNumber, currencyCode: row.currencyCode, exchangeRate: row.exchangeRate,
      comments: await contractMessages(this.prisma, user, comments, "contract_comment_attachment"),
      history: history.map(item => ({ id: item.id, action: item.action, createdAt: item.createdAt,
        authorName: item.employee?.fullName || item.actorAccount?.displayName || "Hệ thống" })),
      // Contract-party visibility does not authorize generating salary files.
      permissions: { canManage: manage, canViewSalary: access.canView, canViewContractSalary: salaryRows !== null, canManageSalary: access.canManage },
      salary: salaryRows !== null ? this.contractSalary(row) : null,
      salaryProfiles: salaryRows ?? [],
      appendixAllowanceUnits: units.length ? Object.fromEntries(units.map(u => [u.id, u.unit])) : undefined,
      maskedSalaryPeriods: salaryRows === null
        ? ((await maskedPeriods(this.prisma, [row])).get(id) ?? []).map(p => ({ ...p, effectiveFrom: iso(p.effectiveFrom)! }))
        : undefined,
      nextAppendixCode: availableAppendixCode(row.code ?? row.id.slice(0, 8), row.appendices.map(a => a.code)),
      appendices: row.appendices.map((appendix) => this.presentAppendix(appendix, names)),
      files,
      renewedFrom: renewals.find((item) => item.id === row.renewedFromId) ?? null,
      renewedBy: renewals.find((item) => item.renewedFromId === row.id) ?? null
    };
  }

  async removeContract(user: AuthenticatedUser, id: string, updatedAt: string) {
    const before = await this.load(user, id, "manage");
    return this.prisma.$transaction(async tx => {
      const policy = await lockContractSettings(tx);
      if (policy.requireApproval) throw new ConflictException("Không thể xóa khi áp dụng quy trình duyệt hợp đồng.");
      const row = await tx.contract.findUnique({
        where: { id }, include: { employee: { select: { departmentId: true } }, _count: { select: { appendices: true, comments: true } } }
      });
      if (!row || row.employeeId !== before.employeeId || row.employee.departmentId !== before.employee.departmentId ||
          row.updatedAt.getTime() !== Date.parse(updatedAt)) {
        throw new ConflictException("Hợp đồng đã thay đổi. Vui lòng tải lại trang.");
      }
      if (row.status !== "active" || row.renewedFromId || row.terminatedAt || row._count.appendices ||
          await tx.contract.count({ where: { renewedFromId: id } })) {
        throw new ConflictException("Không thể xóa hợp đồng đã thanh lý, gia hạn hoặc có phụ lục.");
      }
      if (row.signedDate || row.basicSalary || row.insuranceSalary || (Array.isArray(row.allowances) && row.allowances.length)) {
        throw new ConflictException("Không thể xóa hợp đồng đã ký hoặc có dữ liệu lương.");
      }
      if (row.fileUrl || row._count.comments ||
          await tx.storedFile.count({ where: { ownerId: id, NOT: { purpose: "contract_scan", status: "deleted" }, purpose: { in: ["contract_scan", "contract_generated", "contract_generated_salary"] } } }) ||
          await tx.salaryProfile.count({ where: { sourceType: "contract", sourceId: id } })) {
        throw new ConflictException("Hợp đồng có dữ liệu liên quan (lương, tài liệu hoặc thảo luận). Không thể xóa.");
      }
      const approvals = await tx.auditLog.findMany({ where: { entityType: "Contract", entityId: id }, select: { afterValue: true } });
      if (approvals.some(event => (event.afterValue as Prisma.JsonObject | null)?.requestId)) {
        throw new ConflictException("Không thể xóa hợp đồng đã qua quy trình duyệt.");
      }
      await tx.employeeWorkHistory.deleteMany({ where: { employeeId: row.employeeId, kind: "contract", sourceType: "contract", sourceId: id } });
      await tx.contract.delete({ where: { id, updatedAt: row.updatedAt } });
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: user.account?.employeeId ?? null, action: "contract.delete", entityType: "Contract",
        entityId: id, beforeValue: { code: row.code, employeeId: row.employeeId, type: row.type, startDate: iso(row.startDate), endDate: iso(row.endDate) }
      } });
      return { id };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async addComment(user: AuthenticatedUser, id: string, body: string, html?: string,
    files: Express.Multer.File[] = [], parentId?: string) {
    return this.writeComment(user, id, false, body, html, files, parentId);
  }

  private async writeComment(user: AuthenticatedUser, id: string, appendix: boolean,
    body: string, html: string | undefined, files: Express.Multer.File[], parentId?: string) {
    const account = user.account;
    if (!account) throw new ForbiddenException();
    const record: RecordThread = { kind: appendix ? "appendix" : "contract", id };
    const parent = () => appendix ? this.appendixParent(user, id, "view") : this.load(user, id, "view");
    const contract = await parent();
    await replyRoot(this.prisma, record, parentId);
    const purpose = appendix ? "appendix_comment_attachment" : "contract_comment_attachment";
    const draft = await prepareComment(this.prisma, this.storage, purpose, body, html, files);
    return this.prisma.$transaction(async tx => {
      await lockContractEmployees(tx, [contract.employeeId]);
      if (draft.fileIds.length || parentId) await parent();
      const root = await replyRoot(tx, record, parentId);
      const data = { ...draft.data, authorName: account.displayName, authorId: account.id, ...(root ? { parentId: root } : {}) };
      const comment = appendix
        ? await tx.contractAppendixComment.create({ data: { ...data, appendixId: id }, select: { id: true } })
        : await tx.contractComment.create({ data: { ...data, contractId: id }, select: { id: true } });
      await draft.publish(tx, account.id);
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), entityType: appendix ? "ContractAppendix" : "Contract", entityId: id,
        action: (appendix ? "contract_appendix.comment" : "contract.comment") + (root ? ".reply" : ""), actorId: account.employeeId,
        afterValue: { commentId: comment.id, fileIds: draft.fileIds, ...(root ? { parentId: root, repliedToId: parentId } : {}) }
      } });
      return comment;
    });
  }

  async changeComment(user: AuthenticatedUser, id: string, appendix: boolean, commentId: string, version: string,
    edit?: EditRecordCommentDto, uploads: Express.Multer.File[] = []) {
    const account = user.account;
    if (!account) throw new ForbiddenException();
    const parent = () => appendix ? this.appendixParent(user, id, "view") : this.load(user, id, "view");
    const contract = await parent();
    return changeRecordComment(this.prisma, this.storage, { kind: appendix ? "appendix" : "contract", id },
      account.id, account.id, commentId, version, edit, uploads, async tx => {
        await lockContractEmployees(tx, [contract.employeeId]);
        await parent();
      }, (tx, details) => tx.auditLog.create({ data: {
        ...this.audit.contextFields(), entityType: appendix ? "ContractAppendix" : "Contract", entityId: id,
        action: (appendix ? "contract_appendix.comment" : "contract.comment") + (edit ? ".edit" : ".delete"),
        actorId: account.employeeId, afterValue: details
      } })
    );
  }

  // Existing staff can also be in salary scope by employee id (e.g. direct
  // reports). Keep the separate contract-management check in each caller.
  private async canSetEmployeeSalary(user: AuthenticatedUser, employee: { id: string; departmentId: string }) {
    if (!user.account || !employee.id || !employee.departmentId) return false;
    return (await this.salary.access(user, employee.id)).canManage;
  }

  async salaryGrades(user: AuthenticatedUser, employeeId: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId }, select: { id: true, departmentId: true, positionId: true, profileData: true }
    });
    if (!employee) throw new NotFoundException("Không tìm thấy nhân sự.");
    if (!user.account || !await this.canManage(user, employee) || !await this.canSetEmployeeSalary(user, employee)) {
      throw new ForbiddenException("Cần quyền quản lý hợp đồng và lương của nhân sự này.");
    }
    const { positionId } = employee;
    if (!byGrade(employee.profileData)) return { positionId, catalog: null };
    const catalog = positionId
      ? await readGradeChoices(this.prisma, this.pii, this.audit, user.account.employeeId, employeeId, positionId)
      : { items: [], componentId: null };
    return { positionId, catalog };
  }

  async create(user: AuthenticatedUser, dto: CreateContractDto) {
    const employee = await this.prisma.employee.findUnique({ where: { id: dto.employeeId }, select: { id: true, departmentId: true } });
    if (!employee) throw new NotFoundException("Không tìm thấy nhân sự.");
    if (!(await this.canManage(user, employee))) throw new ForbiddenException("Cần quyền quản lý hợp đồng trong phạm vi.");
    if (dto.salaryProfiles?.length && !await this.canSetEmployeeSalary(user, employee)) throw new ForbiddenException("Cần quyền quản lý lương trong phạm vi để nhập lương.");
    if ((await readContractSettings(this.prisma)).requireApproval) {
      return this.submitContract(user, { operation: "create", employeeId: employee.id, departmentId: employee.departmentId, dto });
    }
    const created = await this.uniqueCode(() => this.prisma.$transaction(async (tx) => {
      await lockContractEmployees(tx, [employee.id]);
      return this.insert(tx, user.account?.employeeId ?? null, employee.id, dto, null, employee.departmentId);
    }));
    await this.writeAudit(user, "contract.create", "Contract", created.id, null, created);
    return { id: created.id, code: created.code };
  }

  private async submitContract(user: AuthenticatedUser, change: ContractChange) {
    const actor = user.account;
    const engine = this.approvals;
    if (!engine || !actor?.employeeId) throw new ForbiddenException("Cần gắn tài khoản với hồ sơ nhân sự để trình duyệt hợp đồng.");
    const requesterId = actor.employeeId;
    const initiator = { employeeId: requesterId, accountId: actor.id };
    const { request, notices } = await this.prisma.$transaction(async tx => {
      await lockContractEmployees(tx, [change.employeeId]);
      const policy = await lockContractSettings(tx);
      if (!policy.requireApproval) throw new ConflictException("Cấu hình duyệt đã thay đổi. Vui lòng tải lại trang.");
      const employee = await tx.employee.findUniqueOrThrow({ where: { id: change.employeeId }, select: { code: true, fullName: true, departmentId: true } });
      if (employee.departmentId !== change.departmentId) throw new ConflictException("Phòng ban của nhân sự đã thay đổi.");
      const before = change.operation === "create" ? null :
        await tx.contract.findUniqueOrThrow({ where: { id: change.id }, include: { contractType: true } });
      if (before && (before.status !== "active" || before.employeeId !== change.employeeId)) {
        throw new ConflictException("Hợp đồng đã thay đổi hoặc không còn hiệu lực.");
      }
      const dto = change.dto;
      const type = dto.contractTypeId ? await this.activeType(dto.contractTypeId, tx) : before?.contractType;
      const start = dto.startDate ?? iso(before?.startDate)!;
      const end = change.operation === "update"
        ? dto.endDate !== undefined ? dto.endDate : iso(before?.endDate)
        : dto.endDate ?? suggestEndDate(start, type?.durationMonths ?? null);
      if (end && end < start) throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu.");
      if (change.operation === "renew" && start <= iso(before?.startDate)!) {
        throw new BadRequestException("Hợp đồng mới phải bắt đầu sau ngày bắt đầu của hợp đồng cũ.");
      }
      await this.assertNoOverlap(tx, change.employeeId, { start, end }, before?.id);
      if (dto.code && !policy.allowCodeEdit && dto.code.trim() !== before?.code) throw new BadRequestException("Không cho phép sửa mã hợp đồng.");
      const code = change.operation === "update" ? dto.code?.trim() || before?.code || "" :
        await contractNumber(tx, policy, { actorId: requesterId, employeeId: change.employeeId, startDate: start, type, custom: dto.code }, true);
      if (change.operation !== "update" && (!code || code.length > 60)) {
        throw new BadRequestException("Kiểm tra cấu trúc mã hợp đồng. Mã cần có từ 1 đến 60 ký tự.");
      }
      if (code && (change.operation !== "update" || code !== before?.code) &&
        await tx.contract.findUnique({ where: { code }, select: { id: true } })) {
        throw new ConflictException("Mã hợp đồng đã tồn tại.");
      }
      const [seq] = await tx.$queryRaw<{ value: bigint }[]>`SELECT nextval('request_code_seq') AS value`;
      const request = await tx.request.create({ data: {
        code: "HD-" + today().slice(0, 4) + "-" + String(seq.value).padStart(6, "0"), type: "labor_contract",
        title: "Hợp đồng lao động · " + employee.fullName, requesterId, fromDate: day(start), toDate: end ? day(end) : null,
        payload: { operation: change.operation, sourceId: before?.id ?? null, employeeName: employee.fullName, employeeCode: employee.code,
          contractType: type?.name ?? before?.type ?? "", code, startDate: start, endDate: end ?? null }
      } });
      const draft: ContractDraft = { change, actorId: actor.id, version: before?.updatedAt.toISOString() };
      await tx.contractApprovalDraft.create({ data: { id: request.id, dataCipher: this.pii.encrypt(JSON.stringify(draft), draftField) } });
      await tx.approvalAction.create({ data: { requestId: request.id, actorId: requesterId, action: "create" } });
      const notices = await engine.submit(tx, request, initiator);
      return { request, notices };
    });
    await engine.dispatch(notices, initiator);
    return { id: request.id, requestId: request.id, code: request.code };
  }

  // Request access is checked first by RequestsService. Decrypt only for the
  // requester and the current approval step. Never copy these fields into the
  // public request, notifications, workflow conditions or audit payload.
  async proposedContract(request: WorkflowRequest, user: AuthenticatedUser) {
    const reviewerId = user.account?.employeeId;
    if (request.status !== "pending" || !reviewerId) return {};
    if (reviewerId !== request.requesterId && !await this.prisma.approvalStep.findFirst({
      where: { requestId: request.id, status: "active", assignees: { some: { employeeId: reviewerId, status: "pending" } } },
      select: { id: true }
    })) return {};
    const stored = await this.prisma.contractApprovalDraft.findUnique({ where: { id: request.id } });
    if (!stored) return {};
    const { change } = JSON.parse(this.pii.decrypt(stored.dataCipher, draftField)) as ContractDraft;
    const dto = change.dto;
    const names = await this.names([{
      departmentId: dto.departmentId ?? null, positionId: dto.positionId ?? null,
      jobLevelId: dto.jobLevelId, jobTitleId: dto.jobTitleId ?? null, workplaceId: dto.workplaceId ?? null, signerId: dto.signerId ?? null
    }]);
    const proposedTerms: { label: string; value: string }[] = [];
    const term = (label: string, value?: string | null, values?: Map<string, string>) => {
      if (value !== undefined) proposedTerms.push({ label, value: value ? values?.get(value) || value : "—" });
    };
    term("Phòng ban", dto.departmentId, names.departments);
    term("Vị trí", dto.positionId, names.positions);
    term("Chức vụ", dto.jobTitleId, names.titles);
    term("Cấp bậc", dto.jobLevelId, names.levels);
    term("Giấy uỷ quyền số", dto.authorizationNumber);
    term("Mã tiền tệ", dto.currencyCode);
    term("Tỷ giá", dto.exchangeRate);
    term("Nơi làm việc", dto.workplaceId, names.workplaces);
    term("Hình thức làm việc", dto.workMode);
    term("Thời gian làm việc", dto.workingHours);
    term("Ngày ký", dto.signedDate);
    term("Người ký", dto.signerId, names.signers);
    term("Ghi chú", dto.note);
    const groups = change.dto.salaryProfiles;
    if (!groups?.length) return { proposedTerms };
    const access = await this.salary.access(user, change.employeeId);
    if (!access.canView && !access.canManage) return { proposedTerms, salaryHidden: true };
    const components = await this.prisma.salaryComponent.findMany({
      where: { id: { in: groups.flatMap(group => group.lines.map(line => line.componentId)) } },
      select: { id: true, name: true }
    });
    const byId = new Map(components.map(row => [row.id, row.name]));
    return { proposedTerms, proposedSalary: groups.map(group => ({
      effectiveFrom: group.effectiveFrom, insuranceSalary: group.insuranceSalary,
      lines: group.lines.map(line => ({ name: byId.get(line.componentId) ?? "Khoản đã xóa", amount: line.amount }))
    })) };
  }

  async approveDraft(tx: Prisma.TransactionClient, request: WorkflowRequest) {
    const stored = await tx.contractApprovalDraft.findUnique({ where: { id: request.id } });
    if (!stored || request.type !== "labor_contract") throw new ConflictException("Không tìm thấy bản chờ duyệt.");
    const draft = JSON.parse(this.pii.decrypt(stored.dataCipher, draftField)) as ContractDraft;
    const { change } = draft;
    const { employeeId } = change;
    await lockContractEmployees(tx, [employeeId]);
    const policy = await lockContractSettings(tx);
    const account = await tx.userAccount.findUnique({ where: { id: draft.actorId }, select: {
      id: true, adminRole: true, accountStatus: true, displayName: true, email: true, employee: { select: { id: true } }
    } });
    if (account?.accountStatus !== "active" || account.employee?.id !== request.requesterId) {
      throw new ForbiddenException("Tài khoản trình duyệt đã thay đổi.");
    }
    const employee = await tx.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { id: true, departmentId: true } });
    const actor: AuthenticatedUser = { sub: account.id, claims: {}, roles: [], account: {
      ...account, employeeId: request.requesterId, effectivePermissionKeys: []
    } };
    if (employee.departmentId !== change.departmentId || !(await this.canManage(actor, employee)) ||
      (change.dto.salaryProfiles?.length && !(await this.canSetEmployeeSalary(actor, employee)))) {
      throw new ForbiddenException("Người gửi không còn quyền áp dụng hợp đồng trong phạm vi này.");
    }
    if (change.operation !== "create") {
      const before = await tx.contract.findUniqueOrThrow({ where: { id: change.id } });
      if (before.employeeId !== employeeId || before.updatedAt.toISOString() !== draft.version) {
        throw new ConflictException("Hợp đồng gốc đã thay đổi sau khi trình duyệt.");
      }
    }
    if (change.operation !== "update" && !change.dto.endDate) {
      const type = await this.activeType(change.dto.contractTypeId, tx);
      if (suggestEndDate(change.dto.startDate, type.durationMonths) !== iso(request.toDate)) {
        throw new ConflictException("Thời hạn của loại hợp đồng đã đổi. Hãy trình lại với ngày kết thúc mới.");
      }
    }
    const result = await this.uniqueCode(async () => {
      if (change.operation === "update") return (await this.applyUpdate(tx, employeeId, change.id, change.dto, policy.allowCodeEdit, request.requesterId)).updated;
      if (change.operation === "renew") return (await this.applyRenewal(tx, actor, change.departmentId, change.id, change.dto, policy)).created;
      return this.insert(tx, request.requesterId, employeeId, change.dto, null, change.departmentId, policy);
    });
    await tx.request.update({ where: { id: request.id }, data: {
      payload: { ...(request.payload as Prisma.JsonObject), code: result.code, contractId: result.id }
    } });
    await tx.auditLog.create({ data: {
      actorId: request.requesterId, actorAccountId: account.id, action: "contract." + change.operation,
      entityType: "Contract", entityId: result.id, afterValue: { employeeId, code: result.code, requestId: request.id,
        ...(change.operation === "renew" ? { renewedFromId: change.id } : {}) }
    } });
    await tx.contractApprovalDraft.delete({ where: { id: request.id } });
  }


  // CT-15. Called after checking both scopes and locking the affected employees.
  async importSalaryPeriods(tx: Prisma.TransactionClient, id: string, employeeId: string,
    periods: NonNullable<CreateContractDto["salaryProfiles"]>, replace: boolean, actor: {accountId:string;employeeId:string|null}) {
    await directContractPolicy(tx);
    const contract = await tx.contract.findFirstOrThrow({where:{id,employeeId,status:"active"},
      select:{id:true,positionId:true,startDate:true,endDate:true,employee:{select:{positionId:true,profileData:true}}}});
    const history = await tx.salaryProfile.findMany({where:{employeeId},select:{
      id:true,effectiveFrom:true,effectiveTo:true,sourceId:true,sourceType:true,insuranceSalary:true,note:true,
      lines:{select:{componentId:true,amount:true}}
    }});
    const live = history.filter(row=>!row.effectiveTo || row.effectiveTo>=row.effectiveFrom);
    const own = live.filter(row=>row.sourceType==="contract" && row.sourceId===id);
    const groups = [...periods].sort((a,b)=>a.effectiveFrom.localeCompare(b.effectiveFrom));
    if(!groups.length || new Set(groups.map(g=>g.effectiveFrom)).size!==groups.length) throw new ConflictException("Thiếu kỳ lương hoặc trùng ngày áp dụng.");
    for(const group of groups) {
      const from = day(group.effectiveFrom);
      if(from<contract.startDate || (contract.endDate && from>contract.endDate)) throw new ConflictException("Ngày áp dụng nằm ngoài hợp đồng.");
      const previous = live.find(row=>iso(row.effectiveFrom)===group.effectiveFrom);
      if(previous && !own.includes(previous)) throw new ConflictException("Ngày áp dụng thuộc nguồn lương khác.");
      if(previous && !replace) {
        // A same-date merge updates the amounts, retaining the original period note.
        group.note = previous.note ?? undefined;
        if(previous.insuranceSalary) group.insuranceSalary=this.pii.decryptAmount(previous.insuranceSalary,SALARY_PII.insuranceSalary);
        for(const line of previous.lines) if(!group.lines.some(l=>l.componentId===line.componentId)) {
          group.lines.push({componentId:line.componentId,amount:this.pii.decryptAmount(line.amount,SALARY_PII.lineAmount)});
        }
      }
    }
    // Retire old versions, never delete payroll history or retire another source.
    if(replace) for(const row of own) await tx.salaryProfile.update({
      where:{id:row.id},data:{effectiveTo:day(addDays(iso(row.effectiveFrom)!,-1))}
    });
    await this.writePeriods(tx,employeeId,actor.employeeId,contract,contract.employee,groups);
    const start = iso(contract.startDate)!;
    const initial = groups.find(g=>g.effectiveFrom===start);
    if(initial || (replace && own.some(row=>iso(row.effectiveFrom)===start))) {
      const snapshot=initial ? await this.salary.contractSnapshot(tx,[initial],start) : null;
      await tx.contract.update({where:{id},data:{basicSalary:snapshot?.basicSalary??null,insuranceSalary:snapshot?.insuranceSalary??null,
        allowances:snapshot?.allowances??Prisma.DbNull}});
    }
    await tx.auditLog.create({data:{actorId:actor.employeeId,actorAccountId:actor.accountId,action:"contract.salary.import",
      entityType:"Contract",entityId:id,afterValue:{replace,dates:groups.map(group=>group.effectiveFrom)}}});
  }

  async insertImported(tx: Prisma.TransactionClient, dto: CreateContractDto, actor: { accountId: string; employeeId: string | null }) {
    const created = await this.uniqueCode(() => this.insert(tx, actor.employeeId, dto.employeeId, dto, null));
    await tx.auditLog.create({
      data: {
        actorId: actor.employeeId, actorAccountId: actor.accountId, action: "contract.create",
        entityType: "Contract", entityId: created.id,
        afterValue: {
          source: "import", code: created.code, employeeId: created.employeeId, contractTypeId: created.contractTypeId,
          startDate: iso(created.startDate), endDate: iso(created.endDate), signedDate: iso(created.signedDate)
        }
      }
    });
  }

  private async contractFields(tx: Prisma.TransactionClient, dto: UpdateContractDto, oldLevel?: string | null) {
    if (dto.jobLevelId && dto.jobLevelId !== oldLevel && !await tx.jobLevel.findFirst({
      where: { id: dto.jobLevelId, status: "active" }, select: { id: true }
    })) throw new BadRequestException("Cấp bậc không tồn tại hoặc đã ngừng sử dụng.");
    return {
      jobLevelId: dto.jobLevelId === undefined ? undefined : dto.jobLevelId || null,
      authorizationNumber: dto.authorizationNumber === undefined ? undefined : dto.authorizationNumber?.trim() || null,
      currencyCode: dto.currencyCode, exchangeRate: dto.exchangeRate
    };
  }

  private async applyUpdate(tx: Prisma.TransactionClient, employeeId: string, id: string, dto: UpdateContractDto, allowCodeEdit: boolean, actorEmployeeId: string | null) {
    const before = await tx.contract.findUniqueOrThrow({ where: { id }, include: { contractType: true } });
    if (before.status !== "active") throw new ConflictException("Chỉ sửa được hợp đồng chưa thanh lý, chưa được thay thế.");
    const type = dto.contractTypeId ? await this.activeType(dto.contractTypeId, tx) : before.contractType;
    const start = dto.startDate ?? iso(before.startDate)!;
    const end = dto.endDate !== undefined ? dto.endDate : iso(before.endDate);
    if (end && end < start) throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu.");
    await this.assertNoOverlap(tx, employeeId, { start, end }, id);
    if (!allowCodeEdit && dto.code !== undefined && dto.code?.trim() !== before.code) {
      throw new BadRequestException("Mã được quy định tự động, không cho phép sửa.");
    }
    const updated = await tx.contract.update({
      where: { id },
      data: {
        code: dto.code?.trim(),
        ...(type ? { contractTypeId: type.id, type: type.code } : {}),
        startDate: dto.startDate ? day(dto.startDate) : undefined,
        endDate: dto.endDate !== undefined ? (dto.endDate ? day(dto.endDate) : null) : undefined,
        signedDate: dto.signedDate !== undefined ? (dto.signedDate ? day(dto.signedDate) : null) : undefined,
        signerId: dto.signerId,
        note: dto.note,
        ...this.terms(dto),
        ...await this.contractFields(tx, dto, before.jobLevelId)
      }
    });
    if (dto.salaryProfiles?.length) {
      const profile = await tx.employee.findUniqueOrThrow({ where: { id: employeeId },
        select: { positionId: true, profileData: true } });
      for (const group of dto.salaryProfiles) {
        const current = await tx.salaryProfile.findFirst({ where: { employeeId, effectiveFrom: day(group.effectiveFrom),
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: day(group.effectiveFrom) } }] }, select: { id: true, sourceType: true, sourceId: true, lines: { select: { componentId: true } } } });
        if (current ? current.sourceType !== "contract" || current.sourceId !== id || current.id !== group.previousPeriodId : group.previousPeriodId) {
          throw new ConflictException("Kỳ lương đã thay đổi hoặc thuộc nguồn khác. Vui lòng tải lại hợp đồng.");
        }
        if (current?.lines.some(previous => !group.lines.some(line => line.componentId === previous.componentId))) {
          throw new BadRequestException("Cần giữ các khoản lương đã lưu. Nhập số tiền 0 để ngừng áp dụng.");
        }
      }
      await this.writePeriods(tx, employeeId, actorEmployeeId, updated, profile, dto.salaryProfiles);
      const active = await tx.salaryProfile.findFirst({ where: { employeeId, effectiveFrom: { lte: day(start) },
        OR: [{ effectiveTo: null }, { effectiveTo: { gte: day(start) } }] }, orderBy: { effectiveFrom: "desc" } });
      const first = dto.salaryProfiles.find(g => g.effectiveFrom === iso(active?.effectiveFrom));
      if (first) {
        const snapshot = await this.salary.contractSnapshot(tx, [first], start);
        await tx.contract.update({ where: { id }, data: { ...snapshot, allowances: snapshot.allowances ?? Prisma.DbNull } });
      }
    }
    return { before, updated };
  }

  async update(user: AuthenticatedUser, id: string, dto: UpdateContractDto) {
    const { employeeId, employee } = await this.load(user, id, "manage");
    if (dto.salaryProfiles?.length && !await this.canSetEmployeeSalary(user, employee)) {
      throw new ForbiddenException("Cần quyền quản lý lương trong phạm vi để sửa lương.");
    }
    if ((await readContractSettings(this.prisma)).requireApproval) {
      return this.submitContract(user, { operation: "update", employeeId, departmentId: employee.departmentId, id, dto });
    }
    const { before, updated } = await this.uniqueCode(() => this.prisma.$transaction(async (tx) => {
      await lockContractEmployees(tx, [employeeId]);
      return this.applyUpdate(tx, employeeId, id, dto, (await directContractPolicy(tx)).allowCodeEdit, user.account?.employeeId ?? null);
    }));
    await this.writeAudit(user, "contract.update", "Contract", id, before, updated);
    return { id: updated.id, code: updated.code };
  }

  private async applyRenewal(tx: Prisma.TransactionClient, user: AuthenticatedUser, departmentId: string, id: string, dto: RenewContractDto, policy: NumberPolicy) {
    const closeOn = addDays(dto.startDate, -1);
    const before = await tx.contract.findUniqueOrThrow({ where: { id } });
    if (before.status !== "active") throw new ConflictException("Chỉ gia hạn được hợp đồng đang có hiệu lực.");
    if (dto.startDate <= iso(before.startDate)!) throw new BadRequestException("Hợp đồng mới phải bắt đầu sau ngày bắt đầu của hợp đồng cũ.");
    const oldEnd = effectiveEnd(datesOf(before));
    await tx.contract.update({ where: { id }, data: { status: "superseded", endDate: oldEnd === null || oldEnd > closeOn ? day(closeOn) : undefined } });
    const created = await this.insert(tx, user.account?.employeeId ?? null, before.employeeId, { ...dto, employeeId: before.employeeId }, id, departmentId, policy);
    return { before, created };
  }

  // CT-05: the new contract starts on dto.startDate; this one ends the day before (superseded).
  async renew(user: AuthenticatedUser, id: string, dto: RenewContractDto) {
    const loaded = await this.load(user, id, "manage");
    if (dto.salaryProfiles?.length && !await this.canSetEmployeeSalary(user, loaded.employee)) throw new ForbiddenException("Cần quyền quản lý lương trong phạm vi để nhập lương.");
    if ((await readContractSettings(this.prisma)).requireApproval) {
      return this.submitContract(user, { operation: "renew", employeeId: loaded.employeeId, departmentId: loaded.employee.departmentId, id, dto });
    }
    const { before, created } = await this.uniqueCode(() =>
      this.prisma.$transaction(async (tx) => {
        await lockContractEmployees(tx, [loaded.employeeId]);
        return this.applyRenewal(tx, user, loaded.employee.departmentId, id, dto, await directContractPolicy(tx));
      })
    );
    await this.writeAudit(user, "contract.renew", "Contract", id, { status: before.status, endDate: iso(before.endDate) }, { status: "superseded", renewedBy: created.id });
    await this.writeAudit(user, "contract.create", "Contract", created.id, null, created);
    return { id: created.id, code: created.code };
  }

  // CT-06 (1Office "Thanh lý"): the contract applies until terminatedAt.
  async terminate(user: AuthenticatedUser, id: string, dto: TerminateContractDto) {
    const before = await this.load(user, id, "manage");
    if (before.status !== "active") throw new ConflictException("Hợp đồng đã được thanh lý hoặc đã được thay thế.");
    if (dto.terminatedAt < iso(before.startDate)!) throw new BadRequestException("Ngày thanh lý không được trước ngày bắt đầu hợp đồng.");
    const updated = await this.prisma.$transaction(async (tx) => {
      const row = await tx.contract.update({ where: { id }, data: { status: "terminated", terminatedAt: day(dto.terminatedAt), terminationReason: dto.reason, terminationNote: dto.note ?? null } });
      await writeWorkHistory(tx, {
        employeeId: before.employeeId,
        kind: "contract",
        effectiveDate: dto.terminatedAt,
        title: `Thanh lý hợp đồng ${before.code ?? ""}`.trim(),
        before: { contract: { id: before.id, code: before.code, type: before.contractType?.name ?? before.type } },
        sourceType: "contract",
        sourceId: before.id,
        note: dto.note ?? null,
        createdById: user.account?.employeeId ?? null
      });
      return row;
    });
    await this.writeAudit(user, "contract.terminate", "Contract", id, { status: before.status }, { status: updated.status, terminatedAt: dto.terminatedAt, reason: dto.reason });
    return { id, status: displayStatus(datesOf(updated), today()) };
  }

  // --- appendices (CT-07) ---------------------------------------------------------------------------

  async listAppendices(user: AuthenticatedUser, contractId: string) {
    const row = await this.load(user, contractId, "view");
    const names = await this.appendixNames(row);
    return row.appendices.map((appendix) => this.presentAppendix(appendix, names));
  }

  async appendixReasons(user: AuthenticatedUser, id: string) {
    const parent = await this.appendixParent(user, id, "manage");
    return this.prisma.employeeEmploymentReason.findMany({
      where: applicableReasons(parent.employee.departmentId, parent.positionId, user.account!.id),
      select: { id: true, name: true },
      orderBy: { name: "asc" }
    });
  }

  // The last working day is inclusive. Keep the signed end date separately for
  // display and use effectiveTo for all existing attendance and payroll readers.
  async terminateAppendix(user: AuthenticatedUser, id: string, dto: TerminateAppendixDto) {
    const parent = await this.appendixParent(user, id, "manage");
    if (dto.reason !== "resignation" && dto.resignationId)
      throw new BadRequestException("Chỉ chọn lý do thôi việc khi thôi việc.");
    return this.prisma.$transaction(async (tx) => {
      await lockContractEmployees(tx, [parent.employeeId]);
      const current = await activeParent(tx, parent.id, parent.employeeId);
      const row = await tx.contractAppendix.findFirst({ where: { id, contractId: parent.id } });
      if (!row) throw new NotFoundException("Không tìm thấy phụ lục.");
      const previous = appendixMeta(row.changes).termination;
      const originalEnd = previous ? previous.originalEnd : iso(row.effectiveTo);
      const date = dto.terminatedAt;
      if (
        date < iso(row.effectiveFrom)! ||
        (originalEnd && date > originalEnd) ||
        (current.endDate && date > iso(current.endDate)!)
      )
        throw new BadRequestException("Ngày thanh lý phải nằm trong thời hạn phụ lục.");
      const reason = dto.resignationId
        ? await tx.employeeEmploymentReason.findFirst({
            where: {
              id: dto.resignationId,
              ...applicableReasons(parent.employee.departmentId, parent.positionId, user.account!.id)
            },
            select: { id: true, name: true }
          })
        : null;
      if (dto.resignationId && !reason) throw new BadRequestException("Lý do thôi việc không còn áp dụng.");
      const termination: AppendixTermination = {
        date,
        originalEnd,
        reason: dto.reason,
        resignationId: reason?.id ?? null,
        resignationName: reason?.name ?? null
      };
      await tx.contractAppendix.update({
        where: { id, updatedAt: row.updatedAt },
        data: {
          effectiveTo: day(date),
          changes: { ...(row.changes as Prisma.JsonObject), termination }
        }
      });
      await tx.auditLog.create({
        data: {
          ...this.audit.contextFields(),
          actorId: user.account?.employeeId,
          actorAccountId: user.account?.id,
          entityId: id,
          entityType: "ContractAppendix",
          action: "contract_appendix.terminate",
          beforeValue: previous ?? undefined,
          afterValue: termination
        }
      });
      return { id, termination };
    });
  }

  async createAppendix(user: AuthenticatedUser, contractId: string, dto: CreateContractAppendixDto) {
    const contract = await this.load(user, contractId, "manage");
    if (dto.salary && dto.salaryProfiles?.length) throw new BadRequestException("Chỉ nhập một danh sách kỳ lương.");
    const groups = dto.salary ? [{ ...dto.salary, effectiveFrom: dto.effectiveFrom }] : (dto.salaryProfiles ?? []);
    if (groups.length && !(await this.canSetEmployeeSalary(user, contract.employee)))
      throw new ForbiddenException("Cần quyền quản lý lương trong phạm vi để đổi lương.");
    const created = await this.uniqueCode(() =>
      this.prisma.$transaction(async (tx) => {
        await lockContractEmployees(tx, [contract.employeeId]);
        const parent = await activeParent(tx, contractId, contract.employeeId);
        checkAppendixDates(
          iso(parent.startDate)!,
          iso(parent.endDate),
          dto.effectiveFrom,
          dto.effectiveTo ?? null,
          groups.map((g) => g.effectiveFrom)
        );
        const siblings = await tx.contractAppendix.findMany({ where: { contractId }, select: { code: true } });
        const code =
          dto.code?.trim() ||
          availableAppendixCode(
            parent.code ?? contractId.slice(0, 8),
            siblings.map((a) => a.code)
          );
        const description = dto.noteHtml != null ? appendixDescription(dto.noteHtml) : null;
        const note = description?.text ?? dto.note ?? null;
        const changes = {
          ...(await this.appendixTerms(tx, dto.changes)),
          ...(description ? { noteHtml: description.html } : {})
        };
        const appendix = await tx.contractAppendix.create({
          data: {
            contractId,
            code,
            effectiveFrom: day(dto.effectiveFrom),
            effectiveTo: dto.effectiveTo ? day(dto.effectiveTo) : null,
            signedDate: dto.signedDate ? day(dto.signedDate) : null,
            changes,
            note,
            createdById: user.account?.employeeId ?? null
          }
        });
        await writeWorkHistory(tx, {
          employeeId: contract.employeeId,
          kind: "contract",
          effectiveDate: dto.effectiveFrom,
          title: `Phụ lục hợp đồng ${appendix.code}`,
          after: {
            contract: { id: contract.id, code: contract.code },
            ...(dto.changes ? await termsOf(tx, dto.changes) : {})
          },
          sourceType: "appendix",
          sourceId: appendix.id,
          note,
          createdById: user.account?.employeeId ?? null
        });
        if (!groups.length) return appendix;
        const employee = await tx.employee.findUniqueOrThrow({
          where: { id: contract.employeeId },
          select: { positionId: true, profileData: true }
        });
        const [salaryProfileId, ...additionalPeriods] = await this.writePeriods(
          tx,
          contract.employeeId,
          user.account?.employeeId ?? null,
          { id: appendix.id, positionId: dto.changes?.positionId || contract.positionId },
          employee,
          groups,
          "appendix"
        );
        return tx.contractAppendix.update({
          where: { id: appendix.id },
          data: { salaryProfileId, changes: { ...changes, additionalPeriods } }
        });
      })
    );
    await this.writeAudit(user, "contract_appendix.create", "ContractAppendix", created.id, null, created);
    return { id: created.id, code: created.code };
  }

  async updateAppendix(user: AuthenticatedUser, id: string, dto: UpdateContractAppendixDto) {
    const before = await this.prisma.contractAppendix.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("Không tìm thấy phụ lục.");
    const parent = await this.load(user, before.contractId, "manage");
    const updated = await this.uniqueCode(() =>
      this.prisma.$transaction(async (tx) => {
        await lockContractEmployees(tx, [parent.employeeId]);
        const current = await activeParent(tx, parent.id, parent.employeeId);
        const from = dto.effectiveFrom ?? iso(before.effectiveFrom)!;
        const meta = appendixMeta(before.changes);
        const scheduledEnd = meta.termination ? meta.termination.originalEnd : iso(before.effectiveTo);
        const to = dto.effectiveTo === undefined ? scheduledEnd : dto.effectiveTo;
        if (meta.termination && (from !== iso(before.effectiveFrom) || to !== scheduledEnd))
          throw new ConflictException("Không đổi thời hạn của phụ lục đã có ngày thanh lý.");
        const description = dto.noteHtml != null ? appendixDescription(dto.noteHtml) : null;
        const noteHtml = description?.html ?? (dto.note === undefined ? meta.noteHtml : null);
        if (before.salaryProfileId && (from !== iso(before.effectiveFrom) || to !== scheduledEnd))
          throw new ConflictException("Phụ lục đã đổi lương. Hãy lập phụ lục mới để thay đổi thời hạn.");
        checkAppendixDates(iso(current.startDate)!, iso(current.endDate), from, to, []);
        const terms = dto.changes === undefined ? undefined : await this.appendixTerms(tx, dto.changes);
        const result = await tx.contractAppendix.update({
          where: { id, updatedAt: before.updatedAt },
          data: {
            code: dto.code?.trim() || before.code,
            effectiveFrom: day(from),
            effectiveTo: meta.termination ? before.effectiveTo : to ? day(to) : null,
            signedDate: dto.signedDate === undefined ? undefined : dto.signedDate ? day(dto.signedDate) : null,
            changes: {
              ...(terms ?? (before.changes as Prisma.JsonObject)),
              additionalPeriods: appendixPeriodIds(before).slice(1),
              noteHtml,
              ...(meta.termination ? { termination: meta.termination } : {})
            },
            note: description?.text ?? dto.note
          }
        });
        await tx.employeeWorkHistory.updateMany({
          where: { employeeId: parent.employeeId, kind: "contract", sourceType: "appendix", sourceId: id },
          data: {
            title: `Phụ lục hợp đồng ${result.code}`,
            effectiveDate: result.effectiveFrom,
            note: result.note,
            after: terms
              ? { contract: { id: parent.id, code: parent.code }, ...(await termsOf(tx, dto.changes!)) }
              : undefined
          }
        });
        return result;
      })
    );
    await this.writeAudit(user, "contract_appendix.update", "ContractAppendix", id, before, updated);
    return { id };
  }

  async deleteAppendix(user: AuthenticatedUser, id: string) {
    const before = await this.prisma.contractAppendix.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("Không tìm thấy phụ lục.");
    const parent = await this.load(user, before.contractId, "manage");
    if (before.salaryProfileId) throw new ConflictException("Phụ lục đã đổi lương nên được giữ lại trong lịch sử; hãy lập phụ lục mới để điều chỉnh.");
    await this.prisma.$transaction(async tx => {
      await lockContractEmployees(tx, [parent.employeeId]);
      await activeParent(tx, parent.id, parent.employeeId);
      if (await tx.contractAppendixComment.count({ where: { appendixId: id } }) ||
          await tx.storedFile.count({ where: { purpose: "contract_scan", ownerId: "appendix:" + id, status: { not: "deleted" } } })) {
        throw new ConflictException("Không thể xóa phụ lục có thảo luận hoặc tài liệu đính kèm.");
      }
      await tx.contractAppendix.delete({ where: { id, updatedAt: before.updatedAt, salaryProfileId: null } });
      await tx.employeeWorkHistory.deleteMany({where:{employeeId:parent.employeeId,kind:"contract",sourceType:"appendix",sourceId:id}});
    });
    await this.writeAudit(user, "contract_appendix.delete", "ContractAppendix", id, before, null);
    return { id };
  }

  private async appendixParent(user: AuthenticatedUser, id: string, need: "view" | "manage") {
    const child = await this.prisma.contractAppendix.findUnique({ where: { id }, select: { contractId: true } });
    if (!child) throw new NotFoundException("Không tìm thấy phụ lục.");
    return this.load(user, child.contractId, need);
  }

  async appendixActivity(user: AuthenticatedUser, id: string) {
    await this.appendixParent(user, id, "view");
    const [comments, files, events] = await Promise.all([
      this.prisma.contractAppendixComment.findMany({
        where: { appendixId: id, ...visibleComment }, orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: discussionFields
      }),
      this.prisma.storedFile.findMany({
        where: { ownerId: "appendix:" + id, purpose: "contract_scan", status: "ready" },
        select: { id: true, fileName: true, mimeType: true, size: true, createdAt: true }, orderBy: { createdAt: "asc" }
      }),
      this.prisma.auditLog.findMany({
        where: { entityType: "ContractAppendix", entityId: id, source: "domain" },
        orderBy: { createdAt: "desc" },
        select: { id: true, action: true, createdAt: true, actorAccount: { select: { displayName: true } }, employee: { select: { fullName: true } } }
      })
    ]);
    return { comments: await contractMessages(this.prisma, user, comments, "appendix_comment_attachment"), files, history: events.map(event => ({
      id: event.id, action: event.action, createdAt: event.createdAt,
      authorName: event.employee?.fullName || event.actorAccount?.displayName || "Hệ thống"
    })) };
  }

  async addAppendixComment(user: AuthenticatedUser, id: string, body: string, html?: string,
    files: Express.Multer.File[] = [], parentId?: string) {
    return this.writeComment(user, id, true, body, html, files, parentId);
  }

  // --- for the scan file policy (CT-12) -------------------------------------------------------------

  async fileAccess(user: AuthenticatedUser, contractId: string) {
    if (contractId.startsWith("appendix:")) {
      const child = await this.prisma.contractAppendix.findUnique({
        where: { id: contractId.slice("appendix:".length) }, select: { contractId: true }
      });
      if (!child) return { read: false, manage: false };
      contractId = child.contractId;
    }
    const row = await this.prisma.contract.findUnique({ where: { id: contractId }, select: { employeeId: true, employee: { select: { id: true, departmentId: true } } } });
    if (!row) return { read: false, manage: false };
    const isSelf = user.account?.employeeId === row.employeeId;
    const [view, manage] = await Promise.all([this.inScope(user, CONTRACT_VIEW_KEYS, row.employee), this.canManage(user, row.employee)]);
    return { read: isSelf || view, manage };
  }

  async requireManage(user: AuthenticatedUser, contractId: string) {
    await this.load(user, contractId, "manage");
  }

  // --- internals ------------------------------------------------------------------------------------

  private async insert(tx: Prisma.TransactionClient, actorEmployeeId: string | null, employeeId: string, dto: CreateContractDto, renewedFromId: string | null, authorizedDepartmentId?: string, approvedPolicy?: NumberPolicy) {
    const type = await this.activeType(dto.contractTypeId, tx);
    const end = dto.endDate ?? suggestEndDate(dto.startDate, type.durationMonths);
    if (end && end < dto.startDate) throw new BadRequestException("Ngày kết thúc phải sau ngày bắt đầu.");
    await this.assertNoOverlap(tx, employeeId, { start: dto.startDate, end }, renewedFromId ?? undefined);
    const code = await contractNumber(tx, approvedPolicy ?? await directContractPolicy(tx), {
      actorId: actorEmployeeId, employeeId, startDate: dto.startDate, type, custom: dto.code
    });
    const snapshot = dto.salaryProfiles?.length
      ? await this.salary.contractSnapshot(tx, dto.salaryProfiles, dto.startDate)
      : await this.snapshotFromProfile(employeeId, dto.startDate);
    // Like 1Office: work terms left empty are taken from the profile as it is now.
    const profile = await tx.employee.findUniqueOrThrow({
      where: { id: employeeId },
      select: { departmentId: true, positionId: true, jobTitleId: true, profileData: !!dto.salaryProfiles?.length }
    });
    if (authorizedDepartmentId && authorizedDepartmentId !== profile.departmentId) {
      throw new ConflictException("Phòng ban của nhân sự đã thay đổi. Vui lòng tải lại hợp đồng.");
    }
    const terms = this.terms(dto);
    const created = await tx.contract.create({
      data: {
        code,
        employeeId,
        type: type.code,
        contractTypeId: type.id,
        startDate: day(dto.startDate),
        endDate: end ? day(end) : null,
        status: "active",
        signedDate: dto.signedDate ? day(dto.signedDate) : null,
        signerId: dto.signerId ?? null,
        note: dto.note ?? null,
        renewedFromId,
        createdById: actorEmployeeId,
        ...terms,
        ...await this.contractFields(tx, dto),
        departmentId: terms.departmentId ?? profile.departmentId,
        positionId: terms.positionId ?? profile.positionId,
        jobTitleId: terms.jobTitleId ?? profile.jobTitleId,
        ...snapshot
      }
    });
    await this.writePeriods(tx, employeeId, actorEmployeeId, created, profile, dto.salaryProfiles);
    // HR-18: the contract appears in the work history.
    await writeWorkHistory(tx, {
      employeeId,
      kind: "contract",
      effectiveDate: dto.startDate,
      title: renewedFromId ? `Gia hạn: ${type.name}` : type.name,
      after: { contract: { id: created.id, code: created.code, type: type.name }, ...(await termsOf(tx, { departmentId: created.departmentId, positionId: created.positionId, jobTitleId: created.jobTitleId })) },
      sourceType: "contract",
      sourceId: created.id,
      createdById: actorEmployeeId
    });
    return created;
  }

  // CT-09: without salary on the form, the contract records the salary in force on its first day.
  private async writePeriods(tx: Prisma.TransactionClient, employeeId: string, actorEmployeeId: string | null,
    created: { id: string; positionId: string | null }, profile: { positionId: string | null; profileData?: Prisma.JsonValue },
    groups: CreateContractDto["salaryProfiles"], sourceType: "contract" | "appendix" = "contract") {
    const ids: string[] = [];
    for (const group of groups ?? []) {
      const binding = await resolveSalaryGrade(tx, this.pii, {
        positionId: profile.positionId, salaryForm: byGrade(profile.profileData ?? null) ? "grade" : null
      }, group);
      if (binding && created.positionId !== profile.positionId) {
        throw new ConflictException("Vị trí trên hợp đồng không khớp với vị trí áp dụng ngạch bậc của nhân sự.");
      }
      const period = await this.salary.insert(tx, employeeId, { ...group, sourceType, sourceId: created.id, createdById: actorEmployeeId });
      ids.push(period.id);
      if (binding) {
        const saved = await tx.salaryProfileLine.updateMany({
          where: { salaryProfileId: period.id, componentId: binding.componentId }, data: binding.snapshot
        });
        if (saved.count !== 1) throw new ConflictException("Không xác định được dòng lương ngạch trong hợp đồng.");
      }
    }
    return ids;
  }

  private async snapshotFromProfile(employeeId: string, startDay: string) {
    const current = await this.salary.salaryAt(employeeId, startDay);
    if (!current) return {};
    const allowances = current.allowances.map((line) => ({ componentId: line.componentId, name: line.name, amount: this.pii.encryptAmount(line.amount, SALARY_PII.contractAllowance) }));
    return {
      basicSalary: this.pii.encryptAmount(current.basicSalary, SALARY_PII.contractBasic),
      insuranceSalary: current.insuranceSalary === null ? null : this.pii.encryptAmount(current.insuranceSalary, SALARY_PII.contractInsurance),
      allowances: allowances.length ? allowances : undefined
    };
  }

  private contractSalary(row: ContractRow) {
    const allowances = Array.isArray(row.allowances) ? (row.allowances as { componentId: string; name: string; amount: string }[]) : [];
    return {
      basicSalary: row.basicSalary ? this.pii.decryptAmount(row.basicSalary, SALARY_PII.contractBasic) : null,
      insuranceSalary: row.insuranceSalary ? this.pii.decryptAmount(row.insuranceSalary, SALARY_PII.contractInsurance) : null,
      allowances: allowances.map((item) => ({ componentId: item.componentId, name: item.name, amount: this.pii.decryptAmount(item.amount, SALARY_PII.contractAllowance) }))
    };
  }

  private async assertNoOverlap(tx: Prisma.TransactionClient, employeeId: string, range: { start: string; end: string | null }, ignoreId?: string) {
    const contracts = await tx.contract.findMany({ where: { employeeId, status: "active" }, select: { id: true, code: true, status: true, startDate: true, endDate: true, terminatedAt: true } });
    const clash = overlapping(contracts.map((row) => ({ ...datesOf(row), id: row.id, code: row.code })), range, ignoreId);
    if (clash.length) throw new ConflictException(`Nhân sự đã có hợp đồng ${clash[0].code ?? ""} còn hiệu lực trong khoảng này; hãy gia hạn hoặc thanh lý hợp đồng đó trước.`.replace("  ", " "));
  }

  private async activeType(id: string, tx: Prisma.TransactionClient = this.prisma) {
    const type = await tx.contractType.findFirst({ where: { OR: [{ id }, { code: id }] } });
    if (!type) throw new BadRequestException("Loại hợp đồng không tồn tại.");
    if (type.status !== JobCatalogStatus.active) throw new BadRequestException(`Loại "${type.name}" đã ngừng dùng.`);
    return type;
  }

  private terms(dto: ContractTermsDto) {
    const clean = (value: string | undefined) => (value === undefined ? undefined : value || null);
    return {
      departmentId: clean(dto.departmentId),
      positionId: clean(dto.positionId),
      jobTitleId: clean(dto.jobTitleId),
      workplaceId: clean(dto.workplaceId),
      workMode: clean(dto.workMode),
      workingHours: clean(dto.workingHours)
    };
  }

  private cleanTerms(dto: ContractTermsDto) {
    return Object.fromEntries(Object.entries(this.terms(dto)).filter(([, value]) => value));
  }

  private async load(user: AuthenticatedUser, id: string, need: "view" | "manage") {
    const row = await this.prisma.contract.findUnique({ where: { id }, include: contractInclude });
    if (!row) throw new NotFoundException("Không tìm thấy hợp đồng.");
    const isSelf = need === "view" && user.account?.employeeId === row.employeeId;
    if (!isSelf && !(await this.inScope(user, CONTRACT_VIEW_KEYS, row.employee))) throw new NotFoundException("Không tìm thấy hợp đồng.");
    if (need === "manage" && !(await this.canManage(user, row.employee))) throw new ForbiddenException("Cần quyền quản lý hợp đồng trong phạm vi.");
    return row;
  }

  private canManage(user: AuthenticatedUser, employee: { id: string; departmentId: string }) {
    return this.inScope(user, CONTRACT_MANAGE_KEYS, employee);
  }

  private async inScope(user: AuthenticatedUser, keys: readonly string[], employee: { id: string; departmentId: string }) {
    const account = user.account;
    if (!account) return false;
    if (account.adminRole !== "system_admin" && (await this.dataScope.grantsFor(account.id, keys)).length === 0) return false;
    const scope: ResolvedScope = await this.dataScope.resolve(user, keys);
    if (scope.level === "company") return true;
    return scope.employeeIds.includes(employee.id) || scope.departmentIds.includes(employee.departmentId);
  }

  // Names of the departments, positions, titles, workplaces and signers the rows point to.
  private async names(rows: (ContractTypeReference & { departmentId: string | null; positionId: string | null; jobTitleId: string | null; workplaceId: string | null; signerId: string | null; jobLevelId?: string | null; createdById?: string | null; appendices?: { changes: Prisma.JsonValue }[] })[]) {
    const collect = (key: "departmentId" | "positionId" | "jobTitleId" | "workplaceId") => {
      const ids = new Set<string>();
      for (const row of rows) {
        if (row[key]) ids.add(row[key]!);
        for (const appendix of row.appendices ?? []) {
          const value = (appendix.changes as Record<string, string> | null)?.[key];
          if (value) ids.add(value);
        }
      }
      return [...ids];
    };
    const levelIds = [...new Set(rows.flatMap(item => item.jobLevelId ? [item.jobLevelId] : []))];
    const [departments, positions, titles, workplaces, signers, levels, typeNames] = await Promise.all([
      this.prisma.department.findMany({ where: { id: { in: collect("departmentId") } }, select: { id: true, name: true } }),
      this.prisma.jobPosition.findMany({ where: { id: { in: collect("positionId") } }, select: { id: true, name: true } }),
      this.prisma.jobTitle.findMany({ where: { id: { in: collect("jobTitleId") } }, select: { id: true, name: true } }),
      this.prisma.workplace.findMany({ where: { id: { in: collect("workplaceId") } }, select: { id: true, name: true } }),
      this.prisma.employee.findMany({ where: { id: { in: rows.flatMap(row => [row.signerId, row.createdById]).filter((id): id is string => Boolean(id)) } }, select: { id: true, fullName: true } }),
      levelIds.length ? this.prisma.jobLevel.findMany({ where: { id: { in: levelIds } }, select: { id: true, name: true } }) : [],
      legacyContractTypeNames(this.prisma, rows)
    ]);
    const map = (items: { id: string; name?: string; fullName?: string }[]) => new Map(items.map((item) => [item.id, item.name ?? item.fullName ?? ""]));
    return { departments: map(departments), positions: map(positions), titles: map(titles), workplaces: map(workplaces), signers: map(signers), levels: map(levels), typeNames };
  }

  private summary(row: ContractRow, names: Awaited<ReturnType<ContractsService["names"]>>, now: string) {
    const dates = datesOf(row);
    return {
      id: row.id,
      code: row.code,
      employee: { id: row.employee.id, code: row.employee.code, fullName: row.employee.fullName, departmentName: row.employee.department?.name ?? null },
      contractType: row.contractType ? { id: row.contractType.id, code: row.contractType.code, name: row.contractType.name, isProbation: row.contractType.isProbation } : { id: null, code: row.type, name: names.typeNames.get(row.type) ?? row.type, isProbation: false },
      jobLevel: row.jobLevelId ? { id: row.jobLevelId, name: names.levels.get(row.jobLevelId) ?? null } : null,
      storedStatus: row.status,
      status: displayStatus(dates, now),
      startDate: dates.startDate,
      endDate: dates.endDate,
      effectiveEnd: effectiveEnd(dates),
      signedDate: iso(row.signedDate),
      signer: row.signerId ? { id: row.signerId, fullName: names.signers.get(row.signerId) ?? null } : null,
      department: row.departmentId ? { id: row.departmentId, name: names.departments.get(row.departmentId) ?? null } : null,
      position: row.positionId ? { id: row.positionId, name: names.positions.get(row.positionId) ?? null } : null,
      jobTitle: row.jobTitleId ? { id: row.jobTitleId, name: names.titles.get(row.jobTitleId) ?? null } : null,
      workplace: row.workplaceId ? { id: row.workplaceId, name: names.workplaces.get(row.workplaceId) ?? null } : null,
      workMode: row.workMode,
      workingHours: row.workingHours,
      terminatedAt: dates.terminatedAt,
      terminationReason: row.terminationReason,
      terminationNote: row.terminationNote,
      renewedFromId: row.renewedFromId,
      note: row.note,
      appendixCount: row.appendices.length,
      createdAt: row.createdAt
    };
  }

  private async appendixTerms(tx: Prisma.TransactionClient, input: CreateContractAppendixDto["changes"]) {
    if (!input) return {};
    const {jobLevelId, signerId} = input;
    if (jobLevelId && !await tx.jobLevel.findUnique({where:{id:jobLevelId},select:{id:true}})) throw new BadRequestException("Cấp bậc không tồn tại.");
    if (signerId && !await tx.employee.findUnique({where:{id:signerId},select:{id:true}})) throw new BadRequestException("Người ký không tồn tại.");
    return {...this.cleanTerms(input), ...(jobLevelId ? {jobLevelId} : {}), ...(signerId ? {signerId} : {})};
  }

  private async appendixNames(row: ContractRow) {
    const names = await this.names([row]);
    if (!row.appendices.length) return names;
    const changes = row.appendices.map(a => (a.changes ?? {}) as Record<string,string>);
    const people = row.appendices.flatMap(a=>a.createdById ? [a.createdById] : []).concat(changes.map(c=>c.signerId).filter(Boolean));
    const levels = changes.map(c=>c.jobLevelId).filter(Boolean);
    if(people.length) for (const p of await this.prisma.employee.findMany({where:{id:{in:people}}, select:{id:true,fullName:true}})) names.signers.set(p.id,p.fullName);
    if(levels.length) for (const p of await this.prisma.jobLevel.findMany({where:{id:{in:levels}},select:{id:true,name:true}})) names.levels.set(p.id,p.name);
    return names;
  }

  private presentAppendix(
    appendix: ContractRow["appendices"][number],
    names: Awaited<ReturnType<ContractsService["names"]>>
  ) {
    const changes = (appendix.changes as Record<string, string> | null) ?? {};
    const meta = appendixMeta(appendix.changes);
    return {
      id: appendix.id,
      ...meta,
      code: appendix.code,
      effectiveFrom: iso(appendix.effectiveFrom),
      effectiveTo: meta.termination ? meta.termination.originalEnd : iso(appendix.effectiveTo),
      signedDate: iso(appendix.signedDate),
      note: appendix.note,
      hasSalary: Boolean(appendix.salaryProfileId),
      creatorName: appendix.createdById ? (names.signers.get(appendix.createdById) ?? null) : null,
      jobLevel: changes.jobLevelId
        ? { id: changes.jobLevelId, name: names.levels.get(changes.jobLevelId) ?? null }
        : null,
      signer: changes.signerId ? { id: changes.signerId, fullName: names.signers.get(changes.signerId) ?? null } : null,
      changes: {
        department: changes.departmentId
          ? { id: changes.departmentId, name: names.departments.get(changes.departmentId) ?? null }
          : null,
        position: changes.positionId
          ? { id: changes.positionId, name: names.positions.get(changes.positionId) ?? null }
          : null,
        jobTitle: changes.jobTitleId
          ? { id: changes.jobTitleId, name: names.titles.get(changes.jobTitleId) ?? null }
          : null,
        workplace: changes.workplaceId
          ? { id: changes.workplaceId, name: names.workplaces.get(changes.workplaceId) ?? null }
          : null,
        workMode: changes.workMode ?? null,
        workingHours: changes.workingHours ?? null
      },
      createdAt: appendix.createdAt
    };
  }

  private async uniqueCode<T>(run: () => Promise<T>) {
    try {
      return await run();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ConflictException("Mã đã được dùng, hãy chọn mã khác.");
      throw error;
    }
  }

  // Salary columns never reach the audit log.
  private async writeAudit(user: AuthenticatedUser, action: string, entityType: string, entityId: string, before: unknown, after: unknown) {
    const strip = (value: unknown) => {
      if (!value || typeof value !== "object") return undefined;
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { basicSalary, insuranceSalary, allowances, employee, appendices, ...rest } = value as Record<string, unknown>;
      return JSON.parse(JSON.stringify(rest)) as Prisma.InputJsonValue;
    };
    await this.prisma.auditLog.create({
      data: { ...this.audit.contextFields(), actorId: user.account?.employeeId ?? null, action, entityType, entityId, beforeValue: strip(before), afterValue: strip(after) }
    });
  }
}
