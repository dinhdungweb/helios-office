import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PayrollCyclePreviewController } from "./payroll-cycle-preview.controller";
import { PayrollCyclePreviewService } from "./payroll-cycle-preview.service";
import { PayrollController } from "./payroll.controller";
import { PayrollCyclesController } from "./payroll-cycles.controller";
import { PayrollCyclesService } from "./payroll-cycles.service";
import { PayrollService } from "./payroll.service";
import { PayrollTemplatePreviewController } from "./payroll-template-preview.controller";
import { PayrollTemplatesController } from "./payroll-templates.controller";
import { PayrollTemplatesService } from "./payroll-templates.service";

@Module({
  imports: [AuthModule],
  controllers: [PayrollController, PayrollCyclesController, PayrollCyclePreviewController, PayrollTemplatePreviewController, PayrollTemplatesController],
  providers: [PayrollService, PayrollCyclesService, PayrollCyclePreviewService, PayrollTemplatesService]
})
export class PayrollModule {}
