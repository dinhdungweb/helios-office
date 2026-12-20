import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { JobCatalogStatus, Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService, type PiiField } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { companyDay } from "../approvals/engine/company-day";
import { readContractSettings } from "../contracts/contract-settings";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { CreateSalaryComponentDto, CreateSalaryProfileDto, UpdateSalaryComponentDto } from "./salary-profiles.dto";
import { gradeSnapshot } from "./salary-grade-rules";
import { planInsert, rowAt } from "./salary-timeline";
import type { SalaryLineDto } from "./salary-profiles.dto";
import { writeWorkHistory } from "../work-history/work-history";

// PY-07 / CT-09 (Phase 4 task 4, docs/design/employee-profile-contract.md §4.6, §6.4): salary profiles
// by effective date, amounts encrypted. Who sees them: the employee, and HR holding
// permission.salary.view / .manage over the employee's department. A direct manager does not.

export const SALARY_VIEW_PERMISSIONS = ["permission.salary.view", "permission.salary.manage"] as const;
export const SALARY_MANAGE_PERMISSIONS = ["permission.salary.manage"] as const;

export const SALARY_PII = {
  lineAmount: { table: "SalaryProfileLine", column: "amount" },
  insuranceSalary: { table: "SalaryProfile", column: "insuranceSalary" },
  contractBasic: { table: "Contract", column: "basicSalary" },
  contractInsurance: { table: "Contract", column: "insuranceSalary" },
  contractAllowance: { table: "Contract", column: "allowances" }
} satisfies Record<string, PiiField>;

export type SalaryAccess = { isSelf: boolean; canView: boolean; canManage: boolean };

export type SalaryProfileInput = {
  effectiveFrom: string;
  note?: string | null;
  insuranceSalary?: number | null;
  lines: { componentId: string; amount: number }[];
  sourceType: "manual" | "contract" | "appendix" | "decision" | "migration";
  sourceId?: string | null;
  createdById?: string | null;
};

const day = (value: string) => new Date(`${value}T00:00:00.000Z`);
const iso = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);

// "Phụ cấp ăn trưa" → "phu_cap_an_trua".
export function componentCode(name: string) {
  const code = name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
  return /^[a-z]/.test(code) ? code : `item_${code || "x"}`;
}

// Salary lines first, then allowances, by name.
const profileInclude = { lines: { include: { component: true }, orderBy: [{ component: { kind: "desc" } }, { component: { name: "asc" } }] } } satisfies Prisma.SalaryProfileInclude;
type ProfileRow = Prisma.SalaryProfileGetPayload<{ include: typeof profileInclude }>;

