import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException, Optional } from "@nestjs/common";
import { Prisma, type ApprovalAssigneeStatus, type ApprovalStepStatus, type ApprovalWorkflowVersion, type Request } from "@prisma/client";
import { AuditService } from "../../../common/audit/audit.service";
import { PrismaService } from "../../../common/prisma/prisma.service";
import { NotificationsService } from "../../notifications/notifications.service";
import type { AuthenticatedUser } from "../../auth/auth.types";
import { ApprovalOrgService } from "./approval-org.service";
import { resolveApprovers, resolveAudience, type OrgChart, type ResolveResult } from "./approvers";
import { sanitizeRichText } from "../../../common/html/sanitize-html";
import { defaultFlow, parseFlow, sanitizeFlow, splitAudience, type FlowDefinition, type FlowNode } from "./flow";
import { RequestTypeRegistry, REQUEST_TYPE_LABEL, REQUEST_WORKFLOW_OBJECT, isRequestType, isRequestWorkflowType, type HandlerContext } from "./request-types";
import { pickRequestWorkflow, runFrom } from "./runner";
import { WorkflowEmailService } from "./workflow-email.service";
import { shiftConsentEmployee, shiftConsentNode, withShiftConsent } from "./shift-consent";
import { awaitingFirstReview, isCalendarRequest } from "./attendance-revision";

type Tx = Prisma.TransactionClient;

export type EngineActor = { employeeId: string; accountId?: string; session?: AuthenticatedUser };

// The engine acting on its own (overdue actions, delegations taking effect): no employee behind it.
export const SYSTEM_ACTOR: EngineActor = { employeeId: "" };
const actorIdOf = (actor: EngineActor) => actor.employeeId || null;

// A notification to send after commit, or (with `run`) deferred work a handler asked for.
export type Notice = { event: string; employeeIds: string[]; title: string; body?: string; link?: string; requestId: string; run?: () => Promise<unknown> };

export type Decision = "approve" | "reject" | "return";

type LastApproval = { approverId: string; at: Date } | null;

const DECISION_STATUS: Record<Decision, ApprovalAssigneeStatus> = { approve: "approved", reject: "rejected", return: "returned" };

export function requestLink(requestId: string) {
  return `/user/requests/detail?id=${requestId}`;
}

function flowOf(version: Pick<ApprovalWorkflowVersion, "flowDefinition"> | null | undefined, request: Request): FlowDefinition {
  return withShiftConsent(version ? parseFlow(version.flowDefinition) : defaultFlow(), request);
}

export function canMakeFinalDecision(request: Pick<Request, "status" | "type" | "requesterId" | "supremeApproverIds">, employeeId: string | null) {
  return Boolean(employeeId && request.status === "pending" && isRequestWorkflowType(request.type) &&
    request.requesterId !== employeeId && request.supremeApproverIds?.includes(employeeId));
}



