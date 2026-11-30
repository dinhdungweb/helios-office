import { Module } from "@nestjs/common";
import { ApprovalsModule } from "../approvals/approvals.module";
import { ProposalRequestHandler } from "./proposal-request.handler";

// LV-23: the "proposal" request type. The handler registers itself with the approval engine.
@Module({
  imports: [ApprovalsModule],
  providers: [ProposalRequestHandler]
})
export class ProposalsModule {}
