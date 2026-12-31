import { ContractCommentPolicies } from "./contract-comment.policies";
import { ContractWarningsController } from "./contract-warnings.controller";
import { ContractWarningsService } from "./contract-warnings.service";
import { ContractScansController } from "./contract-scans.controller";
import { ContractSheetImports } from "./contract-sheet-imports";
import { ContractImportController } from "./contract-import.controller";
import { ContractExportController } from "./contract-export.controller";
import { Module } from "@nestjs/common";
import { ApprovalsModule } from "../approvals/approvals.module";
import { ContractApprovalHandler } from "./contract-approval.handler";
import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ContractExpiryService } from "./contract-expiry.service";
import { ContractImportHandler } from "./contract-import.handler";
import { ContractExportHandler } from "./contract-export.handler";
import { ContractTemplateFilePolicy } from "./contract-template-file.policy";
import { ContractTemplatesController } from "./contract-templates.controller";
import { ContractTemplatesService } from "./contract-templates.service";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { ContractAppendicesController } from "./contract-appendices.controller";
import { ContractScanFilePolicy } from "./contract-scan-file.policy";
import { ContractTypesController } from "./contract-types.controller";
import { ContractsController } from "./contracts.controller";
import { ContractsService } from "./contracts.service";
import { ContractSettingsController } from "./contract-settings.controller";
import { ContractSettingsService } from "./contract-settings.service";
import { ContractCatalogsController } from "./contract-catalogs.controller";
import { ContractCatalogsService } from "./contract-catalogs.service";

// CT-01 → CT-12 (Phase 4 task 5): labour contracts, types, appendices, scans.
@Module({
  imports: [AuthModule, SalaryProfilesModule, NotificationsModule, ApprovalsModule],
  controllers: [
    ContractWarningsController, ContractScansController, ContractImportController, ContractExportController, ContractsController, ContractAppendicesController, ContractTypesController, ContractTemplatesController,
    ContractSettingsController, ContractCatalogsController
  ],
  providers: [
    ContractCommentPolicies,
    ContractWarningsService, ContractsService, ContractScanFilePolicy, ContractTemplateFilePolicy, ContractTemplatesService, ContractExpiryService,
    ContractSheetImports, ContractImportHandler, ContractExportHandler, ContractSettingsService, ContractCatalogsService, ContractApprovalHandler
  ],
  exports: [ContractWarningsService, ContractsService, ContractExpiryService, ContractSettingsService]
})
export class ContractsModule {}
