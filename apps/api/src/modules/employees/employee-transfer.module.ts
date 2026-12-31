import { ProfileImageImport } from "./profile-import-images";
import { ContractsModule } from "../contracts/contracts.module";
import { EmployeeRecordsModule } from "../employee-records/employee-records.module";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { ProfileImportWriter } from "./profile-import-writer";
import { Module } from "@nestjs/common";
import { BusinessUnitExportHandler, DepartmentTypeExportHandler } from "./department-catalog-export.handler";
import { DepartmentExportHandler } from "./department-export.handler";
import { EmployeeExportHandler } from "./employee-export.handler";
import { EmployeeImportController } from "./employee-import.controller";
import { EmployeeImportHandler } from "./employee-import.handler";
import { JobPositionImportHandler } from "./job-position-import.handler";
import { EmployeeMappedImportController } from "./employee-mapped-import.controller";
import { EmployeeMappedImportHandler } from "./employee-mapped-import.handler";

// Import/export handlers of the employees area. Kept apart from EmployeesModule (Keycloak, mail...)
// so the worker process can load them; both the API and the worker import this module.
@Module({
  imports: [ContractsModule, EmployeeRecordsModule, SalaryProfilesModule],
  controllers: [EmployeeImportController, EmployeeMappedImportController],
  providers: [ProfileImageImport, ProfileImportWriter, DepartmentExportHandler, BusinessUnitExportHandler, DepartmentTypeExportHandler, EmployeeExportHandler, EmployeeImportHandler, JobPositionImportHandler, EmployeeMappedImportHandler]
})
export class EmployeeTransferModule {}
