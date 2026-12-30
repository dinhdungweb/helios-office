import { EmployeePayrollHistoryController } from "./employee-payroll-history.controller";
import { PayrollCalculationModule } from "./payroll-calculation.module";
import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PayrollApprovalsModule } from "./payroll-approvals.module";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { PayrollCycleAttachmentsController } from "./payroll-cycle-attachments.controller";
import { PayrollCycleAttachmentsService } from "./payroll-cycle-attachments.service";
import { PayrollCyclePreviewController } from "./payroll-cycle-preview.controller";
import { PayrollController } from "./payroll.controller";
import { PayrollCyclesController } from "./payroll-cycles.controller";
import { PayrollCyclesService } from "./payroll-cycles.service";
import { PayrollService } from "./payroll.service";
import { PayrollTemplatePreviewController } from "./payroll-template-preview.controller";
import { PayrollTemplatesController } from "./payroll-templates.controller";
import { PayrollTemplatesService } from "./payroll-templates.service";
import { PayrollWorkbookController } from "./payroll-workbook.controller";
import { PayrollWorkbookService } from "./payroll-workbook.service";
import { PayrollCycleMutationsController } from "./payroll-cycle-mutations.controller";
import { PayrollItemMutationsController } from "./payroll-item-mutations.controller";
import { PayrollCycleMutationsService } from "./payroll-cycle-mutations.service";
import { PayrollSettingsController } from "./payroll-settings.controller";
import { PayrollLockRulesController } from "./payroll-lock-rules.controller";
import { PayrollProductTypesController } from "./payroll-product-types.controller";
import { PayrollPieceworkController } from "./payroll-piecework.controller";
import { PayrollConsolidationsController } from "./payroll-consolidations.controller";
import { PayrollProductsController } from "./payroll-products.controller";
import { PayrollProductPhotoPolicy } from "./payroll-product-photo.policy";
import { PayrollIntegrationController } from "./payroll-integration.controller";
import { PayrollIntegrationGuard } from "./payroll-integration.guard";
import { PayrollIntegrationSettingsController } from "./payroll-integration-settings.controller";
import { PayrollSecondaryAssignmentsController } from "./payroll-secondary-assignments.controller";
import { PayrollDatasetsController } from "./payroll-datasets.controller";
import { PayrollExportsController } from "./payroll-exports.controller";
import { PayrollReportsController } from "./payroll-reports.controller";
import { PayrollTaxController } from "./payroll-tax.controller";
import { PayslipsController } from "./payslips.controller";
import { PayslipFeedbackController } from "./payslip-feedback.controller";

@Module({
  imports: [AuthModule, SalaryProfilesModule, PayrollApprovalsModule, PayrollCalculationModule],
  // Register the static workbook preview before POST :id/preview.
  controllers: [
    EmployeePayrollHistoryController,
    PayrollController, PayrollCyclesController, PayrollCycleAttachmentsController, PayrollWorkbookController, PayrollCyclePreviewController,
    PayrollTemplatePreviewController, PayrollTemplatesController, PayrollCycleMutationsController, PayrollItemMutationsController,
    PayrollSettingsController, PayrollLockRulesController, PayrollProductTypesController, PayrollProductsController, PayslipsController,
    PayrollIntegrationController, PayrollIntegrationSettingsController, PayslipFeedbackController, PayrollSecondaryAssignmentsController, PayrollPieceworkController, PayrollConsolidationsController, PayrollDatasetsController, PayrollExportsController, PayrollTaxController, PayrollReportsController
  ],
  providers: [PayrollService, PayrollCyclesService, PayrollTemplatesService, PayrollWorkbookService, PayrollCycleMutationsService, PayrollCycleAttachmentsService, PayrollIntegrationGuard, PayrollProductPhotoPolicy],
  exports: [PayrollCyclesService]
})
export class PayrollModule {}
