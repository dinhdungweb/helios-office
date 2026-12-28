import { BadRequestException, ConflictException, ForbiddenException, Injectable, OnModuleInit } from "@nestjs/common";
import { Prisma, type Request, type ShiftAssignmentPlan } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { PrismaService } from "../../common/prisma/prisma.service";
import { ApprovalEngineService, type Notice } from "../approvals/engine/approval-engine.service";
import { RequestTypeRegistry, type HandlerContext, type RequestTypeHandler } from "../approvals/engine/request-types";
import { AttendanceRecalcService } from "../attendance/attendance-recalc.service";
import { localDate } from "../attendance/engine/zoned-time";
import type { AuthenticatedUser } from "../auth/auth.types";
import { planScopeContains, type PlanConfig } from "./assignment-plan";
import { ATTENDANCE_SETUP_PERMISSION } from "./shifts.controller";

const permission = [ATTENDANCE_SETUP_PERMISSION];
const dateText = (date: Date) => date.toISOString().slice(0, 10);
type ApprovalPayload = { previousUpdatedAt?: string; kind: string; category: string };

export const planApprovalSelect = {
  id: true, code: true, status: true, round: true, version: true, needsAttention: true, decidedAt: true,
  steps: { select: { id: true, name: true, status: true, round: true, dueAt: true, assignees: { select: { status: true, employee: { select: { id: true, fullName: true } } } } }, orderBy: { openedAt: "asc" as const } }
} satisfies Prisma.RequestSelect;

@Injectable()
export class ShiftPlanApprovalService implements OnModuleInit, RequestTypeHandler<ApprovalPayload> {
  readonly type = "shift_assignment_plan" as const;
  readonly internalOnly = true;
  readonly rejectWithoutReason = true;
  readonly allowSelfApproval = true;

  constructor(private readonly prisma: PrismaService, private readonly registry: RequestTypeRegistry,
    private readonly engine: ApprovalEngineService, private readonly scopes: DataScopeService,
    private readonly audit: AuditService, private readonly recalc: AttendanceRecalcService) {}

  onModuleInit() { this.registry.register(this); }

  async prepare(): Promise<never> {
    throw new ForbiddenException("Tạo phiếu từ mục Phân ca làm việc.");
  }

  conditionFields() {
    return [
      { key: "plan_kind", label: "Kiểu phân ca", kind: "text" as const },
      { key: "shift_category", label: "Loại ca", kind: "text" as const }
    ];
  }

  conditionRecord(request: Request) {
    const payload = request.payload as ApprovalPayload;
    return { plan_kind: payload.kind, shift_category: payload.category };
  }

  async requiresApproval(tx: Prisma.TransactionClient) {
    return Boolean(await tx.approvalWorkflowDefinition.findFirst({
      where: { objectType: this.type, status: "active", subObject: "all" }, select: { id: true }
    }));
  }

  async start(tx: Prisma.TransactionClient, plan: ShiftAssignmentPlan, user: AuthenticatedUser, previousUpdatedAt?: Date) {
    const actor = this.actor(user);
    if (!actor.employeeId) throw new ForbiddenException("Gắn tài khoản với hồ sơ nhân sự trước khi trình duyệt.");
    const [sequence] = await tx.$queryRaw<{ value: bigint }[]>`SELECT nextval('request_code_seq') AS value`;
    const config = plan.config as unknown as PlanConfig;
    const request = await tx.request.create({
      data: {
        type: this.type, title: plan.title, requesterId: actor.employeeId,
        code: `PCA-${plan.createdAt.getUTCFullYear()}-${String(sequence.value).padStart(6, "0")}`,
        fromDate: plan.from, toDate: plan.to,
        payload: { kind: config.kind, category: config.category, ...(previousUpdatedAt ? { previousUpdatedAt: previousUpdatedAt.toISOString() } : {}) }
      }
    });
    await tx.shiftPlanApprovalLink.create({ data: { planId: plan.id, requestId: request.id } });
    await tx.approvalAction.create({ data: { requestId: request.id, actorId: actor.employeeId, action: "create" } });
    return this.engine.submit(tx, request, actor);
  }

  // The person is on the open step: decide it. Used after approving a withdrawn slip sends it again.
  async approveOpenStep(user: AuthenticatedUser, requestId: string, note: string) {
    const actor = this.actor(user);
    const step = await this.prisma.approvalStep.findFirst({
      where: { requestId, status: "active", assignees: { some: { employeeId: actor.employeeId, status: "pending" } } }, select: { id: true, request: { select: { version: true } } }
    });
    if (step) await this.engine.decide(step.id, actor, "approve", note || undefined, step.request.version);
  }

