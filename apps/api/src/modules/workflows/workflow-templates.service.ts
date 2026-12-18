import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { normalizeWorkflowDefinition, workflowDefinitionReferences, type WorkflowDefinition } from "./workflow-definition";
import { lockWorkflowSettings, readWorkflowSettings, validateWorkflowCodePattern, writeWorkflowSettings } from "./workflow-settings";
import type { WorkflowSettingsDto, WorkflowTemplateListQueryDto, WorkflowTemplateStatusDto, WorkflowTemplateWriteDto } from "./workflows.dto";

type Tx = Prisma.TransactionClient;
type TemplateRow = Prisma.WorkflowTemplateGetPayload<object>;

const contains = (q: string) => ({ contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const });

// Names for the employees and departments a definition or a run refers to.
export async function workflowReferenceLabels(db: PrismaService | Tx, employees: Iterable<string>, departments: Iterable<string> = []) {
  const employeeIds = [...new Set(employees)];
  const departmentIds = [...new Set(departments)];
  const [people, units] = await Promise.all([
    employeeIds.length ? db.employee.findMany({ where: { id: { in: employeeIds } }, select: { id: true, fullName: true, code: true } }) : [],
    departmentIds.length ? db.department.findMany({ where: { id: { in: departmentIds } }, select: { id: true, name: true } }) : []
  ]);
  return {
    employees: Object.fromEntries(people.map((person) => [person.id, person.fullName])),
    departments: Object.fromEntries(units.map((unit) => [unit.id, unit.name]))
  };
}