function plainText(html: string) {
  return html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

function deadline(node: FlowNode, from: Date): Date | null {
  const config = node.approvalConfig;
  const minutes = Number(config?.deadlineDays || 0) * 1440 + Number(config?.deadlineHours || 0) * 60 + Number(config?.deadlineMinutes || 0);
  return Number.isFinite(minutes) && minutes > 0 ? new Date(from.getTime() + minutes * 60_000) : null;
}

function json(value: unknown) {
  return JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
}

// Runs requests through their workflow version and records every step and action
// (docs/design/approval-engine.md §5). Writes happen in one transaction per user action;
// notifications go out after it commits.
@Injectable()
export class ApprovalEngineService {
  private readonly logger = new Logger(ApprovalEngineService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly registry: RequestTypeRegistry,
    private readonly org: ApprovalOrgService,
    // AP-26: real emails for email nodes (absent in unit tests that do not need them).
    @Optional() private readonly workflowEmail?: WorkflowEmailService
  ) {}

  // §5.1 + §5.3. Called inside the caller's transaction (create-and-submit is one unit).
  async submit(tx: Tx, request: Request, actor: EngineActor): Promise<Notice[]> {
    if (request.status !== "draft" && request.status !== "returned") {
      throw new ConflictException("Chỉ gửi được đơn nháp hoặc đơn bị trả lại.");
    }
    const { picked, version } = await this.workflowFor(tx, request);
    const settings = (version?.settings ?? {}) as { followerId?: string | null; supremeApprovers?: string[] };
    const selectors = isRequestWorkflowType(request.type) && Array.isArray(settings.supremeApprovers) ? settings.supremeApprovers : [];
    const supremeApproverIds = selectors.length
      ? resolveAudience(await this.org.orgChart(tx), selectors.join(","), request.requesterId)
        .map(({ employeeId }) => employeeId)
        .filter((employeeId) => employeeId !== request.requesterId)
      : [];

    const round = request.round + 1;
    const submitted = await this.transition(tx, request, {
      status: "pending",
      round,
      submittedAt: new Date(),
      decidedAt: null,
      workflowVersionId: version?.id ?? null,
      supremeApproverIds,
      usedDefaultWorkflow: !version,
      needsAttention: false
    });
    await tx.approvalAction.create({
      data: {
        requestId: request.id,
        actorId: actorIdOf(actor),
        action: round > 1 ? "resubmit" : "submit",
        data: { workflowId: picked?.id ?? null, version: version?.version ?? null, defaultWorkflow: !version }
      }
    });

    await this.addFollowers(tx, request.id, splitAudience(settings.followerId), "workflow");
    const deferred: Notice[] = [];
    await this.registry.get(request.type)?.onSubmitted?.(submitted, this.context(tx, submitted, actor, deferred));
    await this.writeAudit(tx, round > 1 ? "request.resubmit" : "request.submit", submitted, actor);

    return [...deferred, ...(await this.advance(tx, submitted, flowOf(version, submitted), "start", actor, null))];
  }

  private async workflowFor(tx: Tx, request: Request) {
    const workflows = await tx.approvalWorkflowDefinition.findMany({
      where: { status: "active", objectType: isRequestWorkflowType(request.type) ? { in: [request.type, REQUEST_WORKFLOW_OBJECT] } : request.type },
      select: { id: true, objectType: true, subObject: true, requestTypes: true, status: true, updatedAt: true, currentVersion: true }
    });
    const picked = pickRequestWorkflow(workflows, request.type, request.subType);
    const version = picked
      ? await tx.approvalWorkflowVersion.findUnique({ where: { workflowId_version: { workflowId: picked.id, version: picked.currentVersion } } })
      : null;
    return { picked, version };
  }

  // Whether submitting now would stop at a person; a workflow without approval steps approves at once.
  async waitsForApproval(tx: Tx, request: Request) {
    const { version } = await this.workflowFor(tx, request);
    if (!version) return false;
    return (await this.walkAfter(tx, request, flowOf(version, request), "start", null)).result.outcome.kind === "step";
  }

  async finalDecision(requestId: string, actor: EngineActor, decision: "approve" | "reject", expectedVersion: number, reason?: string, approvalInput?: unknown) {
    const result = await this.prisma.$transaction(async (tx) => {
      const request = await this.requestOf(tx, requestId);
      if (!request.supremeApproverIds?.includes(actor.employeeId) || request.requesterId === actor.employeeId ||
        !isRequestWorkflowType(request.type)) throw new ForbiddenException("Bạn không có quyền duyệt toàn đơn này.");
      if (expectedVersion !== request.version || request.status !== "pending") throw this.staleError();

      const handler = this.registry.get(request.type);
      const notices: Notice[] = [];
      await handler?.authorizeDecision?.(request, this.context(tx, request, actor, notices));
      const note = reason?.trim() || null;
      const approved = decision === "approve";
      if (!approved && approvalInput !== undefined) throw new BadRequestException("Chỉ chọn kiểu ghi nhận khi duyệt đơn.");
      if (!approved && !note) throw new BadRequestException("Hãy nhập lý do từ chối.");
      if (approved) await this.assertPeriodsOpen(tx, handler?.affectedDates?.(request) ?? []);

      const openSteps = await tx.approvalStep.findMany({ where: { requestId, status: "active" }, select: { id: true } });
      const payload = approved ? await this.reviewedPayload(tx, request, actor, approvalInput) : request.payload;
      const current = await this.transition(tx, request, {
        ...(approvalInput !== undefined ? { payload: json(payload) } : {}),
        status: approved ? "approved" : "rejected",
        decidedAt: new Date(),
        needsAttention: false
      });
      for (const step of openSteps) await this.closeStep(tx, step.id, "skipped", "superseded");

      const action = approved ? "supreme_approve" : "supreme_reject";
      const skippedStepIds = openSteps.map(({ id }) => id);
      await tx.approvalAction.create({ data: { requestId, actorId: actor.employeeId, action, reason: note, data: { skippedStepIds } } });
      await this.writeAudit(tx, `request.${action}`, current, actor, { reason: note, skippedStepIds });
      const context = this.context(tx, current, actor, notices);
      if (approved) await handler?.onApproved?.(current, context);
      else await handler?.onWithdrawn?.(current, context);

      const event = approved ? "request.approved" : "request.rejected";
      const message = approved ? "đã được duyệt" : "bị từ chối";
      notices.push(this.requesterNotice(current, event, message, note ?? undefined));
      notices.push(...await this.followerNotices(tx, current, event, message));
      return { request: current, notices };
    }).catch((error: unknown) => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") throw this.staleError();
      throw error;
    });
    await this.dispatch(result.notices, actor);
    return result.request;
  }



  // §5.7: approve / reject / return by an assignee of an open step.
  async decide(stepId: string, actor: EngineActor, decision: Decision, reason?: string, expectedVersion?: number, approvalInput?: unknown) {
    let requestId = "";
    const notices = await this.prisma.$transaction(async (tx) => {
      const step = await tx.approvalStep.findUnique({
        where: { id: stepId },
        include: { assignees: true, request: { include: { workflowVersion: true } } }
      });
      if (!step) throw new NotFoundException("Không tìm thấy bước duyệt.");
      const { workflowVersion, ...request } = step.request;
      requestId = request.id;
      const assignee = step.assignees.find((item) => item.employeeId === actor.employeeId);
      if (!assignee || assignee.status === "forwarded") throw new ForbiddenException("Bạn không phải người duyệt bước này.");
      if (expectedVersion !== undefined && expectedVersion !== request.version) throw this.staleError();
      if (request.status !== "pending" || step.status !== "active") throw this.staleError();

      if (assignee.status !== "pending") throw this.staleError();
      if (approvalInput !== undefined && (decision !== "approve" || expectedVersion === undefined)) throw new BadRequestException("Kiểu ghi nhận cần quyết định duyệt và phiên bản đơn đã xem.");
      const handler = this.registry.get(request.type);
      await handler?.authorizeDecision?.(request, this.context(tx, request, actor, []));
      const note = reason?.trim() || null;
      if (decision !== "approve" && !note && !(decision === "reject" && handler?.rejectWithoutReason)) throw new BadRequestException(decision === "reject" ? "Hãy nhập lý do từ chối." : "Hãy nhập lý do trả lại.");

      const flow = flowOf(workflowVersion, request);
      const node = flow.nodes.find((item) => item.id === step.nodeId);
      if (decision === "return" && node?.approvalConfig?.allowReturn === false) {
        throw new BadRequestException("Bước duyệt này không cho phép trả lại.");
      }

      const now = new Date();
      const claimed = await tx.approvalAssignee.updateMany({
        where: { id: assignee.id, status: "pending" },
        data: { status: DECISION_STATUS[decision], actedAt: now }
      });
      if (claimed.count === 0) throw this.staleError();
      await tx.approvalAction.create({
        data: {
          requestId: request.id,
          stepId,
          actorId: actor.employeeId,
          action: decision,
          reason: note,
          data: assignee.onBehalfOfId ? { onBehalfOfId: assignee.onBehalfOfId } : undefined
        }
      });

      const current = await this.transition(tx, request, {});
      await this.writeAudit(tx, `request.${decision}`, current, actor, { stepId, reason: note });

      if (decision === "approve") {
        // AP-22: a delegate's approval stands for the person they replace, and the other way round,
        // so an "everyone approves" step does not wait for both of them.
        const principal = assignee.onBehalfOfId ?? assignee.employeeId;
        const stand = step.assignees.filter((item) => item.id !== assignee.id && item.status === "pending" && (item.employeeId === principal || item.onBehalfOfId === principal));
        if (stand.length > 0) await tx.approvalAssignee.updateMany({ where: { id: { in: stand.map((item) => item.id) }, status: "pending" }, data: { status: "superseded", actedAt: now } });
        const covered = new Set(stand.map((item) => item.id));
        const others = step.assignees.filter((item) => item.id !== assignee.id && item.status === "pending" && !covered.has(item.id));
        if (step.mode === "all" && others.length > 0) {
          if (approvalInput !== undefined) throw new BadRequestException("Chỉ người hoàn tất duyệt đơn được đổi kiểu ghi nhận.");
          return [];
        }
        await this.closeStep(tx, stepId, "approved", "superseded");
        return this.advance(tx, current, flow, step.nodeId, actor, { approverId: actor.employeeId, at: now }, approvalInput);
      }

      await this.closeStep(tx, stepId, decision === "reject" ? "rejected" : "returned", "superseded");
      const ended = await this.transition(tx, current, decision === "reject" ? { status: "rejected", decidedAt: now } : { status: "returned" });
      const deferred: Notice[] = [];
      await this.registry.get(request.type)?.onWithdrawn?.(ended, this.context(tx, ended, actor, deferred));
      return [
        ...deferred,
        this.requesterNotice(
          ended,
          decision === "reject" ? "request.rejected" : "request.returned",
          decision === "reject" ? "bị từ chối" : "bị trả lại để bổ sung",
          note ?? undefined
        ),
        ...(await this.followerNotices(tx, ended, decision === "reject" ? "request.rejected" : "request.returned", decision === "reject" ? "bị từ chối" : "bị trả lại"))
      ];
    });

    await this.dispatch(notices, actor);
    return this.prisma.request.findUniqueOrThrow({ where: { id: requestId } });
  }

  async forward(stepId: string, actor: EngineActor, employeeId: string, expectedVersion: number, reason?: string) {
    const { request, notice } = await this.prisma.$transaction(async (tx) => {
      const step = await tx.approvalStep.findUnique({
        where: { id: stepId },
        include: { assignees: true, request: { include: { workflowVersion: true } } }
      });
      if (!step) throw new NotFoundException("Không tìm thấy bước duyệt.");
      const { workflowVersion, ...request } = step.request;
      const assignee = step.assignees.find((item) => item.employeeId === actor.employeeId);
      if (!assignee || assignee.status === "forwarded") throw new ForbiddenException("Bạn không còn quyền xử lý bước này.");
      if (request.version !== expectedVersion || request.status !== "pending" || step.status !== "active" || assignee.status !== "pending") {
        throw this.staleError();
      }
      const node = flowOf(workflowVersion, request).nodes.find((item) => item.id === step.nodeId);
      if (node?.approvalConfig?.allowForward === false) throw new ForbiddenException("Bước duyệt này không cho phép chuyển tiếp.");
      if (employeeId === actor.employeeId || employeeId === request.requesterId) {
        throw new BadRequestException("Không thể chuyển tiếp cho chính mình hoặc người tạo đơn.");
      }
      if (step.assignees.some((item) => item.employeeId === employeeId)) {
        throw new BadRequestException("Người này đã được giao ở bước hiện tại.");
      }
      const org = await this.org.orgChart(tx);
      if (!org.employees.get(employeeId)?.active) throw new BadRequestException("Người nhận cần có tài khoản đang hoạt động.");

      const now = new Date();
      const claimed = await tx.approvalAssignee.updateMany({
        where: { id: assignee.id, status: "pending" },
        data: { status: "forwarded", actedAt: now }
      });
      if (claimed.count === 0) throw this.staleError();
      const current = await this.transition(tx, request, {});
      await tx.approvalAssignee.create({
        data: { stepId, employeeId, resolvedFrom: "forward", onBehalfOfId: assignee.onBehalfOfId }
      });
      const data = { forwardedFrom: actor.employeeId, forwardedTo: employeeId };
      const note = reason?.trim() || null;
      await tx.approvalAction.create({ data: { requestId: request.id, stepId, actorId: actor.employeeId, action: "forward", reason: note, data } });
      await this.writeAudit(tx, "request.forward", current, actor, { ...data, stepId, reason: note });

      return {
        request: current,
        notice: {
          event: "approval.assigned",
          employeeIds: [employeeId],
          title: `Đơn ${request.code} được chuyển tiếp cho bạn`,
          body: note ?? request.title,
          link: requestLink(request.id),
          requestId: request.id
        }
      };
    });
    await this.dispatch([notice], actor);
    return request;
  }

  // LV-06: the requester takes a pending request back to draft while nobody acted on the current step.
  async recall(requestId: string, actor: EngineActor) {
    const { notices } = await this.prisma.$transaction(async (tx) => {
      const request = await this.requestOf(tx, requestId);
      return this.withdrawIn(tx, request, actor, "recall");
    });
    await this.dispatch(notices, actor);
    return this.prisma.request.findUniqueOrThrow({ where: { id: requestId } });
  }

  // During an edit, release the old reservation and supersede its approval tasks in
  // the same transaction as validation and resubmission. No intermediate draft is published.
  async withdrawIn(tx: Tx, request: Request, actor: EngineActor, purpose: "recall" | "edit") {
    const requestId = request.id;
    if (request.requesterId !== actor.employeeId) throw new ForbiddenException("Chỉ người tạo đơn được rút đơn.");
    if (request.status !== "pending") throw new ConflictException("Chỉ rút được đơn đang chờ duyệt.");
    const steps = await tx.approvalStep.findMany({ where: { requestId, round: request.round }, include: { assignees: true } });
    const open = steps.filter(step => step.status === "active");
    if (isCalendarRequest(request.type)) {
      if (!awaitingFirstReview(request, steps)) throw new ConflictException("Đơn đã được xử lý, không thể sửa hoặc rút đơn.");
    } else if (purpose === "edit" || open.some(step => step.assignees.some(person => person.status !== "pending"))) {
      throw new ConflictException("Đã có người xử lý bước hiện tại, không rút được đơn.");
    }
    for (const step of open) await this.closeStep(tx, step.id, "cancelled", "cancelled");
    const recalled = await this.transition(tx, request, { status: "draft" });
    const notices: Notice[] = [];
    await this.registry.get(request.type)?.onWithdrawn?.(recalled, this.context(tx, recalled, actor, notices));
    if (purpose === "recall") {
      await tx.approvalAction.create({ data: { requestId, actorId: actor.employeeId, action: "recall" } });
      await this.writeAudit(tx, "request.recall", recalled, actor);
      notices.push(...await this.followerNotices(tx, recalled, "request.recalled", "đã được rút"));
    }
    return { request: recalled, notices };
  }

  // AT-58: takes a pending, rejected or approved request back inside the caller's transaction, so it can be
  // submitted again as a new round. Decisions of the old round stay on record but no longer count.
  // No handler is called: the caller first undoes what the request changed.
  async reopen(tx: Tx, requestId: string, actor: EngineActor, reason: string): Promise<Request> {
    const request = await this.requestOf(tx, requestId);
    if (!["pending", "rejected", "approved"].includes(request.status)) throw this.staleError();
    const open = await tx.approvalStep.findMany({ where: { requestId, status: "active" }, select: { id: true } });
    for (const step of open) await this.closeStep(tx, step.id, "cancelled", "cancelled");
    const reopened = await this.transition(tx, request, { status: "returned", decidedAt: null });
    await tx.approvalAction.create({ data: { requestId, actorId: actorIdOf(actor), action: "return", reason, data: { reopenedFrom: request.status } } });
    await this.writeAudit(tx, "request.reopen", reopened, actor, { reason, reopenedFrom: request.status });
    return reopened;
  }

  // LV-06 + §4. The requester cancels a request not yet approved; someone with
  // permission.requests.manage (asManager) may also cancel an approved one, with a reason.
  async cancel(requestId: string, actor: EngineActor, reason: string | undefined, asManager: boolean) {
    const notices = await this.prisma.$transaction(async (tx) => {
      const request = await this.requestOf(tx, requestId);
      const isRequester = request.requesterId === actor.employeeId;
      const note = reason?.trim() || null;
      const handler = this.registry.get(request.type);
      const deferred: Notice[] = [];

      if (request.status === "approved") {
        if (!asManager) throw new ForbiddenException("Đơn đã duyệt chỉ HR huỷ được.");
        if (!note) throw new BadRequestException("Hãy nhập lý do huỷ đơn đã duyệt.");
        await this.assertPeriodsOpen(tx, handler?.affectedDates?.(request) ?? []);
        await handler?.onCancelledAfterApproval?.(request, this.context(tx, request, actor, deferred));
      } else if (request.status === "draft" || request.status === "returned" || request.status === "pending") {
        if (!isRequester && !asManager) throw new ForbiddenException("Bạn không huỷ được đơn này.");
        if (!asManager && request.status === "pending" && isCalendarRequest(request.type)) {
          const steps = await tx.approvalStep.findMany({ where: { requestId, round: request.round }, include: { assignees: true } });
          if (!awaitingFirstReview(request, steps)) throw new ConflictException("Đơn đã được xử lý, không thể huỷ đơn.");
        }
        const open = await tx.approvalStep.findMany({ where: { requestId, status: "active" }, select: { id: true } });
        for (const step of open) await this.closeStep(tx, step.id, "cancelled", "cancelled");
        // A returned request already released what it held when it was returned.
        if (request.status === "pending") await handler?.onWithdrawn?.(request, this.context(tx, request, actor, deferred));
      } else {
        throw new ConflictException("Đơn đã kết thúc, không huỷ được.");
      }

      const cancelled = await this.transition(tx, request, { status: "cancelled", cancelReason: note, decidedAt: new Date() });
      if (request.status !== "approved") {
        await handler?.onCancelledBeforeApproval?.(cancelled, this.context(tx, cancelled, actor, deferred));
      }
      await tx.approvalAction.create({ data: { requestId, actorId: actor.employeeId, action: "cancel", reason: note } });
      await this.writeAudit(tx, "request.cancel", cancelled, actor, { reason: note, asManager });
      return [
        ...deferred,
        ...(!isRequester ? [this.requesterNotice(cancelled, "request.cancelled", "đã bị huỷ", note ?? undefined)] : []),
        ...(await this.followerNotices(tx, cancelled, "request.cancelled", "đã bị huỷ"))
      ];
    });
    await this.dispatch(notices, actor);
    return this.prisma.request.findUniqueOrThrow({ where: { id: requestId } });
  }

  // AP-21: the overdue action of a step, taken by the system. Returns false when the step was
  // already handled, closed or decided by someone in the meantime.
  // `always`: the request itself is over (LV-40), so a step the deadline already dealt with, or one
  // waiting for a colleague's consent, ends too.
  async systemDecide(stepId: string, decision: "approve" | "reject", reason: string, always = false): Promise<boolean> {
    const notices = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.approvalStep.updateMany({ where: { id: stepId, status: "active", ...(always ? {} : { overdueHandledAt: null }) }, data: { overdueHandledAt: new Date() } });
      if (claimed.count === 0) return null;
      const step = await tx.approvalStep.findUniqueOrThrow({ where: { id: stepId }, include: { request: { include: { workflowVersion: true } } } });
      const { workflowVersion, ...request } = step.request;
      if (request.status !== "pending") return null;
      if (!always && shiftConsentEmployee(request) && step.nodeId === shiftConsentNode(request.id)) return null;

      const now = new Date();
      await tx.approvalAction.create({ data: { requestId: request.id, stepId, actorType: "system", action: decision === "approve" ? "auto_approve" : "auto_reject", reason } });
      const current = await this.transition(tx, request, {});
      await this.writeAudit(tx, decision === "approve" ? "request.auto_approve" : "request.auto_reject", current, SYSTEM_ACTOR, { stepId, reason });

      if (decision === "approve") {
        await this.closeStep(tx, stepId, "approved", "superseded");
        return this.advance(tx, current, flowOf(workflowVersion, current), step.nodeId, SYSTEM_ACTOR, null);
      }
      await this.closeStep(tx, stepId, "rejected", "superseded");
      const ended = await this.transition(tx, current, { status: "rejected", decidedAt: now });
      const deferred: Notice[] = [];
      await this.registry.get(request.type)?.onWithdrawn?.(ended, this.context(tx, ended, SYSTEM_ACTOR, deferred));
      return [...deferred, this.requesterNotice(ended, "request.rejected", "bị từ chối", reason), ...(await this.followerNotices(tx, ended, "request.rejected", "bị từ chối"))];
    });
    if (notices === null) return false;
    await this.dispatch(notices);
    return true;
  }

  affectedDates(request: Request) {
    return this.registry.get(request.type)?.affectedDates?.(request) ?? [];
  }

  // Adds people to an open step (delegation taking effect AU-21 / AP-22, overdue substitute AP-21).
  // People already on the step and the requester are left out. Returns the employee ids added.
  async addAssignees(
    tx: Tx,
    step: { id: string; requestId: string },
    people: Array<{ employeeId: string; resolvedFrom: string; onBehalfOfId?: string | null }>,
    action: string,
    reason: string
  ): Promise<{ added: string[]; notices: Notice[] }> {
    const request = await tx.request.findUniqueOrThrow({ where: { id: step.requestId } });
    const present = new Set((await tx.approvalAssignee.findMany({ where: { stepId: step.id }, select: { employeeId: true } })).map((item) => item.employeeId));
    const fresh = people.filter((item, index) => item.employeeId && item.employeeId !== request.requesterId && !present.has(item.employeeId) && people.findIndex((other) => other.employeeId === item.employeeId) === index);
    if (fresh.length === 0) return { added: [], notices: [] };
    await tx.approvalAssignee.createMany({
      data: fresh.map((item) => ({ stepId: step.id, employeeId: item.employeeId, resolvedFrom: item.resolvedFrom, onBehalfOfId: item.onBehalfOfId ?? null })),
      skipDuplicates: true
    });
    await tx.approvalAction.create({ data: { requestId: request.id, stepId: step.id, actorType: "system", action, reason, data: { employeeIds: fresh.map((item) => item.employeeId) } } });
    const added = fresh.map((item) => item.employeeId);
    return {
      added,
      notices: [{ event: "approval.assigned", employeeIds: added, title: `${this.label(request)} ${request.code} cần bạn duyệt`, body: reason, link: requestLink(request.id), requestId: request.id }]
    };
  }

  // Resolves an audience value of the diagram (employee:…, department:…) to employee ids.
  async audienceOf(tx: Tx, value: string | undefined, requesterId: string) {
    if (!value) return [];
    const org = await this.org.orgChart(tx);
    return splitAudience(value).flatMap((item) => resolveAudience(org, item, requesterId).map((person) => person.employeeId));
  }

  async dispatch(notices: Notice[], actor?: EngineActor) {
    for (const notice of notices) {
      if (notice.run) {
        try {
          await notice.run();
        } catch (error) {
          this.logger.error(`Follow-up "${notice.title}" failed for request ${notice.requestId}`, error as Error);
        }
        continue;
      }
      if (notice.employeeIds.length === 0) continue;
      try {
        await this.notifications.notify({
          event: notice.event,
          recipients: { employeeIds: [...new Set(notice.employeeIds)] },
          title: notice.title,
          body: notice.body,
          link: notice.link,
          data: { requestId: notice.requestId },
          actorAccountId: actor?.accountId
        });
      } catch (error) {
        // The request is already saved; a failed notification must not undo it.
        this.logger.error(`Could not notify ${notice.event} for request ${notice.requestId}`, error as Error);
      }
    }
  }

  // Walks the diagram after `fromNodeId` and records what it reaches (§5.3).
  private async walkAfter(tx: Tx, request: Request, flow: FlowDefinition, fromNodeId: string, last: LastApproval) {
    const [org, delegations, fallbackAdminIds] = await Promise.all([
      this.org.orgChart(tx),
      this.org.delegations(tx, new Date()),
      this.org.fallbackAdminIds(tx)
    ]);
    const colleague = shiftConsentEmployee(request);
    const selfApproval = this.registry.get(request.type)?.allowSelfApproval ? "allow" as const : undefined;
    const record = this.conditionRecord(request, org, last);
    const result = runFrom(sanitizeFlow(flow), fromNodeId, {
      record,
      resolve: (node, isLastApproval): ResolveResult => {
        if (colleague && node.id === shiftConsentNode(request.id)) {
          if (!org.employees.get(colleague)?.active) throw new BadRequestException("Đồng nghiệp cần xác nhận phải có tài khoản đang hoạt động.");
          return { assignees: [{ employeeId: colleague, resolvedFrom: "employee" }], skip: false, needsAttention: false };
        }
        return resolveApprovers(org, {
          approverValue: node.approvalConfig?.approverId ?? "",
          substituteValue: node.approvalConfig?.substituteId,
          requesterId: request.requesterId,
          requestType: request.type,
          selfApproval: selfApproval ?? node.approvalConfig?.selfApproval ?? "skip",
          escalateIfOnlySelf: isLastApproval,
          delegations,
          fallbackAdminIds
        });
      }
    });
    return { org, result };
  }

  // Uses the same walk, conditional branches and self/delegate resolution as advance.
  // This is only a UI hint: decide verifies the actual outcome again in its transaction.
  async canCompleteStep(stepId: string, actor: EngineActor) {
    const step = await this.prisma.approvalStep.findUnique({where:{id:stepId},include:{assignees:true,request:{include:{workflowVersion:true}}}});
    if (!step || step.status !== "active" || step.request.status !== "pending") return false;
    const assignee = step.assignees.find(item => item.employeeId === actor.employeeId && item.status === "pending");
    if (!assignee) return false;
    const principal = assignee.onBehalfOfId ?? assignee.employeeId;
    if (step.mode === "all" && step.assignees.some(item => item.id !== assignee.id && item.status === "pending" && item.employeeId !== principal && item.onBehalfOfId !== principal)) return false;
    const {result} = await this.walkAfter(this.prisma, step.request, flowOf(step.request.workflowVersion, step.request), step.nodeId, {approverId:actor.employeeId,at:new Date()});
    return result.outcome.kind === "approved";
  }

  private async reviewedPayload(tx: Tx, request: Request, actor: EngineActor, input: unknown) {
    if (input === undefined) return request.payload;
    const handler = this.registry.get(request.type);
    if (!handler?.prepareApproval) throw new BadRequestException("Loại đơn này không cho đổi dữ liệu khi duyệt.");
    const payload = await handler.prepareApproval(request, input, this.context(tx, request, actor, []));
    await this.writeAudit(tx, "request.approval_recording", request, actor, { input });
    return payload;
  }

  private async advance(tx: Tx, request: Request, flow: FlowDefinition, fromNodeId: string, actor: EngineActor, last: LastApproval, approvalInput?: unknown): Promise<Notice[]> {
    const {org, result} = await this.walkAfter(tx, request, flow, fromNodeId, last);
    const handler = this.registry.get(request.type);
    if (approvalInput !== undefined && result.outcome.kind !== "approved") throw new BadRequestException("Chỉ người hoàn tất duyệt đơn được đổi kiểu ghi nhận.");

    const notices: Notice[] = [];
    const now = new Date();

    for (const event of result.events) {
      if (event.kind === "notify") {
        notices.push(this.nodeNotice(event.node, request, org, last));
        if (event.node.type === "email" && this.workflowEmail) notices.push(this.emailNotice(event.node, request, org, last));
        await tx.approvalAction.create({ data: { requestId: request.id, actorType: "system", action: "notify", data: { nodeId: event.node.id } } });
      } else {
        const skipped = await tx.approvalStep.create({
          data: { requestId: request.id, nodeId: event.node.id, name: this.stepName(event.node), status: "skipped", round: request.round, closedAt: now }
        });
        await tx.approvalAction.create({
          data: { requestId: request.id, stepId: skipped.id, actorType: "system", action: "auto_skipped", reason: "Người duyệt trùng người tạo đơn." }
        });
      }
    }

    const outcome = result.outcome;
    switch (outcome.kind) {
      case "step": {
        const node = outcome.node;
        const step = await tx.approvalStep.create({
          data: {
            requestId: request.id,
            nodeId: node.id,
            name: this.stepName(node),
            mode: node.approvalConfig?.approvalMode === "all" ? "all" : "any",
            round: request.round,
            dueAt: deadline(node, now),
            assignees: {
              create: outcome.resolved.assignees.map((item) => ({ employeeId: item.employeeId, resolvedFrom: item.resolvedFrom, onBehalfOfId: item.onBehalfOfId ?? null }))
            }
          }
        });
        if (outcome.resolved.needsAttention && !request.needsAttention) await this.transition(tx, request, { needsAttention: true });
        if (outcome.resolved.assignees.length === 0) {
          // Not even an approval admin exists: the step waits for HR to fix the workflow or the org chart.
          await tx.approvalAction.create({
            data: {
              requestId: request.id,
              stepId: step.id,
              actorType: "system",
              action: "error",
              reason: "Không tìm được người duyệt (kể cả người quản trị quy trình). Cần cập nhật quy trình duyệt hoặc người quản lý trên hồ sơ."
            }
          });
          this.logger.warn(`Request ${request.code}: step "${step.name}" has nobody to approve it`);
        }
        const nodeFollowers = splitAudience(node.approvalConfig?.followerId);
        if (nodeFollowers.length > 0) {
          await this.addFollowers(tx, request.id, nodeFollowers.flatMap((value) => resolveAudience(org, value, request.requesterId).map((item) => item.employeeId)), "node");
        }
        notices.push({
          event: "approval.assigned",
          employeeIds: outcome.resolved.assignees.map((item) => item.employeeId),
          title: `${this.label(request)} ${request.code} cần bạn duyệt`,
          body: `${step.name}: ${request.title}`,
          link: requestLink(request.id),
          requestId: request.id
        });
        if (fromNodeId === "start") notices.push(...await this.followerNotices(tx, request, "request.submitted", "đã được gửi duyệt"));
        return notices;
      }
      case "approved": {
        await this.assertPeriodsOpen(tx, handler?.affectedDates?.(request) ?? []);
        const payload = await this.reviewedPayload(tx, request, actor, approvalInput);
        const approved = await this.transition(tx, request, { ...(approvalInput !== undefined ? {payload:json(payload)} : {}), status: "approved", decidedAt: now, needsAttention: false });
        await handler?.onApproved?.(approved, this.context(tx, approved, actor, notices));
        await tx.approvalAction.create({ data: { requestId: request.id, actorType: "system", action: "complete", data: { outcome: "approved" } } });
        return [...notices, this.requesterNotice(approved, "request.approved", "đã được duyệt"), ...(await this.followerNotices(tx, approved, "request.approved", "đã được duyệt"))];
      }
      case "rejected": {
        const rejected = await this.transition(tx, request, { status: "rejected", decidedAt: now });
        await handler?.onWithdrawn?.(rejected, this.context(tx, rejected, actor, notices));
        await tx.approvalAction.create({ data: { requestId: request.id, actorType: "system", action: "complete", data: { outcome: "rejected" } } });
        return [...notices, this.requesterNotice(rejected, "request.rejected", "không được duyệt"), ...(await this.followerNotices(tx, rejected, "request.rejected", "không được duyệt"))];
      }
      case "error": {
        await this.transition(tx, request, { needsAttention: true });
        await tx.approvalAction.create({ data: { requestId: request.id, actorType: "system", action: "error", reason: outcome.message } });
        this.logger.warn(`Request ${request.code}: ${outcome.message}`);
        if (fromNodeId === "start") notices.push(...await this.followerNotices(tx, request, "request.submitted", "đã được gửi duyệt"));
        return notices;
      }
    }
  }

  private conditionRecord(request: Request, org: OrgChart, last: LastApproval): Record<string, unknown> {
    const requester = org.employees.get(request.requesterId);
    const day = (value: Date | null) => (value ? value.toISOString().slice(0, 10) : null);
    return {
      ...(this.registry.get(request.type)?.conditionRecord(request) ?? {}),
      type: request.type,
      sub_type: request.subType,
      created_by: request.requesterId,
      department: requester?.departmentId ?? null,
      position: requester?.positionId ?? null,
      job_title: requester?.jobTitleId ?? null,
      status: request.status,
      created_at: request.createdAt.toISOString(),
      from_date: day(request.fromDate),
      to_date: day(request.toDate),
      quantity: request.quantity === null ? null : Number(request.quantity),
      approval_by: last?.approverId ?? null,
      approved_at: last?.at.toISOString() ?? null
    };
  }

  private nodeNotice(node: FlowNode, request: Request, org: OrgChart, last: LastApproval): Notice {
    const config = node.type === "email" ? node.emailConfig : node.notificationConfig;
    const recipients = this.audienceIds(config?.recipientId, request, org, last);
    const subject = node.type === "email" ? node.emailConfig?.subject : undefined;
    return {
      event: "approval.workflow_notice",
      employeeIds: recipients,
      title: subject || config?.title || `${this.label(request)} ${request.code}`,
      body: plainText(config?.content ?? "") || undefined,
      link: requestLink(request.id),
      requestId: request.id
    };
  }

  // People named by a node's recipient / CC / BCC field: dynamic values, then the org chart.
  private audienceIds(value: string | undefined, request: Request, org: OrgChart, last: LastApproval) {
    return splitAudience(value).flatMap((item) => {
      if (item === "dynamic:created_by" || item === "dynamic:post_creator") return [request.requesterId];
      if (item === "dynamic:approval_user") return last ? [last.approverId] : [];
      return resolveAudience(org, item, request.requesterId).map((person) => person.employeeId);
    });
  }

  // AP-26: the email of an email node, sent once the transaction has committed.
  private emailNotice(node: FlowNode, request: Request, org: OrgChart, last: LastApproval): Notice {
    const config = node.emailConfig;
    const toIds = this.audienceIds(config?.recipientId, request, org, last);
    const ccIds = this.audienceIds(config?.ccId, request, org, last);
    const bccIds = this.audienceIds(config?.bccId, request, org, last);
    const subject = config?.subject || config?.title || `${this.label(request)} ${request.code}`;
    const contentHtml = sanitizeRichText(config?.content ?? "");
    return {
      event: "deferred",
      employeeIds: [],
      title: `Email "${subject}"`,
      requestId: request.id,
      run: () =>
        this.workflowEmail!.send({
          workflowVersionId: request.workflowVersionId,
          toIds,
          ccIds,
          bccIds,
          subject,
          contentHtml,
          contentText: plainText(contentHtml),
          link: requestLink(request.id),
          attachments: config?.attachments ?? []
        })
    };
  }

  private requesterNotice(request: Request, event: string, verb: string, body?: string): Notice {
    return { event, employeeIds: [request.requesterId], title: `${this.label(request)} ${request.code} ${verb}`, body, link: requestLink(request.id), requestId: request.id };
  }

  private async followerNotices(tx: Tx, request: Request, event: string, verb: string): Promise<Notice[]> {
    const followers = await tx.requestFollower.findMany({ where: { requestId: request.id }, select: { employeeId: true } });
    const ids = followers.map((item) => item.employeeId).filter((id) => id !== request.requesterId);
    return ids.length > 0 ? [{ event, employeeIds: ids, title: `${this.label(request)} ${request.code} ${verb}`, link: requestLink(request.id), requestId: request.id }] : [];
  }

  private async addFollowers(tx: Tx, requestId: string, employeeIds: string[], source: string) {
    const ids = [...new Set(employeeIds.filter(Boolean))];
    if (ids.length === 0) return;
    // Giữ quyền theo dõi do quy trình cấp dù người tạo bỏ lựa chọn của mình sau đó.
    await tx.requestFollower.updateMany({ where: { requestId, employeeId: { in: ids }, source: "requester_choice" }, data: { source } });
    await tx.requestFollower.createMany({ data: ids.map((employeeId) => ({ requestId, employeeId, source })), skipDuplicates: true });
  }

  // Every state change bumps Request.version; a concurrent change makes this fail (§5.7).
  private async transition(tx: Tx, request: Request, data: Prisma.RequestUncheckedUpdateManyInput): Promise<Request> {
    const result = await tx.request.updateMany({ where: { id: request.id, version: request.version }, data: { ...data, version: { increment: 1 } } });
    if (result.count === 0) throw this.staleError();
    return tx.request.findUniqueOrThrow({ where: { id: request.id } });
  }

  private async closeStep(tx: Tx, stepId: string, status: ApprovalStepStatus, others: ApprovalAssigneeStatus) {
    await tx.approvalStep.update({ where: { id: stepId }, data: { status, closedAt: new Date() } });
    await tx.approvalAssignee.updateMany({ where: { stepId, status: "pending" }, data: { status: others } });
  }

  private async assertPeriodsOpen(tx: Tx, dates: string[]) {
    const months = [...new Set(dates.map((date) => date.slice(0, 7)))];
    if (months.length === 0) return;
    const locked = await tx.attendancePeriod.findMany({ where: { month: { in: months }, status: "locked" }, select: { month: true } });
    if (locked.length > 0) {
      throw new BadRequestException(`Kỳ công ${locked.map((item) => item.month).join(", ")} đã chốt. Cần mở chốt trước khi duyệt hoặc huỷ đơn này.`);
    }
  }

  private async requestOf(tx: Tx, id: string) {
    const request = await tx.request.findUnique({ where: { id } });
    if (!request) throw new NotFoundException("Không tìm thấy đơn.");
    return request;
  }

  private context(tx: Tx, request: Request, actor: EngineActor, sink: Notice[]): HandlerContext {
    return {
      tx,
      requesterId: request.requesterId,
      actorId: actor.employeeId || undefined,
      ...(actor.session && { actorSession: actor.session }),
      defer: (label, run) => sink.push({ event: "deferred", employeeIds: [], title: label, requestId: request.id, run })
    };
  }

  private stepName(node: FlowNode) {
    return node.approvalConfig?.name || node.label || "Bước duyệt";
  }

  private label(request: Request) {
    return isRequestType(request.type) ? REQUEST_TYPE_LABEL[request.type] : "Đơn";
  }

  private staleError() {
    return new ConflictException("Đơn đã được xử lý hoặc thay đổi. Hãy tải lại để xem trạng thái mới nhất.");
  }

  private async writeAudit(tx: Tx, action: string, request: Request, actor: EngineActor, extra: Record<string, unknown> = {}) {
    await tx.auditLog.create({
      data: {
        ...this.audit.contextFields(),
        actorId: actorIdOf(actor),
        action,
        entityType: "Request",
        entityId: request.id,
        afterValue: json({ code: request.code, status: request.status, round: request.round, version: request.version, ...extra })
      }
    });
  }
}
