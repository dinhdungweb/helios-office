import { Module } from "@nestjs/common";
import { ApprovalsModule } from "../approvals/approvals.module";
import { AuthModule } from "../auth/auth.module";
import { PayrollCycleApprovalService } from "./payroll-cycle-approval.service";

@Module({ imports: [AuthModule, ApprovalsModule], providers: [PayrollCycleApprovalService], exports: [PayrollCycleApprovalService] })
export class PayrollApprovalsModule {}
