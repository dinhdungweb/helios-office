import { Module } from "@nestjs/common";
import { AdminSettingsModule } from "../admin-settings/admin-settings.module";
import { AuthModule } from "../auth/auth.module";
import { EmployeeRecordsModule } from "../employee-records/employee-records.module";
import { RequestsModule } from "../requests/requests.module";
import { MyProfileService } from "./my-profile.service";
import { ProfileChangesModule } from "./profile-changes.module";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { DepartmentsController } from "./departments.controller";
import { EmployeeAuditController } from "./employee-audit.controller";
import { EmployeeAuditService } from "./employee-audit.service";
import { EmployeeEventsService } from "./employee-events.service";
import { EmployeeDocumentFilePolicy } from "./employee-document-file.policy";
import { EmployeesController } from "./employees.controller";
import { EmployeesService } from "./employees.service";
import { JobCatalogController } from "./job-catalog.controller";

@Module({
  imports: [AuthModule, AdminSettingsModule, EmployeeRecordsModule, SalaryProfilesModule, RequestsModule, ProfileChangesModule],
  controllers: [EmployeesController, DepartmentsController, JobCatalogController, EmployeeAuditController],
  providers: [EmployeesService, EmployeeDocumentFilePolicy, MyProfileService, EmployeeEventsService, EmployeeAuditService],
  exports: [EmployeesService]
})
export class EmployeesModule {}
