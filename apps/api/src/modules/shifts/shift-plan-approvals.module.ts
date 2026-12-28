import { Module } from "@nestjs/common";
import { ApprovalsModule } from "../approvals/approvals.module";
import { AttendanceCalculationModule } from "../attendance/attendance-calculation.module";
import { ShiftPlanApprovalService } from "./shift-plan-approval.service";
import { ShiftPlanExportHandler } from "./shift-plan-export.handler";
import { ShiftPlanningService } from "./shift-planning.service";

// Loaded by the API and by the worker, which writes the export files.
@Module({
  imports: [ApprovalsModule, AttendanceCalculationModule],
  providers: [ShiftPlanApprovalService, ShiftPlanningService, ShiftPlanExportHandler],
  exports: [ShiftPlanApprovalService, ShiftPlanningService]
})
export class ShiftPlanApprovalsModule {}
