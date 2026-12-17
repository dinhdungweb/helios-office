import { Injectable, Logger } from "@nestjs/common";
import { PrismaService } from "../../../common/prisma/prisma.service";
import { ApprovalDelegationService } from "./approval-delegations.service";
import { ApprovalEngineService, requestLink, type Notice } from "./approval-engine.service";
import { readRequestRules, ruledRequestTypes, type AutoRejectRule, type RuledRequestType } from "../../attendance-requests/request-rules";
import { defaultFlow, parseFlow, type OverdueAction } from "./flow";
import { REQUEST_TYPE_LABEL, isRequestType } from "./request-types";

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
const BATCH = 200;

const OVERDUE_ACTIONS = new Set<OverdueAction>(["auto_approve", "auto_reject", "substitute", "none"]);

// What happens to a step past its deadline: the node's own setting, else the workflow's.
export function overdueActionOf(nodeAction: string | undefined, workflowAction: string | undefined): OverdueAction {
  const node = OVERDUE_ACTIONS.has(nodeAction as OverdueAction) ? (nodeAction as OverdueAction) : "none";
  if (node !== "none") return node;
  return OVERDUE_ACTIONS.has(workflowAction as OverdueAction) ? (workflowAction as OverdueAction) : "none";
}

// LV-40: how long after "Chốt đơn" a pending request of this type lasts; null = for good.
export function autoRejectDaysOf(rule: AutoRejectRule, type: RuledRequestType) {
  const own = rule.overrides.find(({ types }) => types.includes(type));
  return own ? own.days : rule.days;
}

const label = (type: string) => (isRequestType(type) ? REQUEST_TYPE_LABEL[type] : "Đơn");

// AP-21 (docs/design/approval-engine.md §5.9). Run by the worker every few minutes:
// - an hour before the deadline, one reminder to whoever still has to decide;
// - past the deadline, the node's overdueAction (else the workflow's): auto approve / reject,
//   add the node's substitute, or (none) remind once a day;
// - requests still pending some days after "Chốt đơn" of their dates are rejected (LV-40);
// - delegations whose period has started reach steps opened before it (AU-21).
// Deadlines run on clock time (§13 question 5). Each step is claimed with a conditional update, so
// two workers never act twice.
@Injectable()
export class ApprovalOverdueService {
  private readonly logger = new Logger("ApprovalOverdue");

  constructor(
    private readonly prisma: PrismaService,
    private readonly engine: ApprovalEngineService,
    private readonly delegations: ApprovalDelegationService
  ) {}

  async tick(now: Date = new Date()) {
    const result = { reminded: 0, overdueReminded: 0, autoApproved: 0, autoRejected: 0, substituted: 0 };

    // 1. An hour before the deadline.
    const soon = await this.prisma.approvalStep.findMany({
      where: { status: "active", preDueRemindedAt: null, dueAt: { gt: now, lte: new Date(now.getTime() + HOUR) }, request: { status: "pending" } },
      include: { assignees: { where: { status: "pending" }, select: { employeeId: true } }, request: { select: { id: true, code: true, type: true, title: true } } },
      take: BATCH
    });
    for (const step of soon) {
      const claimed = await this.prisma.approvalStep.updateMany({ where: { id: step.id, preDueRemindedAt: null }, data: { preDueRemindedAt: now } });
      if (claimed.count === 0) continue;
      await this.engine.dispatch([
        {
          event: "approval.due_soon",
          employeeIds: step.assignees.map((item) => item.employeeId),
          title: `${label(step.request.type)} ${step.request.code} sắp hết hạn duyệt`,
          body: `${step.name}: hạn ${formatTime(step.dueAt!)}`,
          link: requestLink(step.request.id),
          requestId: step.request.id
        }
      ]);
      result.reminded += 1;
    }

    // 2. Past the deadline.
    const overdue = await this.prisma.approvalStep.findMany({
      where: { status: "active", overdueHandledAt: null, dueAt: { lte: now }, request: { status: "pending" } },
      include: {
        assignees: { where: { status: "pending" }, select: { employeeId: true } },
        request: { select: { id: true, code: true, type: true, title: true, requesterId: true, workflowVersion: { select: { flowDefinition: true, settings: true } } } }
      },
      orderBy: { dueAt: "asc" },
      take: BATCH
    });
    for (const step of overdue) {
      const version = step.request.workflowVersion;
      const flow = version ? parseFlow(version.flowDefinition) : defaultFlow();
      const node = flow.nodes.find((item) => item.id === step.nodeId);
      const action = overdueActionOf(node?.approvalConfig?.overdueAction, (version?.settings as { overdueAction?: string } | null)?.overdueAction);
      try {
        if (action === "auto_approve" || action === "auto_reject") {
          const reason = `Quá hạn duyệt bước "${step.name}": hệ thống tự ${action === "auto_approve" ? "duyệt" : "từ chối"} theo cấu hình quy trình.`;
          if (await this.engine.systemDecide(step.id, action === "auto_approve" ? "approve" : "reject", reason)) {
            if (action === "auto_approve") result.autoApproved += 1;
            else result.autoRejected += 1;
          }
          continue;
        }
        if (action === "substitute" && (await this.substitute(step, node?.approvalConfig?.substituteId, now))) {
          result.substituted += 1;
          continue;
        }
        if (await this.remindOverdue(step, now)) result.overdueReminded += 1;
      } catch (error) {
        this.logger.warn(`Overdue step ${step.id} (${step.request.code}): ${error instanceof Error ? error.message : error}`);
      }
    }

    // 3. Delegations that started after steps opened.
    const delegated = await this.delegations.applyActive(now);
    return { ...result, delegatedSteps: delegated.stepsAdded, closedAfterLock: await this.rejectAfterLock(now) };
  }