  dispatch(notices: Notice[], user: AuthenticatedUser) {
    return this.engine.dispatch(notices, this.actor(user));
  }

  private actor(user: AuthenticatedUser) {
    return { employeeId: user.account?.employeeId ?? "", accountId: user.account?.id, session: user };
  }

  private async readablePlan(requestId: string, user: AuthenticatedUser) {
    const account = user.account;
    if (!account || (account.adminRole !== "system_admin" && !account.effectivePermissionKeys.includes(ATTENDANCE_SETUP_PERMISSION))) return null;
    const [plan, scope] = await Promise.all([
      this.prisma.shiftPlanApprovalLink.findUnique({ where: { requestId }, include: { plan: true } }).then((link) => link?.plan),
      this.scopes.resolve(user, permission)
    ]);
    return plan && planScopeContains(scope, plan.scope as unknown as ResolvedScope) ? plan : null;
  }

  async present(request: Request, user: AuthenticatedUser) {
    const plan = await this.readablePlan(request.id, user);
    return { payload: plan ? { shiftPlanId: plan.id, ...this.conditionRecord(request) } : {}, canDecide: Boolean(plan), canCancel: Boolean(plan && request.status !== "approved") };
  }

  async authorizeDecision(request: Request, context: HandlerContext) {
    if (!context.actorSession || !(await this.readablePlan(request.id, context.actorSession))) {
      throw new ForbiddenException("Cần quyền phân ca trong toàn bộ phạm vi phiếu và là người duyệt được giao.");
    }
  }

  async onSubmitted(request: Request, { tx }: HandlerContext) {
    if (request.usedDefaultWorkflow) throw new ConflictException("Quy trình duyệt phân ca đã tạm dừng. Kiểm tra cấu hình trước khi gửi lại.");
    const link = await tx.shiftPlanApprovalLink.findUnique({ where: { requestId: request.id }, select: { plan: { select: { active: true } } } });
    const plan = link?.plan;
    if (!plan || plan.active) throw new ConflictException("Phiếu phân ca đã được áp dụng hoặc không còn tồn tại.");
  }

  async onApproved(request: Request, context: HandlerContext) {
    const { tx } = context;
    const { plan } = await tx.shiftPlanApprovalLink.findUniqueOrThrow({ where: { requestId: request.id }, include: { plan: true } });
    const previous = plan.supersedesId ? await tx.shiftAssignmentPlan.findUnique({ where: { id: plan.supersedesId } }) : null;
    const payload = request.payload as ApprovalPayload;
    if (plan.supersedesId && (!previous?.active || previous.updatedAt.toISOString() !== payload.previousUpdatedAt)) {
      throw new ConflictException("Lịch hiện hành đã thay đổi. Hãy kiểm tra và trình duyệt phiếu mới.");
    }
    await this.assertOpen(tx, plan, previous);

    const config = plan.config as unknown as PlanConfig;
    const shiftIds = [...new Set(config.rows.flatMap(({ slots }) => Object.values(slots).flat()).filter((id) => !["off", "cancel", "auto"].includes(id)))];
    if (shiftIds.length !== await tx.shift.count({ where: { id: { in: shiftIds }, status: "active" } })) {
      throw new BadRequestException("Phiếu có ca đã ngừng hoạt động. Kiểm tra và trình duyệt phiếu mới.");
    }
    if (previous) {
      const changed = await tx.shiftAssignmentPlan.updateMany({ where: { id: previous.id, active: true, updatedAt: previous.updatedAt }, data: { active: false, updatedAt: previous.updatedAt } });
      if (!changed.count) throw new ConflictException("Lịch hiện hành vừa thay đổi. Tải lại phiếu.");
    }
    await tx.shiftAssignmentPlan.update({ where: { id: plan.id }, data: { active: true, withdrawnAt: null } });
    await tx.auditLog.create({ data: {
      ...this.audit.contextFields(), actorId: context.actorId ?? null, action: "shift_plan.approve", entityType: "ShiftAssignmentPlan", entityId: plan.id,
      afterValue: { approvalRequestId: request.id, previousPlanId: previous?.id ?? null }
    } });
    context.defer?.("shift_plan.recalculate", () => this.recalculate(plan, previous, context.actorId));
  }

