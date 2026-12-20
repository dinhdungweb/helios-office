import { ConflictException, ForbiddenException, Injectable, type OnModuleInit } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { Request } from "@prisma/client";
import { RequestTypeRegistry, type HandlerContext, type RequestTypeHandler } from "../approvals/engine/request-types";
import { ContractsService } from "./contracts.service";

@Injectable()
export class ContractApprovalHandler implements OnModuleInit, RequestTypeHandler {
  readonly type = "labor_contract" as const;
  readonly internalOnly = true;

  constructor(private readonly registry: RequestTypeRegistry, private readonly contracts: ContractsService) {}
  onModuleInit() { this.registry.register(this); }
  async prepare(): Promise<never> { throw new ForbiddenException("Hãy gửi duyệt từ trang Hợp đồng lao động."); }
  conditionFields() {
    return [
      { key: "operation", label: "Thao tác", kind: "text" as const },
      { key: "contractType", label: "Loại hợp đồng", kind: "text" as const }
    ];
  }
  conditionRecord(request: Request) { return request.payload as Record<string, unknown>; }

  async present(request: Request, user: AuthenticatedUser) {
    return {
      payload: { ...this.conditionRecord(request), ...await this.contracts.proposedContract(request, user) },
      canCancel: request.status !== "approved"
    };
  }

  async onWithdrawn(request: Request, { tx }: HandlerContext) {
    // Returned and recalled requests may be submitted again.
    if (request.status === "rejected") {
      await tx.contractApprovalDraft.deleteMany({ where: { id: request.id } });
    }
  }

  async onCancelledBeforeApproval(request: Request, { tx }: HandlerContext) {
    await tx.contractApprovalDraft.deleteMany({ where: { id: request.id } });
  }

  async onApproved(request: Request, { tx }: HandlerContext) {
    await this.contracts.approveDraft(tx, request);
  }

  async onCancelledAfterApproval(): Promise<never> {
    throw new ConflictException("Hợp đồng đã áp dụng. Hãy thực hiện thanh lý ở trang Hợp đồng lao động.");
  }
}
