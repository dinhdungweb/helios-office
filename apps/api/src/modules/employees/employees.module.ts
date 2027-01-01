import { AttendanceTemplateModule } from "../attendance/attendance-template.module";
import { ProfileAttendanceService } from "./profile-attendance.service";
import { AdminOverviewController } from "./admin-overview.controller";
import { PersonalProfileController } from "./personal-profile.controller";
import { PersonalOverviewService } from "./personal-overview.service";
import { LeaveModule } from "../leave/leave.module";
import { Module } from "@nestjs/common";
import { AdminSettingsModule } from "../admin-settings/admin-settings.module";
import { AuthModule } from "../auth/auth.module";
import { EmployeeRecordsModule } from "../employee-records/employee-records.module";
import { RequestsModule } from "../requests/requests.module";
import { MyProfileService } from "./my-profile.service";
import { ProfileChangesModule } from "./profile-changes.module";
import { SalaryProfilesModule } from "../salary-profiles/salary-profiles.module";
import { DepartmentCatalogService } from "./department-catalog.service";
import { DepartmentStructureService } from "./department-structure.service";
import { DepartmentToolsService } from "./department-tools.service";
import { DepartmentsController } from "./departments.controller";
import { EmployeeAuditController } from "./employee-audit.controller";
import { EmployeeAuditService } from "./employee-audit.service";
import { EmployeeEventsService } from "./employee-events.service";
import { EmployeeDocumentFilePolicy } from "./employee-document-file.policy";
import { EmployeesController } from "./employees.controller";
import { EmployeesService } from "./employees.service";
import { PersonCardService } from "./person-card.service";
import { JobCatalogController } from "./job-catalog.controller";

@Module({
  imports: [AttendanceTemplateModule, AuthModule, AdminSettingsModule, EmployeeRecordsModule, SalaryProfilesModule, RequestsModule, ProfileChangesModule, LeaveModule],
  controllers: [PersonalProfileController, AdminOverviewController, EmployeesController, DepartmentsController, JobCatalogController, EmployeeAuditController],
  providers: [ProfileAttendanceService, PersonalOverviewService, EmployeesService, DepartmentToolsService, DepartmentCatalogService, DepartmentStructureService, EmployeeDocumentFilePolicy, MyProfileService, EmployeeEventsService, EmployeeAuditService, PersonCardService],
  exports: [EmployeesService]
})
export class EmployeesModule {}
