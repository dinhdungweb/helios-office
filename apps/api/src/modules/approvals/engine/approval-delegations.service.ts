import { Injectable } from "@nestjs/common";
import type { ApprovalDelegation, Prisma } from "@prisma/client";
import { PrismaService } from "../../../common/prisma/prisma.service";
import { ApprovalEngineService, type Notice } from "./approval-engine.service";
import { companyDay } from "./company-day";

type Tx = Prisma.TransactionClient;

type DelegationScope = Pick<ApprovalDelegation, "id" | "delegatorId" | "delegateId" | "requestTypes">;

// AU-21 / AP-22 (docs/design/approval-engine.md §5.8): what a delegation does to steps already
// open. New steps pick delegations up when they open (approvers.withDelegates).
@Injectable()
export class ApprovalDelegationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly engine: ApprovalEngineService
  ) {}

  // Adds the delegate to the open steps the delegator still has to decide. No chains: only steps
  // where the delegator is on the step in their own right.
  async apply(tx: Tx, delegation: DelegationScope): Promise<Notice[]> {
    const pending = await tx.approvalAssignee.findMany({
      where: {
        employeeId: delegation.delegatorId,
        status: "pending",
        resolvedFrom: { not: "delegation" },
        step: { status: "active", request: { status: "pending", ...(delegation.requestTypes.length > 0 ? { type: { in: delegation.requestTypes } } : {}) } }
      },
      select: { step: { select: { id: true, requestId: true } } }
    });
    const notices: Notice[] = [];
    for (const { step } of pending) {
      const { notices: added } = await this.engine.addAssignees(
        tx,
        step,
        [{ employeeId: delegation.delegateId, resolvedFrom: "delegation", onBehalfOfId: delegation.delegatorId }],
        "delegate",
        "Duyệt thay theo uỷ quyền."
      );
      notices.push(...added);
    }
    return notices;
  }

  // The delegation ended or was cancelled: the delegate leaves the steps they have not decided yet.
  async pull(tx: Tx, delegation: DelegationScope) {
    const result = await tx.approvalAssignee.updateMany({
      where: { employeeId: delegation.delegateId, onBehalfOfId: delegation.delegatorId, resolvedFrom: "delegation", status: "pending", step: { status: "active" } },
      data: { status: "cancelled" }
    });
    return result.count;
  }

  // Run by the worker: delegations whose period has started reach the steps opened before it.
  // Adding is idempotent (people already on a step are skipped).
  async applyActive(now: Date = new Date()) {
    const day = companyDay(now);
    const active = await this.prisma.approvalDelegation.findMany({
      where: { status: "active", fromDate: { lte: day }, toDate: { gte: day } },
      select: { id: true, delegatorId: true, delegateId: true, requestTypes: true }
    });
    let notified = 0;
    for (const delegation of active) {
      const notices = await this.prisma.$transaction((tx) => this.apply(tx, delegation));
      notified += notices.length;
      await this.engine.dispatch(notices);
    }
    return { delegations: active.length, stepsAdded: notified };
  }
}
