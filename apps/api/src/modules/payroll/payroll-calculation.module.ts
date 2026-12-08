import { Module } from "@nestjs/common";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { PayrollCycleCalculationService } from "./payroll-cycle-calculation.service";
import { PayrollCyclePreviewService } from "./payroll-cycle-preview.service";
import { PayrollCalculationRunsService } from "./payroll-calculation-runs.service";

@Module({ imports: [SalaryProfilesModule], providers: [PayrollCycleCalculationService, PayrollCyclePreviewService, PayrollCalculationRunsService],
  exports: [PayrollCycleCalculationService, PayrollCyclePreviewService, PayrollCalculationRunsService] })
export class PayrollCalculationModule {}
