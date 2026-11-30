import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { ContractAppendicesController } from "./contract-appendices.controller";
import { ContractScanFilePolicy } from "./contract-scan-file.policy";
import { ContractTypesController } from "./contract-types.controller";
import { ContractsController } from "./contracts.controller";
import { ContractsService } from "./contracts.service";

// CT-01 → CT-12 (Phase 4 task 5): labour contracts, types, appendices, scans.
@Module({
  imports: [AuthModule, SalaryProfilesModule],
  controllers: [ContractsController, ContractAppendicesController, ContractTypesController],
  providers: [ContractsService, ContractScanFilePolicy],
  exports: [ContractsService]
})
export class ContractsModule {}
