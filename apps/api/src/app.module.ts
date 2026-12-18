import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerModule } from "@nestjs/throttler";
import { resolve } from "node:path";
import { AuditModule } from "./common/audit/audit.module";
import { DataScopeModule } from "./common/data-scope/data-scope.module";
import { FilesModule } from "./common/files/files.module";
import { PiiModule } from "./common/pii/pii.module";
import { ImportExportModule } from "./common/import-export/import-export.module";
import { PrismaModule } from "./common/prisma/prisma.module";
import { QueueModule } from "./common/queue/queue.module";
import { HealthModule } from "./modules/health/health.module";
import { SessionThrottlerGuard } from "./common/throttle/session-throttler.guard";
import { AccountAccessModule } from "./modules/account-access/account-access.module";
import { AdminSettingsModule } from "./modules/admin-settings/admin-settings.module";
import { AnnouncementsModule } from "./modules/announcements/announcements.module";
import { ApprovalsModule } from "./modules/approvals/approvals.module";
import { AttendanceModule } from "./modules/attendance/attendance.module";
import { AuditLogsModule } from "./modules/audit-logs/audit-logs.module";
import { AuthModule } from "./modules/auth/auth.module";
import { JwtAuthGuard } from "./modules/auth/jwt-auth.guard";
import { DeviceAuthModule } from "./modules/device-auth/device-auth.module";
import { EmployeesModule } from "./modules/employees/employees.module";
import { EmployeeTransferModule } from "./modules/employees/employee-transfer.module";
import { LeaveRequestsModule } from "./modules/leave-requests/leave-requests.module";
import { RequestsModule } from "./modules/requests/requests.module";
import { LeaveModule } from "./modules/leave/leave.module";
import { AttendanceRequestsModule } from "./modules/attendance-requests/attendance-requests.module";
import { DelegationsModule } from "./modules/delegations/delegations.module";
import { DirectoryModule } from "./modules/directory/directory.module";
import { EmployeeRecordsModule } from "./modules/employee-records/employee-records.module";
import { EmployeeFieldsModule } from "./modules/employee-fields/employee-fields.module";
import { WorkflowsModule } from "./modules/workflows/workflows.module";
import { EmployeeRewardsModule } from "./modules/employee-rewards/employee-rewards.module";
import { EmployeeDisciplinesModule } from "./modules/employee-disciplines/employee-disciplines.module";
import { EmployeeWelfareModule } from "./modules/employee-welfare/employee-welfare.module";
import { SalaryProfilesModule } from "./modules/salary-profiles/salary-profiles.module";
import { ContractsModule } from "./modules/contracts/contracts.module";
import { WorkHistoryModule } from "./modules/work-history/work-history.module";
import { PersonnelDecisionsModule } from "./modules/personnel-decisions/personnel-decisions.module";
import { LeaveCalendarModule } from "./modules/leave-calendar/leave-calendar.module";
import { ProposalsModule } from "./modules/proposals/proposals.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { TwoFactorModule } from "./modules/two-factor/two-factor.module";
import { ShiftsModule } from "./modules/shifts/shifts.module";
import { PayrollModule } from "./modules/payroll/payroll.module";
import { PostsModule } from "./modules/posts/posts.module";
import { ReportsModule } from "./modules/reports/reports.module";
import { UserPreferencesModule } from "./modules/user-preferences/user-preferences.module";

@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")],
      isGlobal: true
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: Number(config.get("THROTTLE_TTL_MS") ?? 60_000),
          limit: Number(config.get("THROTTLE_LIMIT") ?? 600)
        }
      ]
    }),
    PrismaModule,
    QueueModule,
    FilesModule,
    PiiModule,
    ImportExportModule,
    AuditModule,
    DataScopeModule,
    AuthModule,
    AccountAccessModule,
    AdminSettingsModule,
    AuditLogsModule,
    HealthModule,
    EmployeesModule,
    EmployeeTransferModule,
    PostsModule,
    AnnouncementsModule,
    ApprovalsModule,
    LeaveRequestsModule,
    RequestsModule,
    LeaveModule,
    AttendanceRequestsModule,
    DelegationsModule,
    DirectoryModule,
    EmployeeRecordsModule,
    EmployeeFieldsModule,
    WorkflowsModule,
    EmployeeRewardsModule,
    EmployeeDisciplinesModule,
    EmployeeWelfareModule,
    SalaryProfilesModule,
    ContractsModule,
    WorkHistoryModule,
    PersonnelDecisionsModule,
    ProposalsModule,
    LeaveCalendarModule,
    AttendanceModule,
    DeviceAuthModule,
    PayrollModule,
    ReportsModule,
    UserPreferencesModule,
    NotificationsModule,
    TwoFactorModule,
    ShiftsModule
  ],
  // Global guards run in this order: rate limit first so rejected tokens still count, then
  // authentication. Every route requires a verified session unless it is marked @Public().
  providers: [
    { provide: APP_GUARD, useClass: SessionThrottlerGuard },
    { provide: APP_GUARD, useExisting: JwtAuthGuard }
  ]
})
export class AppModule {}
