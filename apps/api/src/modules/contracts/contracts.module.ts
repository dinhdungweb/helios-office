import { Module } from "@nestjs/common";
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

// CT-01 → CT-12 (Phase 4 task 5): labour contracts, types, appendices, scans.
@Module({
  imports: [AuthModule, SalaryProfilesModule, NotificationsModule],
  controllers: [ContractsController, ContractAppendicesController, ContractTypesController, ContractTemplatesController],
  providers: [ContractsService, ContractScanFilePolicy, ContractTemplateFilePolicy, ContractTemplatesService, ContractExpiryService, ContractImportHandler, ContractExportHandler],
  exports: [ContractsService, ContractExpiryService]
})
export class ContractsModule {}