  // Every day of the request must be locked; the wait counts from the last lock.
  private async rejectAfterLock(now: Date) {
    const { autoReject } = await readRequestRules(this.prisma);
    const days = new Map(ruledRequestTypes.flatMap((type) => {
      const value = autoRejectDaysOf(autoReject, type);
      return value === null ? [] : [[type as string, value] as const];
    }));
    if (!days.size) return 0;
    const [months, templates] = await Promise.all([
      this.prisma.attendancePeriod.findMany({ where: { requestsLockedAt: { not: null } }, select: { month: true, requestsLockedAt: true } }),
      this.prisma.attendanceTemplatePeriod.findMany({ where: { requestsLockedAt: { not: null } }, select: { employeeIds: true, from: true, to: true, requestsLockedAt: true } })
    ]);
    if (!months.length && !templates.length) return 0;
    const lockOf = (employeeId: string, date: string) => {
      const times = [
        ...months.filter(({ month }) => month === date.slice(0, 7)),
        ...templates.filter(({ employeeIds, from, to }) => employeeIds.includes(employeeId) && from.toISOString().slice(0, 10) <= date && to.toISOString().slice(0, 10) >= date)
      ].map(({ requestsLockedAt }) => requestsLockedAt!.getTime());
      return times.length ? Math.min(...times) : null;
    };
    const pending = await this.prisma.request.findMany({
      where: { status: "pending", type: { in: [...days.keys()] }, steps: { some: { status: "active" } } },
      include: { steps: { where: { status: "active" }, select: { id: true }, take: 1 } },
      orderBy: { createdAt: "asc" }
    });
    let closed = 0;
    for (const { steps, ...request } of pending) {
      const affected = this.engine.affectedDates(request);
      const locks = (affected.length || !request.fromDate ? affected : [request.fromDate.toISOString().slice(0, 10)]).map((date) => lockOf(request.requesterId, date));
      const wait = days.get(request.type)!;
      if (!locks.length || locks.some((time) => time === null) || Math.max(...locks as number[]) + wait * DAY > now.getTime()) continue;
      try {
        if (await this.engine.systemDecide(steps[0].id, "reject", `Đã chốt đơn từ quá ${wait} ngày: hệ thống tự động chuyển đơn chờ duyệt sang không duyệt.`, true)) closed += 1;
      } catch (error) {
        this.logger.warn(`Auto reject ${request.code}: ${error instanceof Error ? error.message : error}`);
      }
    }
    return closed;
  }

  // Adds the node's substitute to the step. False when the node names nobody usable.
  private async substitute(step: { id: string; requestId: string; request: { requesterId: string } }, value: string | undefined, now: Date) {
    let notices: Notice[] = [];
    const done = await this.prisma.$transaction(async (tx) => {
      const ids = await this.engine.audienceOf(tx, value, step.request.requesterId);
      if (ids.length === 0) return false;
      const claimed = await tx.approvalStep.updateMany({ where: { id: step.id, status: "active", overdueHandledAt: null }, data: { overdueHandledAt: now } });
      if (claimed.count === 0) return false;
      ({ notices } = await this.engine.addAssignees(
        tx,
        step,
        ids.map((employeeId) => ({ employeeId, resolvedFrom: "substitute" })),
        "substitute",
        "Quá hạn duyệt: thêm người duyệt thay theo cấu hình quy trình."
      ));
      return true;
    });
    if (done) await this.engine.dispatch(notices);
    return done;
  }

  // Once a day while overdue: whoever still has to decide, plus the request's followers.
  private async remindOverdue(
    step: { id: string; name: string; dueAt: Date | null; overdueRemindedAt: Date | null; assignees: Array<{ employeeId: string }>; request: { id: string; code: string; type: string; requesterId: string } },
    now: Date
  ) {
    if (step.overdueRemindedAt && now.getTime() - step.overdueRemindedAt.getTime() < DAY) return false;
    const claimed = await this.prisma.approvalStep.updateMany({ where: { id: step.id, overdueRemindedAt: step.overdueRemindedAt }, data: { overdueRemindedAt: now } });
    if (claimed.count === 0) return false;
    const followers = await this.prisma.requestFollower.findMany({ where: { requestId: step.request.id }, select: { employeeId: true } });
    await this.prisma.approvalAction.create({ data: { requestId: step.request.id, stepId: step.id, actorType: "system", action: "reminder", reason: "Quá hạn duyệt" } });
    const title = `${label(step.request.type)} ${step.request.code} đã quá hạn duyệt`;
    const body = `${step.name}: hạn ${formatTime(step.dueAt!)}`;
    await this.engine.dispatch([
      { event: "approval.overdue", employeeIds: step.assignees.map((item) => item.employeeId), title, body, link: requestLink(step.request.id), requestId: step.request.id },
      {
        event: "approval.overdue",
        employeeIds: followers.map((item) => item.employeeId).filter((id) => id !== step.request.requesterId),
        title,
        body,
        link: requestLink(step.request.id),
        requestId: step.request.id
      }
    ]);
    return true;
  }
}

function formatTime(value: Date) {
  return new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }).format(value);
}