@Injectable()
export class SalaryProfilesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pii: PiiCipherService,
    private readonly dataScope: DataScopeService,
    private readonly audit: AuditService
  ) {}

  // --- catalog (PY-05 minimal) ----------------------------------------------------------------------

  listComponents(includeArchived = false) {
    return this.prisma.salaryComponent.findMany({
      where: includeArchived ? undefined : { status: JobCatalogStatus.active },
      orderBy: [{ kind: "desc" }, { name: "asc" }]
    });
  }

  async createComponent(dto: CreateSalaryComponentDto, user: AuthenticatedUser) {
    const base = dto.code ?? componentCode(dto.name);
    let code = base;
    for (let index = 2; await this.prisma.salaryComponent.findUnique({ where: { code } }); index += 1) {
      if (dto.code) throw new ConflictException(`Mã ${dto.code} đã có.`);
      code = `${base}_${index}`;
    }
    const created = await this.prisma.salaryComponent.create({
      data: { code, name: dto.name.trim(), kind: dto.kind, taxable: dto.taxable ?? true, insurable: dto.insurable ?? false, description: dto.description, createdById: user.account?.employeeId ?? null }
    });
    await this.writeAudit(user, "salary_component.create", "SalaryComponent", created.id, null, created);
    return created;
  }

  async updateComponent(id: string, dto: UpdateSalaryComponentDto, user: AuthenticatedUser) {
    const before = await this.prisma.salaryComponent.findUnique({ where: { id } });
    if (!before) throw new NotFoundException("Không tìm thấy khoản lương.");
    if (dto.code && dto.code !== before.code && (await this.prisma.salaryComponent.findUnique({ where: { code: dto.code } }))) throw new ConflictException(`Mã ${dto.code} đã có.`);
    const status = dto.status === undefined ? undefined : dto.status === "archived" ? JobCatalogStatus.archived : JobCatalogStatus.active;
    const updated = await this.prisma.salaryComponent.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        kind: dto.kind,
        code: dto.code,
        taxable: dto.taxable,
        insurable: dto.insurable,
        description: dto.description,
        ...(status ? { status, archivedAt: status === JobCatalogStatus.archived ? (before.archivedAt ?? new Date()) : null } : {})
      }
    });
    await this.writeAudit(user, "salary_component.update", "SalaryComponent", id, before, updated);
    return updated;
  }

  async deleteComponent(id: string, user: AuthenticatedUser) {
    const before = await this.prisma.salaryComponent.findUnique({ where: { id }, include: { _count: { select: { lines: true } } } });
    if (!before) throw new NotFoundException("Không tìm thấy khoản lương.");
    if (before._count.lines > 0) throw new ConflictException("Khoản này đã dùng trong hồ sơ lương; chuyển sang Không hoạt động thay vì xoá.");
    await this.prisma.salaryComponent.delete({ where: { id } });
    await this.writeAudit(user, "salary_component.delete", "SalaryComponent", id, before, null);
    return { id };
  }

  // --- salary profiles ------------------------------------------------------------------------------

  async access(user: AuthenticatedUser, employeeId: string): Promise<SalaryAccess> {
    const employee = await this.prisma.employee.findUnique({ where: { id: employeeId }, select: { id: true, departmentId: true } });
    if (!employee) throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
    const isSelf = user.account?.employeeId === employeeId;
    const [view, manage] = await Promise.all([this.inScope(user, SALARY_VIEW_PERMISSIONS, employee), this.inScope(user, SALARY_MANAGE_PERMISSIONS, employee)]);
    return { isSelf, canView: isSelf || view, canManage: manage };
  }

  async list(user: AuthenticatedUser, employeeId: string) {
    const access = await this.access(user, employeeId);
    if (!access.canView) throw new ForbiddenException("Không có quyền xem lương của nhân sự này.");
    const rows = await this.prisma.salaryProfile.findMany({ where: { employeeId }, include: profileInclude, orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }] });
    const history = rows.map((row) => this.present(row));
    const today = iso(companyDay())!;
    const current = rowAt(history, today);
    if (!access.isSelf) await this.writeAudit(user, "salary.view", "Employee", employeeId, null, null);
    return { permissions: access, today, current, history };
  }

  // CT-16. Called only after ContractsService has authorized this contract.
  // A party may see this document without access to the employee's entire
  // salary history. Null means no access, an empty array means no periods.
  async contractPartyPeriods(user: AuthenticatedUser, contract: {
    id: string; employeeId: string; createdById: string | null;
    appendices: { id: string; salaryProfileId: string | null }[];
  }) {
    const actor = user.account?.employeeId;
    if (!actor || (actor !== contract.createdById && actor !== contract.employeeId)) return null;
    if (!(await readContractSettings(this.prisma)).allowSalaryView) return null;
    const rows = await this.prisma.salaryProfile.findMany({
      where: {
        employeeId: contract.employeeId,
        OR: [
          { sourceType: "contract", sourceId: contract.id },
          ...contract.appendices.flatMap(item => item.salaryProfileId
            ? [{ sourceType: "appendix", sourceId: item.id, id: item.salaryProfileId }] : [])
        ]
      },
      include: profileInclude, orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }]
    });
    await this.writeAudit(user, "contract.salary.view", "Contract", contract.id, null, null);
    return rows.map(row => this.present(row));
  }

  async create(user: AuthenticatedUser, employeeId: string, dto: CreateSalaryProfileDto) {
    const access = await this.access(user, employeeId);
    if (!access.canManage) throw new ForbiddenException("Cần quyền quản lý lương trong phạm vi để thêm mức lương.");
    const created = await this.prisma.$transaction((tx) =>
      this.insert(tx, employeeId, { ...dto, sourceType: "manual", createdById: user.account?.employeeId ?? null })
    );
    await this.writeAudit(user, "salary_profile.create", "SalaryProfile", created.id, null, created);
    return created;
  }

  // Adds a row, closing the rows it follows (salary-timeline.ts). Used by the API, profile creation,
  // contracts and the profileData migration. Returns a summary without amounts.
  async insert(tx: Prisma.TransactionClient, employeeId: string, input: SalaryProfileInput) {
    if (!input.lines.length) throw new BadRequestException("Thêm ít nhất một khoản lương hoặc phụ cấp.");
    const ids = [...new Set(input.lines.map((line) => line.componentId))];
    const components = await tx.salaryComponent.findMany({ where: { id: { in: ids } } });
    const byId = new Map(components.map((component) => [component.id, component]));
    for (const id of ids) {
      const component = byId.get(id);
      if (!component) throw new BadRequestException("Khoản lương không tồn tại.");
      if (component.status !== JobCatalogStatus.active) throw new BadRequestException(`Khoản "${component.name}" đã ngừng dùng.`);
    }
    for (const line of input.lines) {
      if (!Number.isSafeInteger(line.amount) || line.amount < 0) throw new BadRequestException("Số tiền phải là số nguyên không âm.");
    }

    const existing = await tx.salaryProfile.findMany({ where: { employeeId }, select: { id: true, effectiveFrom: true, effectiveTo: true } });
    const plan = planInsert(existing.map((row) => ({ id: row.id, effectiveFrom: iso(row.effectiveFrom)!, effectiveTo: iso(row.effectiveTo) })), input.effectiveFrom);
    for (const change of plan.close) await tx.salaryProfile.update({ where: { id: change.id }, data: { effectiveTo: day(change.effectiveTo) } });

    const created = await tx.salaryProfile.create({
      data: {
        employeeId,
        effectiveFrom: day(input.effectiveFrom),
        effectiveTo: plan.effectiveTo ? day(plan.effectiveTo) : null,
        insuranceSalary: input.insuranceSalary === null || input.insuranceSalary === undefined ? null : this.pii.encryptAmount(input.insuranceSalary, SALARY_PII.insuranceSalary),
        sourceType: input.sourceType,
        sourceId: input.sourceId ?? null,
        note: input.note?.trim() || null,
        createdById: input.createdById ?? null,
        lines: { create: input.lines.map((line) => ({ componentId: line.componentId, amount: this.pii.encryptAmount(line.amount, SALARY_PII.lineAmount) })) }
      }
    });
    // HR-18: which items changed and from when (amounts stay in the salary profile).
    await writeWorkHistory(tx, {
      employeeId,
      kind: "salary_change",
      effectiveDate: input.effectiveFrom,
      title: "Thay đổi lương và phụ cấp",
      after: { salaryProfileId: created.id, components: input.lines.map((line) => byId.get(line.componentId)!.name) },
      sourceType: input.sourceType === "contract" ? "contract" : input.sourceType === "appendix" ? "appendix" : input.sourceType === "decision" ? "decision" : "salary_profile",
      sourceId: input.sourceId ?? created.id,
      note: input.note?.trim() || null,
      createdById: input.createdById ?? null
    });
    return {
      id: created.id,
      effectiveFrom: input.effectiveFrom,
      effectiveTo: plan.effectiveTo,
      sourceType: input.sourceType,
      closed: plan.close.length,
      components: input.lines.map((line) => byId.get(line.componentId)!.name)
    };
  }

  // Whether the caller may set salaries of people in a department (profile creation).
  canManageDepartment(user: AuthenticatedUser, departmentId: string) {
    return this.inScope(user, SALARY_MANAGE_PERMISSIONS, { id: "", departmentId });
  }

  // CT-09: the salary group in force on the contract's first day, as encrypted contract columns.
  async contractSnapshot(tx: Prisma.TransactionClient, groups: { effectiveFrom: string; insuranceSalary?: number | null; lines: SalaryLineDto[] }[], startDay: string) {
    const group = groups.filter((item) => item.effectiveFrom <= startDay).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
    if (!group) return {};
    const components = await tx.salaryComponent.findMany({ where: { id: { in: group.lines.map((line) => line.componentId) } } });
    const byId = new Map(components.map((component) => [component.id, component]));
    const basic = group.lines.filter((line) => byId.get(line.componentId)?.kind === "salary").reduce((sum, line) => sum + line.amount, 0);
    const allowances = group.lines
      .filter((line) => byId.get(line.componentId)?.kind === "allowance")
      .map((line) => ({ componentId: line.componentId, name: byId.get(line.componentId)!.name, amount: this.pii.encryptAmount(line.amount, SALARY_PII.contractAllowance) }));
    return {
      basicSalary: this.pii.encryptAmount(basic, SALARY_PII.contractBasic),
      insuranceSalary: group.insuranceSalary === null || group.insuranceSalary === undefined ? null : this.pii.encryptAmount(group.insuranceSalary, SALARY_PII.contractInsurance),
      allowances: allowances.length ? allowances : undefined
    };
  }

  // Phase 5 reads this: the salary in force on a day (company calendar date), or null.
  async salaryAt(employeeId: string, onDay: string) {
    const rows = await this.prisma.salaryProfile.findMany({
      where: { employeeId, effectiveFrom: { lte: day(onDay) } },
      include: profileInclude,
      orderBy: [{ effectiveFrom: "desc" }, { createdAt: "desc" }]
    });
    const row = rowAt(rows.map((item) => ({ item, id: item.id, effectiveFrom: iso(item.effectiveFrom)!, effectiveTo: iso(item.effectiveTo) })), onDay);
    if (!row) return null;
    const profile = this.present(row.item);
    return {
      profileId: profile.id,
      effectiveFrom: profile.effectiveFrom,
      effectiveTo: profile.effectiveTo,
      basicSalary: profile.lines.filter((line) => line.kind === "salary").reduce((sum, line) => sum + line.amount, 0),
      insuranceSalary: profile.insuranceSalary,
      allowances: profile.lines.filter((line) => line.kind === "allowance"),
      lines: profile.lines
    };
  }

  private present(row: ProfileRow) {
    const lines = row.lines.map((line) => ({
      id: line.id,
      ...gradeSnapshot(line),
      componentId: line.componentId,
      code: line.component.code,
      name: line.component.name,
      kind: line.component.kind as "salary" | "allowance",
      taxable: line.component.taxable,
      insurable: line.component.insurable,
      amount: this.pii.decryptAmount(line.amount, SALARY_PII.lineAmount)
    }));
    const effectiveFrom = iso(row.effectiveFrom)!;
    const effectiveTo = iso(row.effectiveTo);
    return {
      id: row.id,
      effectiveFrom,
      effectiveTo,
      replaced: effectiveTo !== null && effectiveTo < effectiveFrom,
      sourceType: row.sourceType,
      sourceId: row.sourceId,
      note: row.note,
      createdAt: row.createdAt,
      insuranceSalary: row.insuranceSalary ? this.pii.decryptAmount(row.insuranceSalary, SALARY_PII.insuranceSalary) : null,
      total: lines.reduce((sum, line) => sum + line.amount, 0),
      lines
    };
  }

  private async inScope(user: AuthenticatedUser, keys: readonly string[], employee: { id: string; departmentId: string }) {
    const account = user.account;
    if (!account) return false;
    if (account.adminRole !== "system_admin" && (await this.dataScope.grantsFor(account.id, keys)).length === 0) return false;
    const scope = await this.dataScope.resolve(user, keys);
    if (scope.level === "company") return true;
    return scope.employeeIds.includes(employee.id) || scope.departmentIds.includes(employee.departmentId);
  }

  // Amounts never reach the audit log: only which items and from when.
  private async writeAudit(user: AuthenticatedUser, action: string, entityType: string, entityId: string, before: unknown, after: unknown) {
    const json = (value: unknown) => (value === null || value === undefined ? undefined : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue));
    await this.prisma.auditLog.create({
      data: { ...this.audit.contextFields(), actorId: user.account?.employeeId ?? null, action, entityType, entityId, beforeValue: json(before), afterValue: json(after) }
    });
  }
}
