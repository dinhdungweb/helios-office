import { Module } from "@nestjs/common";
import { ApprovalsModule } from "../approvals/approvals.module";
import { AuthModule } from "../auth/auth.module";
import { RequestsModule } from "../requests/requests.module";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { PersonnelDecisionHandler } from "./personnel-decision.handler";
import { PersonnelDecisionsController } from "./personnel-decisions.controller";
import { PersonnelDecisionsService } from "./personnel-decisions.service";

// HR-19 (Phase 4 task 7): the personnel_decision request type and the "Quyết định" module.
@Module({
  imports: [AuthModule, ApprovalsModule, RequestsModule, SalaryProfilesModule],
  controllers: [PersonnelDecisionsController],
  providers: [PersonnelDecisionHandler, PersonnelDecisionsService],
  exports: [PersonnelDecisionHandler, PersonnelDecisionsService]
})
export class PersonnelDecisionsModule {}
