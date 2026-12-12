import {MinimumWageRegionsController} from "./minimum-wage-regions.controller";
import {MinimumWageRegionsService} from "./minimum-wage-regions.service";
import {EmployeeLabelsController} from "./employee-labels.controller";
import {EmployeeLabelSelectionController} from "./employee-label-selection.controller";
import {EmployeeLabelsService} from "./employee-labels.service";
import {CertificateTypesController} from "./certificate-types.controller";
import {CertificateTypesService} from "./certificate-types.service";
import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { EmployeeRecordsController } from "./employee-records.controller";
import { EmployeeRecordsService } from "./employee-records.service";
import { ProfileDataImportService } from "./profile-data-import.service";

// Phase 4 task 3: identity documents, tax / insurance numbers, bank accounts, relatives, education,
// experience of an employee, with personal numbers encrypted (CORE-21).
@Module({
  imports: [AuthModule, SalaryProfilesModule],
  controllers: [MinimumWageRegionsController,EmployeeRecordsController,CertificateTypesController,EmployeeLabelsController,EmployeeLabelSelectionController],
  providers: [MinimumWageRegionsService,EmployeeRecordsService, ProfileDataImportService,CertificateTypesService,EmployeeLabelsService],
  exports: [EmployeeRecordsService, ProfileDataImportService]
})
export class EmployeeRecordsModule {}