// WF-01 / WF-02: "Danh sách quy trình công việc" in Trial's system settings (Tự động). System
// administrators manage every template; people named in "Cài đặt quy trình" (WF-13) create templates
// and manage the ones they created.
@Injectable()
export class WorkflowTemplatesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  requireAdmin(user: AuthenticatedUser) {
    if (user.account?.adminRole !== "system_admin") throw new ForbiddenException("Chỉ quản trị hệ thống được cài đặt quy trình công việc.");
  }

  async access(user: AuthenticatedUser) {
    const admin = user.account?.adminRole === "system_admin";
    const employeeId = user.account?.employeeId ?? null;
    const creator = !admin && Boolean(employeeId) && (await readWorkflowSettings(this.prisma)).creatorIds.includes(employeeId!);
    return { admin, creator };
  }

  // Templates this person may see and change: all for administrators, their own for creators.
  private async scope(user: AuthenticatedUser): Promise<Prisma.WorkflowTemplateWhereInput> {
    const { admin, creator } = await this.access(user);
    if (admin) return {};
    if (creator && user.account?.id) return { createdById: user.account.id };
    throw new ForbiddenException("Chỉ quản trị hệ thống hoặc người được cấp quyền tạo quy trình mẫu được cài đặt quy trình công việc.");
  }

  async getSettings(user: AuthenticatedUser) {
    this.requireAdmin(user);
    const settings = await readWorkflowSettings(this.prisma);
    const labels = await workflowReferenceLabels(this.prisma, settings.creatorIds);
    return { ...settings, referenceLabels: labels };
  }

  async updateSettings(user: AuthenticatedUser, dto: WorkflowSettingsDto) {
    this.requireAdmin(user);
    const creatorIds = [...new Set(dto.creatorIds)];
    const labels = await workflowReferenceLabels(this.prisma, creatorIds);
    if (creatorIds.some((id) => !labels.employees[id])) throw new BadRequestException("Có nhân sự được chọn không còn tồn tại.");
    const pattern = validateWorkflowCodePattern(dto.code.pattern);
    await this.prisma.$transaction(async (tx) => {
      await lockWorkflowSettings(tx);
      const before = await readWorkflowSettings(tx);
      const after = { creatorIds, code: { enabled: dto.code.enabled, pattern, next: dto.code.next, allowManual: dto.code.allowManual }, allowRevokeSigning: dto.allowRevokeSigning };
      await writeWorkflowSettings(tx, after);
      await this.log(tx, user, "workflow_settings.update", "workflow.process", before, after, "AdminSetting");
    });
    return this.getSettings(user);
  }

  async list(user: AuthenticatedUser, query: WorkflowTemplateListQueryDto) {
    const scope = await this.scope(user);
    const q = query.q?.trim();
    const base: Prisma.WorkflowTemplateWhereInput = {
      ...scope,
      deletedAt: null,
      OR: q ? [{ name: contains(q) }, { code: contains(q) }, { groupName: contains(q) }] : undefined
    };
    const status = query.status ?? "active";
    const [rows, active, paused] = await Promise.all([
      this.prisma.workflowTemplate.findMany({
        where: { ...base, status: status === "all" ? undefined : status },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        take: 500
      }),
      this.prisma.workflowTemplate.count({ where: { ...base, status: "active" } }),
      this.prisma.workflowTemplate.count({ where: { ...base, status: "paused" } })
    ]);
    const stats = await this.stats(rows.map((row) => row.id));
    const names = await this.accountNames(rows.flatMap((row) => [row.createdById, row.updatedById]));
    return {
      items: rows.map((row) => this.view(row, stats.get(row.id), names)),
      counts: { active, paused, all: active + paused }
    };
  }

  async get(user: AuthenticatedUser, id: string) {
    const row = await this.find(this.prisma, id, await this.scope(user));
    const definition = row.definition as WorkflowDefinition;
    const refs = workflowDefinitionReferences(definition);
    const [stats, names, labels, runs, monthly] = await Promise.all([
      this.stats([row.id]),
      this.accountNames([row.createdById, row.updatedById]),
      workflowReferenceLabels(this.prisma, refs.employees, refs.departments),
      this.prisma.workflowRun.findMany({
        where: { templateId: row.id },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        take: 20,
        select: { id: true, code: true, title: true, status: true, templateVersion: true, startAt: true, createdAt: true }
      }),
      this.prisma.$queryRaw<{ month: string; total: bigint }[]>`
        SELECT to_char(date_trunc('month', "createdAt" AT TIME ZONE 'Asia/Ho_Chi_Minh'), 'YYYY-MM') AS month, count(*) AS total
        FROM "WorkflowRun" WHERE "templateId" = ${row.id}
        GROUP BY 1 ORDER BY 1 DESC LIMIT 12`
    ]);
    return {
      ...this.view(row, stats.get(row.id), names),
      definition,
      referenceLabels: labels,
      runs,
      monthly: monthly.map((item) => ({ month: item.month, total: Number(item.total) })).reverse()
    };
  }

  async create(user: AuthenticatedUser, dto: WorkflowTemplateWriteDto) {
    await this.scope(user);
    const data = await this.prepare(dto);
    const row = await this.prisma.$transaction(async (tx) => {
      await this.checkCode(tx, data.code, null);
      const created = await tx.workflowTemplate.create({
        data: { ...data, definition: data.definition as unknown as Prisma.InputJsonValue, createdById: user.account?.id, updatedById: user.account?.id }
      });
      await this.log(tx, user, "workflow_template.create", created.id, null, created);
      return created;
    });
    return this.get(user, row.id);
  }

  async update(user: AuthenticatedUser, id: string, dto: WorkflowTemplateWriteDto) {
    const scope = await this.scope(user);
    if (!dto.version) throw new BadRequestException("Thiếu phiên bản đã đọc của quy trình.");
    const data = await this.prepare(dto);
    await this.prisma.$transaction(async (tx) => {
      const before = await this.find(tx, id, scope);
      await this.checkCode(tx, data.code, id);
      const changed = await tx.workflowTemplate.updateMany({
        where: { id, version: dto.version, deletedAt: null },
        data: { ...data, definition: data.definition as unknown as Prisma.InputJsonValue, updatedById: user.account?.id, version: { increment: 1 } }
      });
      if (!changed.count) throw new ConflictException("Quy trình đã được người khác sửa. Tải lại trang rồi thử lại.");
      await this.log(tx, user, "workflow_template.update", id, before, { ...data, version: before.version + 1 });
    });
    return this.get(user, id);
  }

  async setStatus(user: AuthenticatedUser, id: string, dto: WorkflowTemplateStatusDto) {
    const scope = await this.scope(user);
    await this.prisma.$transaction(async (tx) => {
      const before = await this.find(tx, id, scope);
      const changed = await tx.workflowTemplate.updateMany({
        where: { id, version: dto.version, deletedAt: null },
        data: { status: dto.status, updatedById: user.account?.id, version: { increment: 1 } }
      });
      if (!changed.count) throw new ConflictException("Quy trình đã được người khác sửa. Tải lại trang rồi thử lại.");
      await this.log(tx, user, dto.status === "active" ? "workflow_template.activate" : "workflow_template.pause", id, { status: before.status }, { status: dto.status });
    });
    return this.get(user, id);
  }

  // Trial's "Xóa": the template leaves the lists, the processes already run from it stay readable.
  async remove(user: AuthenticatedUser, id: string, version: number) {
    const scope = await this.scope(user);
    await this.prisma.$transaction(async (tx) => {
      const before = await this.find(tx, id, scope);
      const changed = await tx.workflowTemplate.updateMany({
        where: { id, version, deletedAt: null },
        data: { deletedAt: new Date(), code: null, updatedById: user.account?.id, version: { increment: 1 } }
      });
      if (!changed.count) throw new ConflictException("Quy trình đã được người khác sửa. Tải lại trang rồi thử lại.");
      await this.log(tx, user, "workflow_template.delete", id, { code: before.code, name: before.name }, null);
    });
    return { ok: true };
  }

  private async prepare(dto: WorkflowTemplateWriteDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException("Tên quy trình chưa nhập.");
    const definition = normalizeWorkflowDefinition(dto.definition);
    const refs = workflowDefinitionReferences(definition);
    const labels = await workflowReferenceLabels(this.prisma, refs.employees, refs.departments);
    const missingEmployee = [...refs.employees].find((id) => !labels.employees[id]);
    if (missingEmployee) throw new BadRequestException("Có nhân sự được chọn không còn tồn tại.");
    if ([...refs.departments].some((id) => !labels.departments[id])) throw new BadRequestException("Có phòng ban được chọn không còn tồn tại.");
    return {
      code: dto.code?.trim() || null,
      name,
      groupName: dto.groupName?.trim() ?? "",
      status: dto.status,
      description: dto.description?.trim() ?? "",
      definition
    };
  }

  private async checkCode(tx: Tx, code: string | null, id: string | null) {
    if (!code) return;
    const other = await tx.workflowTemplate.findFirst({ where: { code, id: id ? { not: id } : undefined }, select: { id: true } });
    if (other) throw new ConflictException(`Mã quy trình ${code} đã được dùng.`);
  }

  private async find(db: PrismaService | Tx, id: string, scope: Prisma.WorkflowTemplateWhereInput = {}) {
    const row = await db.workflowTemplate.findFirst({ where: { ...scope, id, deletedAt: null } });
    if (!row) throw new NotFoundException("Không tìm thấy quy trình.");
    return row;
  }

  // Trial's columns: Tổng đã chạy, Thành công, Thất bại, Chạy lần cuối.
  private async stats(ids: string[]) {
    const result = new Map<string, { total: number; completed: number; cancelled: number; lastRunAt: Date | null }>();
    if (!ids.length) return result;
    const groups = await this.prisma.workflowRun.groupBy({
      by: ["templateId", "status"],
      where: { templateId: { in: ids } },
      _count: { _all: true },
      _max: { createdAt: true }
    });
    for (const group of groups) {
      const item = result.get(group.templateId) ?? { total: 0, completed: 0, cancelled: 0, lastRunAt: null };
      item.total += group._count._all;
      if (group.status === "completed") item.completed += group._count._all;
      if (group.status === "cancelled") item.cancelled += group._count._all;
      const last = group._max.createdAt;
      if (last && (!item.lastRunAt || last > item.lastRunAt)) item.lastRunAt = last;
      result.set(group.templateId, item);
    }
    return result;
  }

  private async accountNames(ids: (string | null)[]) {
    const list = [...new Set(ids.filter((id): id is string => Boolean(id)))];
    if (!list.length) return new Map<string, string>();
    const rows = await this.prisma.userAccount.findMany({ where: { id: { in: list } }, select: { id: true, displayName: true } });
    return new Map(rows.map((row) => [row.id, row.displayName]));
  }

  private view(row: TemplateRow, stats: { total: number; completed: number; cancelled: number; lastRunAt: Date | null } | undefined, names: Map<string, string>) {
    const definition = row.definition as WorkflowDefinition;
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      groupName: row.groupName,
      status: row.status,
      description: row.description,
      version: row.version,
      stepCount: definition.nodes?.length ?? 0,
      fieldCount: definition.form?.fields?.length ?? 0,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      createdBy: row.createdById ? names.get(row.createdById) ?? null : null,
      updatedBy: row.updatedById ? names.get(row.updatedById) ?? null : null,
      runCount: stats?.total ?? 0,
      completedCount: stats?.completed ?? 0,
      cancelledCount: stats?.cancelled ?? 0,
      lastRunAt: stats?.lastRunAt ?? null
    };
  }

  private log(tx: Tx, user: AuthenticatedUser, action: string, entityId: string, before: unknown, after: unknown, entityType = "WorkflowTemplate") {
    return tx.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: user.account?.employeeId ?? undefined,
        action,
        entityType,
        entityId,
        beforeValue: before === null ? Prisma.JsonNull : (JSON.parse(JSON.stringify(before)) as Prisma.InputJsonValue),
        afterValue: after === null ? Prisma.JsonNull : (JSON.parse(JSON.stringify(after)) as Prisma.InputJsonValue)
      }
    });
  }
}
