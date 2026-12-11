import { Module } from "@nestjs/common";
import { ApprovalsModule } from "../approvals/approvals.module";
import { AttendanceCalculationModule } from "../attendance/attendance-calculation.module";
import { ShiftPlanApprovalService } from "./shift-plan-approval.service";

@Module({
  imports: [ApprovalsModule, AttendanceCalculationModule],
  providers: [ShiftPlanApprovalService],
  exports: [ShiftPlanApprovalService]
})
export class ShiftPlanApprovalsModule {}
