import { ScheduleSummaryService } from "./schedule-summary.service";
import { ShiftPlanApprovalsModule } from "./shift-plan-approvals.module";
import { ShiftPlanningController } from "./shift-planning.controller";
import { ShiftPlanningService } from "./shift-planning.service";
import { AssignmentPlansController } from "./assignment-plans.controller";
import { AssignmentPlansService } from "./assignment-plans.service";
import { AssignmentPlanFilesPolicy } from "./assignment-plan-files.policy";
import { Module } from "@nestjs/common";
import { AttendanceCalculationModule } from "../attendance/attendance-calculation.module";
import { AuthModule } from "../auth/auth.module";
import { AttendancePolicyController } from "./attendance-policy.controller";
import { DepartmentShiftController } from "./department-shift.controller";
import { HolidaysController } from "./holidays.controller";
import { HolidaysService } from "./holidays.service";
import { ShiftAssignmentsController } from "./shift-assignments.controller";
import { ShiftAssignmentsService } from "./shift-assignments.service";
import { MyShiftsController } from "./my-shifts.controller";
import { ShiftPatternsController } from "./shift-patterns.controller";
import { ShiftPatternsService } from "./shift-patterns.service";
import { ShiftsController } from "./shifts.controller";
import { ShiftsService } from "./shifts.service";

@Module({
  imports: [AuthModule, AttendanceCalculationModule, ShiftPlanApprovalsModule],
  controllers: [ShiftPlanningController, AssignmentPlansController, MyShiftsController, ShiftsController, AttendancePolicyController, HolidaysController, ShiftAssignmentsController, ShiftPatternsController, DepartmentShiftController],
  providers: [ScheduleSummaryService, ShiftPlanningService, AssignmentPlansService, AssignmentPlanFilesPolicy, ShiftsService, HolidaysService, ShiftAssignmentsService, ShiftPatternsService],
  exports: [ShiftsService, HolidaysService, ShiftAssignmentsService]
})
export class ShiftsModule {}
