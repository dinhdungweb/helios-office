import { CompensationReportController } from "./compensation-report.controller";
import { CompensationReports } from "./compensation-reports";
import { LeavePolicySettingsService } from "./leave-policy-settings.service";
import { LeavePolicyAccrualService } from "./leave-policy-accrual.service";
import { LeavePolicyController } from "./leave-policy.controller";
import { LeaveReportController } from "./leave-report.controller";
import { LeaveReportService } from "./leave-report.service";
import { LeaveReportImportHandler, LeaveReportExportHandler } from "./leave-report-transfer.handler";
import { Module } from "@nestjs/common";
import { ApprovalsModule } from "../approvals/approvals.module";
import { AttendanceCalculationModule } from "../attendance/attendance-calculation.module";
import { AuthModule } from "../auth/auth.module";
import { LeaveBalancesController } from "./leave-balances.controller";
import { LeaveBalancesService } from "./leave-balances.service";
import { LeavePreviewController } from "./leave-preview.controller";
import { LeaveRequestHandler } from "./leave-request.handler";
import { LeaveScheduleService } from "./leave-schedule.service";
import { LeaveTypesController } from "./leave-types.controller";
import { LeaveTypesService } from "./leave-types.service";

// Leave types, balances and the "leave" request type (LV-09 → LV-16). The handler registers itself
// with the approval engine's RequestTypeRegistry on init.
@Module({
  imports: [AuthModule, ApprovalsModule, AttendanceCalculationModule],
  controllers: [CompensationReportController, LeavePolicyController, LeaveReportController, LeaveTypesController, LeaveBalancesController, LeavePreviewController],
  providers: [CompensationReports, LeavePolicySettingsService, LeavePolicyAccrualService, LeaveReportService, LeaveReportImportHandler, LeaveReportExportHandler, LeaveTypesService, LeaveBalancesService, LeaveScheduleService, LeaveRequestHandler],
  exports: [CompensationReports, LeaveBalancesService, LeaveReportService, LeavePolicyAccrualService]
})
export class LeaveModule {}
