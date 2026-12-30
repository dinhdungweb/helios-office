import { Module } from "@nestjs/common";
import { AttendanceTemplateModule } from "../attendance/attendance-template.module";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { PayrollAttendanceSourceService } from "./payroll-attendance-source.service";
import { PayrollCycleCalculationService } from "./payroll-cycle-calculation.service";
import { PayrollCyclePreviewService } from "./payroll-cycle-preview.service";
import { PayrollCalculationRunsService } from "./payroll-calculation-runs.service";

@Module({ imports: [SalaryProfilesModule, AttendanceTemplateModule], providers: [PayrollAttendanceSourceService, PayrollCycleCalculationService, PayrollCyclePreviewService, PayrollCalculationRunsService],
  exports: [PayrollAttendanceSourceService, PayrollCycleCalculationService, PayrollCyclePreviewService, PayrollCalculationRunsService] })
export class PayrollCalculationModule {}
