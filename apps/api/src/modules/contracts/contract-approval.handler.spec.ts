import { ConflictException, ForbiddenException } from "@nestjs/common";
import type { Request } from "@prisma/client";
import type { AuditService } from "../../common/audit/audit.service";
import type { PrismaService } from "../../common/prisma/prisma.service";
import { ApprovalEngineService } from "../approvals/engine/approval-engine.service";
import type { ApprovalOrgService } from "../approvals/engine/approval-org.service";
import { RequestTypeRegistry, type HandlerContext } from "../approvals/engine/request-types";
import type { NotificationsService } from "../notifications/notifications.service";
import { ContractApprovalHandler } from "./contract-approval.handler";
import type { ContractsService } from "./contracts.service";

const initiator = { employeeId: "owner", accountId: "account" };

// Use the real registry, state transition and contract handler. Only storage
// and notification dependencies are replaced by isolated in-memory doubles.
function setup(status: Request["status"]) {
  let request = { id: "contract-draft", type: "labor_contract", status, requesterId: initiator.employeeId, version: 1 } as Request;
  const tx = {
    request: {
      findUnique: jest.fn(async () => request),
      findUniqueOrThrow: jest.fn(async () => request),
      updateMany: jest.fn(async ({ data }: { data: Pick<Request, "status"> }) => {
        request = { ...request, status: data.status, version: request.version + 1 };
        return { count: 1 };
      })
    },
    approvalStep: { findMany: jest.fn().mockResolvedValue([]) },
    requestFollower: { findMany: jest.fn().mockResolvedValue([]) },
    approvalAction: { create: jest.fn() },
    auditLog: { create: jest.fn() },
    contractApprovalDraft: { deleteMany: jest.fn() }
  };
  const db = { ...tx, $transaction: (callback: (client: typeof tx) => unknown) => callback(tx) };
  const registry = new RequestTypeRegistry();
  const handler = new ContractApprovalHandler(registry, {} as ContractsService);
  handler.onModuleInit();
  const engine = new ApprovalEngineService(
    db as unknown as PrismaService, { contextFields: () => ({}) } as unknown as AuditService,
    {} as NotificationsService, registry, {} as ApprovalOrgService
  );
  return { tx, handler, engine, cancel: () => engine.cancel(request.id, initiator, undefined, false) };
}

describe("CT-16 draft lifecycle", () => {
  it.each(["pending", "returned", "draft"] as const)("purges only this draft after cancelling a %s request", async status => {
    const { tx, handler, cancel } = setup(status);
    const withdrawn = jest.spyOn(handler, "onWithdrawn");
    const cancelled = jest.spyOn(handler, "onCancelledBeforeApproval");
    await expect(cancel()).resolves.toMatchObject({ status: "cancelled" });
    expect(withdrawn).toHaveBeenCalledTimes(status === "pending" ? 1 : 0);
    expect(cancelled).toHaveBeenCalledWith(expect.objectContaining({ status: "cancelled" }), expect.objectContaining({ tx }));
    expect(tx.contractApprovalDraft.deleteMany).toHaveBeenCalledTimes(1);
    expect(tx.contractApprovalDraft.deleteMany).toHaveBeenCalledWith({ where: { id: "contract-draft" } });
  });

  it("retains a recalled or returned proposal until final cancellation or rejection", async () => {
    const { engine, tx, handler, cancel } = setup("pending");
    await expect(engine.recall("contract-draft", initiator)).resolves.toMatchObject({ status: "draft" });
    const context = { tx } as unknown as HandlerContext;
    await handler.onWithdrawn({ id: "other", status: "returned" } as Request, context);
    expect(tx.contractApprovalDraft.deleteMany).not.toHaveBeenCalled();
    await cancel();
    await handler.onWithdrawn({ id: "other", status: "rejected" } as Request, context);
    expect(tx.contractApprovalDraft.deleteMany.mock.calls).toEqual([
      [{ where: { id: "contract-draft" } }], [{ where: { id: "other" } }]
    ]);
  });

  it("does not delete drafts for unauthorized, stale or already-approved requests", async () => {
    const { engine, tx, cancel } = setup("pending");
    await expect(engine.cancel("contract-draft", { employeeId: "stranger" }, undefined, false)).rejects.toThrow(ForbiddenException);
    tx.request.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(cancel()).rejects.toThrow(ConflictException);
    expect(tx.contractApprovalDraft.deleteMany).not.toHaveBeenCalled();
    const approved = setup("approved");
    await expect(approved.engine.cancel("contract-draft", initiator, "QA", true)).rejects.toThrow(ConflictException);
    expect(approved.tx.contractApprovalDraft.deleteMany).not.toHaveBeenCalled();
  });
});
