import { Module } from "@nestjs/common";
import { ApprovalsModule } from "../approvals/approvals.module";
import { AuthModule } from "../auth/auth.module";
import { DelegationsController } from "./delegations.controller";
import { DelegationsService } from "./delegations.service";

// AU-21 / AP-22: approval delegation while away.
@Module({
  imports: [AuthModule, ApprovalsModule],
  controllers: [DelegationsController],
  providers: [DelegationsService]
})
export class DelegationsModule {}
