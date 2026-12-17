import { AbsenceReasonsController } from "./absence-reasons.controller";
import { OvertimeReasonsController } from "./overtime-reasons.controller";
import { Module } from "@nestjs/common";
import { ApprovalsModule } from "../approvals/approvals.module";
import { AttendanceCalculationModule } from "../attendance/attendance-calculation.module";
import { AuthModule } from "../auth/auth.module";
import { EmployeeLifecycleModule } from "../employees/employee-lifecycle.module";
import { LeaveModule } from "../leave/leave.module";
import { AbsenceRequestHandler } from "./absence-request.handler";
import { AttendanceRequestOptionsController } from "./attendance-request-options.controller";
import { BusinessTripRequestHandler } from "./business-trip-request.handler";
import { CheckinOutRequestHandler } from "./checkin-out-request.handler";
import { OvertimeRequestHandler } from "./overtime-request.handler";
import { OvertimeCompensationService } from "./overtime-compensation.service";
import { OvertimeAllowanceController } from "./overtime-allowance.controller";
import { OvertimePolicyController } from "./overtime-policy.controller";
import { RequestCatalogsController } from "./request-catalogs.controller";
import { RequestFormRulesController } from "./request-form-rules.controller";
import { ResignationRequestHandler } from "./resignation-request.handler";
import { ShiftChangeRequestHandler } from "./shift-change-request.handler";
import { ShiftExchangeOptionsController } from "./shift-exchange-options.controller";
import { ShiftExtensionRequestHandler, ShiftRegistrationRequestHandler } from "./shift-plan-request.handlers";
import { WorkRegimeReasonsController } from "./work-regime-reasons.controller";
import { WorkRegimeRequestHandler } from "./work-regime-request.handler";

// The request types besides leave (Phase 3b task 9: LV-17 → LV-21, AT-22; task 12: LV-22). Each handler registers
// itself with the approval engine's RequestTypeRegistry on init, like LeaveRequestHandler.
@Module({
  imports: [AuthModule, ApprovalsModule, AttendanceCalculationModule, EmployeeLifecycleModule, LeaveModule],
  controllers: [RequestCatalogsController, AbsenceReasonsController, OvertimeReasonsController, AttendanceRequestOptionsController, ShiftExchangeOptionsController, OvertimePolicyController, RequestFormRulesController, OvertimeAllowanceController, WorkRegimeReasonsController],
  providers: [AbsenceRequestHandler, OvertimeRequestHandler, OvertimeCompensationService, CheckinOutRequestHandler, ShiftChangeRequestHandler, ResignationRequestHandler, BusinessTripRequestHandler, ShiftExtensionRequestHandler, ShiftRegistrationRequestHandler, WorkRegimeRequestHandler]
})
export class AttendanceRequestsModule {}
