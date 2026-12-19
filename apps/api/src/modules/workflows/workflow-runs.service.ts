import { randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { type EmployeeStatus, Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import {
  normalizeWorkflowFormValues,
  workflowAssignees,
  workflowValueReferences,
  workflowExpectedEnd,
  workflowNodeMillis,
  workflowProgress,
  type WorkflowDefinition
} from "./workflow-definition";
import { identifyWorkflowRun, readWorkflowSettings } from "./workflow-settings";
import { workflowReferenceLabels } from "./workflow-templates.service";
import { workflowRunVisibility } from "./workflow-run-visibility";
import type { WorkflowOptionsQueryDto, WorkflowRunCreateDto, WorkflowRunFormDto, WorkflowRunListQueryDto, WorkflowTaskActionDto } from "./workflows.dto";

type Tx = Prisma.TransactionClient;
const PAGE_SIZE = 50;
const WORKING: EmployeeStatus[] = ["active", "onboarding", "offboarding"];
const contains = (q: string) => ({ contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const });

// WF-05 / WF-06: processes run from a template ("Công việc quy trình" in Trial). Each step of the
// frozen definition becomes a task; finishing one ("Hoàn thành") starts the next, and the last one
// completes the process. "Huỷ bỏ" on a step cancels the whole process, as Trial's sample flow does.
@Injectable()
export class WorkflowRunsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  private me(user: AuthenticatedUser) {
    const id = user.account?.employeeId;
    if (!id) throw new ForbiddenException("Tài khoản chưa gắn hồ sơ nhân sự nên chưa dùng được quy trình.");
    return id;
  }

  private isAdmin(user: AuthenticatedUser) {
    return user.account?.adminRole === "system_admin";
  }

  private visible(user: AuthenticatedUser): Prisma.WorkflowRunWhereInput {
    return workflowRunVisibility(user);
  }

  // Pickers for the run form and the template designer: working employees, departments and the
  // active templates. Every signed-in employee may start a process, so they may see these names.
  async options(user: AuthenticatedUser, query: WorkflowOptionsQueryDto) {
    if (!this.isAdmin(user)) this.me(user);
    const ids = query.ids?.split(",").map((id) => id.trim()).filter(Boolean).slice(0, 200);
    const q = query.q?.trim();
    if (query.type === "task") {
      const rows = await this.prisma.workflowRunTask.findMany({
        where: {
          run: this.visible(user),
          ...(ids ? { id: { in: ids } } : q ? {
            OR: [{ name: contains(q) }, { run: { title: contains(q) } }, { run: { code: contains(q) } }]
          } : {})
        },
        select: { id: true, name: true, run: { select: { code: true, title: true } } },
        orderBy: [{ run: { createdAt: "desc" } }, { sortOrder: "asc" }, { id: "asc" }],
        take: ids ? 100 : 30
      });
      return rows.map(({ id, name, run }) => ({ id, name, code: run.code, title: run.title }));
    }
    if (query.type === "employee") {
      const rows = await this.prisma.employee.findMany({
        where: ids ? { id: { in: ids } } : { status: { in: WORKING }, OR: q ? [{ fullName: contains(q) }, { code: contains(q) }] : undefined },
        select: { id: true, fullName: true, code: true, title: true },
        orderBy: [{ fullName: "asc" }, { id: "asc" }],
        take: ids ? 200 : 30
      });
      return rows.map((row) => ({ id: row.id, name: row.fullName, code: row.code, title: row.title }));
    }
    if (query.type === "department") {
      const rows = await this.prisma.department.findMany({
        where: ids ? { id: { in: ids } } : { OR: q ? [{ name: contains(q) }, { code: contains(q) }] : undefined },
        select: { id: true, name: true, code: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        take: ids ? 200 : 30
      });
      return rows;
    }
    const rows = await this.prisma.workflowTemplate.findMany({
      where: ids ? { id: { in: ids }, deletedAt: null } : { deletedAt: null, status: "active", OR: q ? [{ name: contains(q) }, { code: contains(q) }] : undefined },
      select: { id: true, name: true, code: true, groupName: true, status: true },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take: ids ? 200 : 100
    });
    return rows;
  }

  // The run form needs the template's live definition (Trial shows the diagram before creating).
  async template(user: AuthenticatedUser, id: string) {
    const me = this.isAdmin(user) ? user.account?.employeeId ?? null : this.me(user);
    const row = await this.prisma.workflowTemplate.findFirst({ where: { id, deletedAt: null, status: "active" } });
    if (!row) throw new NotFoundException("Quy trình không tồn tại hoặc đang tạm dừng.");
    const definition = row.definition as WorkflowDefinition;
    const employees = new Set<string>([...definition.manager.employeeIds, ...definition.followerIds, ...(me ? [me] : [])]);
    definition.nodes.forEach((node) => workflowAssignees(node, me ?? "").forEach((item) => item && employees.add(item)));
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description,
      version: row.version,
      definition,
      referenceLabels: await workflowReferenceLabels(this.prisma, employees),
      // WF-13 "Cho phép chỉnh sửa": the Mã công việc box takes a typed code only when this is on.
      codeEditable: await readWorkflowSettings(this.prisma).then(({ code }) => code.enabled && code.allowManual)
    };
  }

  async list(user: AuthenticatedUser, query: WorkflowRunListQueryDto) {
    const q = query.q?.trim();
    const where: Prisma.WorkflowRunWhereInput = {
      AND: [
        this.visible(user),
        query.status && query.status !== "all" ? { status: query.status } : {},
        query.templateId ? { templateId: query.templateId } : {},
        q ? { OR: [{ title: contains(q) }, { code: contains(q) }] } : {}
      ]
    };
    const page = query.page ?? 1;
    const [rows, total] = await Promise.all([
      this.prisma.workflowRun.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: { template: { select: { id: true, name: true, code: true } }, tasks: { select: { status: true, assigneeIds: true, sortOrder: true }, orderBy: { sortOrder: "asc" } } }
      }),
      this.prisma.workflowRun.count({ where })
    ]);
    const people = new Set<string>();
    rows.forEach((row) => {
      people.add(row.managerId);
      row.tasks.filter((task) => task.status === "doing").forEach((task) => task.assigneeIds.forEach((id) => people.add(id)));
    });
    const labels = await workflowReferenceLabels(this.prisma, people);
    return {
      items: rows.map((row) => {
        const current = row.tasks.find((task) => task.status === "doing");
        return {
          id: row.id,
          code: row.code,
          title: row.title,
          status: row.status,
          template: row.template,
          progress: workflowProgress(row.tasks),
          managerId: row.managerId,
          assigneeIds: current?.assigneeIds ?? [],
          startAt: row.startAt,
          endAt: row.endAt,
          finishedAt: row.finishedAt,
          createdAt: row.createdAt
        };
      }),
      total,
      page,
      pageSize: PAGE_SIZE,
      referenceLabels: labels
    };
  }

  async get(user: AuthenticatedUser, id: string) {
    const row = await this.prisma.workflowRun.findFirst({
      where: { AND: [{ id }, this.visible(user)] },
      include: {
        template: { select: { id: true, name: true, code: true, groupName: true } },
        tasks: { orderBy: { sortOrder: "asc" } },
        events: { orderBy: [{ createdAt: "desc" }, { id: "asc" }], take: 200 }
      }
    });
    if (!row) throw new NotFoundException("Không tìm thấy quy trình hoặc bạn không có quyền xem.");
    const definition = row.definition as WorkflowDefinition;
    const formValues = row.formValues as Record<string, unknown>;
    const { employees, departments } = workflowValueReferences(definition.form.fields, formValues);
    [row.managerId, row.createdById, ...row.followerIds].forEach((person) => employees.add(person));
    row.tasks.forEach((task) => {
      task.assigneeIds.forEach((person) => employees.add(person));
      if (task.finishedById) employees.add(task.finishedById);
    });
    row.events.forEach((event) => event.actorId && employees.add(event.actorId));
    const me = user.account?.employeeId ?? null;
    const canManage = this.isAdmin(user) || row.managerId === me;
    return {
      id: row.id,
      code: row.code,
      title: row.title,
      status: row.status,
      version: row.version,
      template: row.template,
      templateVersion: row.templateVersion,
      definition,
      formValues,
      managerId: row.managerId,
      followerIds: row.followerIds,
      createdById: row.createdById,
      startAt: row.startAt,
      endAt: row.endAt,
      finishedAt: row.finishedAt,
      createdAt: row.createdAt,
      progress: workflowProgress(row.tasks),
      tasks: row.tasks.map((task) => ({
        ...task,
        canAct: row.status === "running" && task.status === "doing" && (canManage || (me !== null && task.assigneeIds.includes(me)))
      })),
      events: row.events,
      canManage,
      canEditForm: row.status === "running" && (canManage || row.createdById === me || (me !== null && row.tasks.some((task) => task.assigneeIds.includes(me)))),
      referenceLabels: await workflowReferenceLabels(this.prisma, employees, departments)
    };
  }

  async create(user: AuthenticatedUser, dto: WorkflowRunCreateDto) {
    const me = this.me(user);
    const template = await this.prisma.workflowTemplate.findFirst({ where: { id: dto.templateId, deletedAt: null } });
    if (!template || template.status !== "active") throw new BadRequestException("Quy trình đang tạm dừng hoặc không còn tồn tại.");
    const definition = template.definition as WorkflowDefinition;
    if (!definition.nodes.length) throw new BadRequestException("Quy trình chưa có bước công việc nào.");
    const title = dto.title.trim();
    if (!title) throw new BadRequestException("Nhập tên công việc.");
    const startAt = dto.startAt ? new Date(dto.startAt) : new Date();
    if (Number.isNaN(startAt.getTime())) throw new BadRequestException("Thời gian bắt đầu không hợp lệ.");
    const defaultManager = definition.manager.mode === "employees" ? definition.manager.employeeIds[0] : me;
    const managerId = dto.managerId && dto.managerId !== defaultManager
      ? definition.allowManagerChange ? dto.managerId : (() => { throw new BadRequestException("Quy trình không cho phép thay đổi người quản lý."); })()
      : defaultManager;
    const followerIds = [...new Set([...definition.followerIds, ...(dto.followerIds ?? [])])].slice(0, 100);
    const form = normalizeWorkflowFormValues(definition.form.fields, dto.formValues ?? {}, false);
    const people = new Set<string>([managerId, ...followerIds, ...form.employees]);
    definition.nodes.forEach((node) => workflowAssignees(node, me).forEach((id) => people.add(id)));
    const labels = await workflowReferenceLabels(this.prisma, people, form.departments);
    if ([...people].some((id) => !labels.employees[id])) throw new BadRequestException("Có nhân sự được chọn không còn tồn tại.");
    if ([...form.departments].some((id) => !labels.departments[id])) throw new BadRequestException("Có phòng ban được chọn không còn tồn tại.");

    const created = await this.prisma.$transaction(async (tx) => {
      const first = definition.nodes[0];
      const draft = await tx.workflowRun.create({
        data: {
          code: `tmp-${randomUUID()}`,
          title,
          templateId: template.id,
          templateVersion: template.version,
          definition: definition as unknown as Prisma.InputJsonValue,
          formValues: form.values as Prisma.InputJsonValue,
          managerId,
          followerIds,
          startAt,
          endAt: workflowExpectedEnd(startAt, definition.nodes),
          createdById: me,
          tasks: {
            create: definition.nodes.map((node, index) => ({
              nodeId: node.id,
              sortOrder: index,
              name: node.name,
              assigneeIds: workflowAssignees(node, me),
              status: index === 0 ? "doing" : "waiting",
              startedAt: index === 0 ? startAt : null,
              dueAt: index === 0 ? new Date(startAt.getTime() + workflowNodeMillis(first)) : null
            }))
          },
          events: { create: { actorId: me, action: "create" } }
        }
      });
      const code = await identifyWorkflowRun(tx, { requested: dto.code, codeNumber: draft.codeNumber, employeeId: me, template: { id: template.id, code: template.code } });
      const run = await tx.workflowRun.update({ where: { id: draft.id }, data: { code } });
      await this.log(tx, user, "workflow_run.create", run.id, { templateId: template.id, templateVersion: template.version, title, managerId });
      return run;
    });
    return this.get(user, created.id);
  }

  // "Tài liệu & Form": the creator, the manager and the people on a step fill the form while it runs.
  async updateForm(user: AuthenticatedUser, runId: string, dto: WorkflowRunFormDto) {
    const me = this.me(user);
    const run = await this.prisma.workflowRun.findFirst({ where: { AND: [{ id: runId }, this.visible(user)] }, include: { tasks: { select: { assigneeIds: true } } } });
    if (!run) throw new NotFoundException("Không tìm thấy quy trình hoặc bạn không có quyền xem.");
    if (run.status !== "running") throw new ConflictException("Quy trình đã kết thúc nên không sửa được form.");
    const editor = this.isAdmin(user) || run.createdById === me || run.managerId === me || run.tasks.some((task) => task.assigneeIds.includes(me));
    if (!editor) throw new ForbiddenException("Người theo dõi chỉ được xem form.");
    const definition = run.definition as WorkflowDefinition;
    const form = normalizeWorkflowFormValues(definition.form.fields, dto.formValues);
    const labels = await workflowReferenceLabels(this.prisma, form.employees, form.departments);
    if ([...form.employees].some((id) => !labels.employees[id])) throw new BadRequestException("Có nhân sự được chọn không còn tồn tại.");
    if ([...form.departments].some((id) => !labels.departments[id])) throw new BadRequestException("Có phòng ban được chọn không còn tồn tại.");
    await this.prisma.$transaction(async (tx) => {
      const changed = await tx.workflowRun.updateMany({
        where: { id: run.id, version: dto.version, status: "running" },
        data: { formValues: form.values as Prisma.InputJsonValue, version: { increment: 1 } }
      });
      if (!changed.count) throw new ConflictException("Quy trình vừa được cập nhật. Tải lại trang rồi thử lại.");
      await tx.workflowRunEvent.create({ data: { runId: run.id, actorId: me, action: "form" } });
      await this.log(tx, user, "workflow_run.form", run.id, { fields: Object.keys(form.values) });
    });
    return this.get(user, runId);
  }

  complete(user: AuthenticatedUser, runId: string, taskId: string, dto: WorkflowTaskActionDto) {
    return this.act(user, runId, taskId, dto, "complete");
  }

  cancel(user: AuthenticatedUser, runId: string, taskId: string, dto: WorkflowTaskActionDto) {
    return this.act(user, runId, taskId, dto, "cancel");
  }

  private async act(user: AuthenticatedUser, runId: string, taskId: string, dto: WorkflowTaskActionDto, action: "complete" | "cancel") {
    const me = this.me(user);
    const note = dto.note?.trim() ?? "";
    await this.prisma.$transaction(async (tx) => {
      const run = await tx.workflowRun.findFirst({ where: { AND: [{ id: runId }, this.visible(user)] }, include: { tasks: { orderBy: { sortOrder: "asc" } } } });
      if (!run) throw new NotFoundException("Không tìm thấy quy trình hoặc bạn không có quyền xem.");
      const task = run.tasks.find((item) => item.id === taskId);
      if (!task) throw new NotFoundException("Không tìm thấy công việc trong quy trình.");
      if (run.status !== "running" || task.status !== "doing") throw new ConflictException("Công việc này không còn đang thực hiện.");
      if (!this.isAdmin(user) && run.managerId !== me && !task.assigneeIds.includes(me)) {
        throw new ForbiddenException("Chỉ người thực hiện hoặc người quản lý công việc được cập nhật bước này.");
      }
      const now = new Date();
      const changed = await tx.workflowRun.updateMany({ where: { id: run.id, version: dto.version, status: "running" }, data: { version: { increment: 1 } } });
      if (!changed.count) throw new ConflictException("Quy trình vừa được cập nhật. Tải lại trang rồi thử lại.");
      await tx.workflowRunTask.update({
        where: { id: task.id },
        data: { status: action === "complete" ? "done" : "cancelled", finishedAt: now, finishedById: me, note }
      });
      const next = run.tasks.find((item) => item.sortOrder > task.sortOrder && item.status === "waiting");
      if (action === "complete" && next) {
        const node = (run.definition as WorkflowDefinition).nodes.find((item) => item.id === next.nodeId);
        await tx.workflowRunTask.update({
          where: { id: next.id },
          data: { status: "doing", startedAt: now, dueAt: node ? new Date(now.getTime() + workflowNodeMillis(node)) : null }
        });
      } else {
        if (action === "cancel") await tx.workflowRunTask.updateMany({ where: { runId: run.id, status: "waiting" }, data: { status: "skipped" } });
        await tx.workflowRun.update({ where: { id: run.id }, data: { status: action === "complete" ? "completed" : "cancelled", finishedAt: now } });
      }
      await tx.workflowRunEvent.create({ data: { runId: run.id, taskId: task.id, actorId: me, action, note } });
      await this.log(tx, user, `workflow_run.${action}`, run.id, { taskId: task.id, task: task.name, note, finished: !next || action === "cancel" });
    });
    return this.get(user, runId);
  }

  private log(tx: Tx, user: AuthenticatedUser, action: string, entityId: string, after: Record<string, unknown>) {
    return tx.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: user.account?.employeeId ?? undefined,
        action,
        entityType: "WorkflowRun",
        entityId,
        afterValue: after as Prisma.InputJsonValue
      }
    });
  }
}