  // Like Trial, for approved and rejected slips alike: the slip goes back to waiting and its workflow
  // starts over. Without a workflow that stops at a person it stays withdrawn until someone edits it;
  // otherwise it would be approved again at once.
  async withdraw(user: AuthenticatedUser, id: string, updatedAt: Date, reason: string) {
    const scope = await this.scopes.resolve(user, permission);
    const actor = this.actor(user);
    const result = await this.prisma.$transaction(async (tx) => {
      const plan = await tx.shiftAssignmentPlan.findUnique({ where: { id }, include: { approvalLink: { include: { request: true } } } });
      if (!plan || !planScopeContains(scope, plan.scope as unknown as ResolvedScope)) throw new ForbiddenException("Bạn không có quyền hoàn duyệt phiếu này.");
      if ((plan.config as { sourceRequestId?: string } | null)?.sourceRequestId) throw new ConflictException("Lịch này thuộc đơn đăng ký ca. Hãy hoàn duyệt đơn.");
      const request = plan.approvalLink?.request;
      const applied = plan.active;
      if ((!applied && request?.status !== "rejected") || plan.updatedAt.getTime() !== updatedAt.getTime()) throw new ConflictException("Phiếu đã thay đổi. Hãy tải lại trang.");
      if (applied && request && request.status !== "approved") throw new ConflictException("Chỉ hoàn duyệt được phiếu đã duyệt hoặc không duyệt.");
      if (request && user.account?.adminRole !== "system_admin") {
        const decision = await tx.approvalAssignee.findFirst({
          where: { employeeId: actor.employeeId, status: applied ? "approved" : "rejected", step: { requestId: request.id, round: request.round } }
        });
        if (!decision) throw new ForbiddenException(`Chỉ quản trị hệ thống hoặc người đã ${applied ? "duyệt" : "từ chối"} phiếu trong vòng hiện tại được hoàn duyệt.`);
      }
      const previous = plan.supersedesId ? await tx.shiftAssignmentPlan.findUnique({ where: { id: plan.supersedesId } }) : null;
      if (applied) {
        const pending = await tx.shiftAssignmentPlan.findFirst({
          where: { supersedesId: plan.id, approvalLink: { request: { status: { in: ["draft", "pending", "returned"] } } } },
          select: { id: true }
        });
        if (pending) throw new ConflictException("Hãy xử lý bản sửa đang trình duyệt trước khi hoàn duyệt.");
        if (previous && (previous.active || !planScopeContains(scope, previous.scope as unknown as ResolvedScope))) {
          throw new ConflictException("Không thể khôi phục phiên bản lịch trước trong phạm vi hiện tại.");
        }
        await this.assertOpen(tx, plan, previous);
      } else if (plan.supersedesId && !previous?.active) {
        throw new ConflictException("Lịch hiện hành đã thay đổi. Hãy nhân bản thành phiếu mới.");
      }

      const waits = Boolean(request) && await this.engine.waitsForApproval(tx, request!);
      const changed = await tx.shiftAssignmentPlan.updateMany({
        where: { id, active: applied, updatedAt },
        data: { active: false, withdrawnAt: waits ? null : new Date() }
      });
      if (!changed.count) throw new ConflictException("Phiếu đã thay đổi. Hãy tải lại trang.");
      if (applied && previous) {
        await tx.shiftAssignmentPlan.update({ where: { id: previous.id }, data: { active: true, updatedAt: previous.updatedAt } });
        await tx.auditLog.create({ data: {
          ...this.audit.contextFields(), actorId: actor.employeeId || null, action: "shift_plan.restore", entityType: "ShiftAssignmentPlan", entityId: previous.id,
          afterValue: { withdrawnPlanId: plan.id, ...(reason ? { reason } : {}) }
        } });
      }
      await tx.auditLog.create({ data: {
        ...this.audit.contextFields(), actorId: actor.employeeId || null, action: "shift_plan.withdraw", entityType: "ShiftAssignmentPlan", entityId: id,
        afterValue: { approvalRequestId: request?.id ?? null, withdrawnFrom: applied ? "approved" : "rejected", restoredPlanId: applied ? previous?.id ?? null : null, ...(reason ? { reason } : {}) }
      } });
      if (request) await this.engine.reopen(tx, request.id, actor, reason || "Hoàn duyệt phiếu phân ca");
      const notices = request && waits ? await this.send(tx, plan, request.id, user, previous?.updatedAt) : [];
      return { plan, previous, applied, notices };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (result.applied) await this.recalculate(result.plan, result.previous, actor.employeeId || undefined);
    await this.dispatch(result.notices, user);
    return { id, active: false };
  }

  // A waiting slip was edited: its workflow starts over with what the slip holds now.
  async restart(tx: Prisma.TransactionClient, plan: ShiftAssignmentPlan, requestId: string, user: AuthenticatedUser, reason: string, previousUpdatedAt?: Date) {
    await this.engine.reopen(tx, requestId, this.actor(user), reason);
    return this.resubmit(tx, plan, requestId, user, previousUpdatedAt);
  }

  // AT-58: xóa phiếu chưa duyệt thì đóng luôn quy trình đang mở của phiếu đó.
  async cancelForDelete(user: AuthenticatedUser, requestId: string, title: string) {
    const actor = this.actor(user);
    if (!actor.employeeId) throw new ForbiddenException("Gắn tài khoản với hồ sơ nhân sự trước khi xóa phiếu.");
    await this.engine.cancel(requestId, actor, `Xóa phiếu phân ca "${title}"`, true);
  }

  async resubmit(tx: Prisma.TransactionClient, plan: ShiftAssignmentPlan, requestId: string, user: AuthenticatedUser, previousUpdatedAt?: Date) {
    if (!this.actor(user).employeeId) throw new ForbiddenException("Gắn tài khoản với hồ sơ nhân sự trước khi trình duyệt.");
    return this.send(tx, plan, requestId, user, previousUpdatedAt);
  }

  private async send(tx: Prisma.TransactionClient, plan: ShiftAssignmentPlan, requestId: string, user: AuthenticatedUser, previousUpdatedAt?: Date) {
    const config = plan.config as unknown as PlanConfig;
    const request = await tx.request.update({
      where: { id: requestId, status: { in: ["draft", "returned"] } },
      data: { title: plan.title, fromDate: plan.from, toDate: plan.to, payload: {
        kind: config.kind, category: config.category, ...(previousUpdatedAt ? { previousUpdatedAt: previousUpdatedAt.toISOString() } : {})
      } }
    });
    return this.engine.submit(tx, request, this.actor(user));
  }

  private affectedRange(plan: ShiftAssignmentPlan, previous: ShiftAssignmentPlan | null) {
    const from = previous && previous.from < plan.from ? previous.from : plan.from;
    const to = previous && (!previous.to || !plan.to) ? null : previous?.to && plan.to && previous.to > plan.to ? previous.to : plan.to;
    return { from, to };
  }

  private async assertOpen(tx: Prisma.TransactionClient, plan: ShiftAssignmentPlan, previous: ShiftAssignmentPlan | null) {
    const { from, to } = this.affectedRange(plan, previous);
    const locked = await tx.attendancePeriod.findFirst({
      where: { status: "locked", month: { gte: dateText(from).slice(0, 7), ...(to ? { lte: dateText(to).slice(0, 7) } : {}) } }
    });
    if (locked) throw new BadRequestException(`Kỳ công ${locked.month} đã chốt. Không thể thay đổi lịch của phiếu.`);
  }

  private async recalculate(plan: ShiftAssignmentPlan, previous: ShiftAssignmentPlan | null, actorId?: string) {
    const { from, to } = this.affectedRange(plan, previous);
    const policy = await this.prisma.attendancePolicy.findUnique({ where: { id: "default" }, select: { timezone: true } });
    const start = dateText(from);
    const end = to ? dateText(to) : localDate(Date.now(), policy?.timezone ?? "Asia/Ho_Chi_Minh");
    if (end < start) return;
    const scopes = (previous ? [plan, previous] : [plan]).map((item) => {
      const config = item.config as unknown as PlanConfig;
      const scope = this.scopes.employeeWhere(item.scope as unknown as ResolvedScope);
      return config.kind === "groups" ? scope : { AND: [scope, { id: { in: config.rows.flatMap(({ employeeIds }) => employeeIds) } }] };
    });
    const people = await this.prisma.employee.findMany({ where: { OR: scopes }, select: { id: true } });
    if (people.length) await this.recalc.request({ from: start, to: end, employeeIds: people.map(({ id }) => id), reason: "schedule", requestedById: actorId });
  }

  async onCancelledAfterApproval(): Promise<never> {
    throw new ConflictException("Hãy cập nhật lịch bằng phiếu phân ca mới.");
  }
}
