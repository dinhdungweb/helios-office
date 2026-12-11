import { BadRequestException, ConflictException, ForbiddenException, Injectable, OnModuleInit } from "@nestjs/common";
import type { Prisma, Request, ShiftAssignmentPlan } from "@prisma/client";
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
  id: true, code: true, status: true, round: true, needsAttention: true,
  steps: { select: { name: true, status: true, round: true }, orderBy: { openedAt: "asc" as const } }
} satisfies Prisma.RequestSelect;

@Injectable()
export class ShiftPlanApprovalService implements OnModuleInit, RequestTypeHandler<ApprovalPayload> {
  readonly type = "shift_assignment_plan" as const;
  readonly internalOnly = true;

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
    await tx.shiftAssignmentPlan.update({ where: { id: plan.id }, data: { approvalRequestId: request.id } });
    await tx.approvalAction.create({ data: { requestId: request.id, actorId: actor.employeeId, action: "create" } });
    return this.engine.submit(tx, request, actor);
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
      this.prisma.shiftAssignmentPlan.findUnique({ where: { approvalRequestId: requestId } }),
      this.scopes.resolve(user, permission)
    ]);
    return plan && planScopeContains(scope, plan.scope as unknown as ResolvedScope) ? plan : null;
  }

  async present(request: Request, user: AuthenticatedUser) {
    const plan = await this.readablePlan(request.id, user);
    return { payload: plan ? { shiftPlanId: plan.id, ...this.conditionRecord(request) } : {}, canDecide: Boolean(plan && request.requesterId !== user.account?.employeeId), canCancel: Boolean(plan && request.status !== "approved") };
  }

  async authorizeDecision(request: Request, context: HandlerContext) {
    if (!context.actorSession || context.actorId === request.requesterId || !(await this.readablePlan(request.id, context.actorSession))) {
      throw new ForbiddenException("Cần quyền phân ca trong toàn bộ phạm vi phiếu và là người duyệt được giao.");
    }
  }

  async onSubmitted(request: Request, { tx }: HandlerContext) {
    if (request.usedDefaultWorkflow) throw new ConflictException("Quy trình duyệt phân ca đã tạm dừng. Kiểm tra cấu hình trước khi gửi lại.");
    const plan = await tx.shiftAssignmentPlan.findUnique({ where: { approvalRequestId: request.id }, select: { active: true } });
    if (!plan || plan.active) throw new ConflictException("Phiếu phân ca đã được áp dụng hoặc không còn tồn tại.");
  }

  async onApproved(request: Request, context: HandlerContext) {
    const { tx } = context;
    const plan = await tx.shiftAssignmentPlan.findUniqueOrThrow({ where: { approvalRequestId: request.id } });
    const previous = plan.supersedesId ? await tx.shiftAssignmentPlan.findUnique({ where: { id: plan.supersedesId } }) : null;
    const payload = request.payload as ApprovalPayload;
    if (plan.supersedesId && (!previous?.active || previous.updatedAt.toISOString() !== payload.previousUpdatedAt)) {
      throw new ConflictException("Lịch hiện hành đã thay đổi. Hãy kiểm tra và trình duyệt phiếu mới.");
    }
    const from = previous && previous.from < plan.from ? previous.from : plan.from;
    const to = previous && (!previous.to || !plan.to) ? null : previous?.to && plan.to && previous.to > plan.to ? previous.to : plan.to;
    const locked = await tx.attendancePeriod.findFirst({
      where: { status: "locked", month: { gte: dateText(from).slice(0, 7), ...(to ? { lte: dateText(to).slice(0, 7) } : {}) } }
    });
    if (locked) throw new BadRequestException(`Kỳ công ${locked.month} đã chốt. Không thể áp dụng phiếu.`);

    const config = plan.config as unknown as PlanConfig;
    const shiftIds = [...new Set(config.rows.flatMap(({ slots }) => Object.values(slots).flat()).filter((id) => !["off", "cancel", "auto"].includes(id)))];
    if (shiftIds.length !== await tx.shift.count({ where: { id: { in: shiftIds }, status: "active" } })) {
      throw new BadRequestException("Phiếu có ca đã ngừng hoạt động. Kiểm tra và trình duyệt phiếu mới.");
    }
    if (previous) {
      const changed = await tx.shiftAssignmentPlan.updateMany({ where: { id: previous.id, active: true, updatedAt: previous.updatedAt }, data: { active: false } });
      if (!changed.count) throw new ConflictException("Lịch hiện hành vừa thay đổi. Tải lại phiếu.");
    }
    await tx.shiftAssignmentPlan.update({ where: { id: plan.id }, data: { active: true } });
    await tx.auditLog.create({ data: {
      ...this.audit.contextFields(), actorId: context.actorId ?? null, action: "shift_plan.approve", entityType: "ShiftAssignmentPlan", entityId: plan.id,
      afterValue: { approvalRequestId: request.id, previousPlanId: previous?.id ?? null }
    } });
    context.defer?.("shift_plan.recalculate", async () => {
      const policy = await this.prisma.attendancePolicy.findUnique({ where: { id: "default" }, select: { timezone: true } });
      const today = localDate(Date.now(), policy?.timezone ?? "Asia/Ho_Chi_Minh");
      const start = dateText(from);
      const end = to ? dateText(to) : today;
      if (end < start) return;
      const scopes = [plan, ...(previous ? [previous] : [])].map((item) => {
        const planConfig = item.config as unknown as PlanConfig;
        const scope = this.scopes.employeeWhere(item.scope as unknown as ResolvedScope);
        return planConfig.kind === "groups" ? scope : { id: { in: planConfig.rows.flatMap(({ employeeIds }) => employeeIds) } };
      });
      const people = await this.prisma.employee.findMany({ where: { OR: scopes }, select: { id: true } });
      if (people.length) await this.recalc.request({ from: start, to: end, employeeIds: people.map(({ id }) => id), reason: "schedule", requestedById: context.actorId });
    });
  }

  async onCancelledAfterApproval(): Promise<never> {
    throw new ConflictException("Hãy cập nhật lịch bằng phiếu phân ca mới.");
  }
}
