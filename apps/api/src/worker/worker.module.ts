import { MailResendScheduler } from "../modules/admin-settings/mail-resend.scheduler";
import { ContractWarningScheduler } from "./contract-warning.scheduler";
import { AttendanceDailyScheduler } from "./attendance-daily.scheduler";
import { AttendanceDdnsScheduler } from "./attendance-ddns.scheduler";
import {EmployeeFieldsModule} from "../modules/employee-fields/employee-fields.module";
import { ShiftPlanApprovalsModule } from "../modules/shifts/shift-plan-approvals.module";
import { PayrollCalculationModule } from "../modules/payroll/payroll-calculation.module";
import { PayrollCalculationProcessor } from "./payroll-calculation.processor";
import { AssignmentAutoAttendanceScheduler } from "./assignment-auto-attendance.scheduler";
import { AccountActivationScheduler } from "./account-activation.scheduler";
import { AccountAccessModule } from "../modules/account-access/account-access.module";
import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { resolve } from "node:path";
import { AuditModule } from "../common/audit/audit.module";
import { DataScopeModule } from "../common/data-scope/data-scope.module";
import { FilesModule } from "../common/files/files.module";
import { PiiModule } from "../common/pii/pii.module";
import { ImportExportModule } from "../common/import-export/import-export.module";
import { PrismaModule } from "../common/prisma/prisma.module";
import { QueueModule } from "../common/queue/queue.module";
import { AdminSettingsModule } from "../modules/admin-settings/admin-settings.module";
import { AttendanceCalculationModule } from "../modules/attendance/attendance-calculation.module";
import { AttendanceReminderModule } from "../modules/attendance/attendance-reminder.module";
import { AttendanceTransferModule } from "../modules/attendance/attendance-transfer.module";
import { EmployeeTransferModule } from "../modules/employees/employee-transfer.module";
import { EmployeeLifecycleModule } from "../modules/employees/employee-lifecycle.module";
import { LeaveAccrualModule } from "../modules/leave/leave-accrual.module";
import { ApprovalsModule } from "../modules/approvals/approvals.module";
import { PayrollApprovalsModule } from "../modules/payroll/payroll-approvals.module";
import { AttendanceRequestsModule } from "../modules/attendance-requests/attendance-requests.module";
import { LeaveModule } from "../modules/leave/leave.module";
import { ProposalsModule } from "../modules/proposals/proposals.module";
import { NotificationsModule } from "../modules/notifications/notifications.module";
import { NotificationDeliveryService } from "../modules/notifications/notification-delivery.service";
import { AttendanceRecalcProcessor } from "./attendance-recalc.processor";
import { EmployeeSyncProcessor } from "./employee-sync.processor";
import { AttendanceReminderScheduler } from "./attendance-reminder.scheduler";
import { AttendanceRequestsLockScheduler } from "./attendance-requests-lock.scheduler";
import { EmailProcessor } from "./email.processor";
import { ImportExportProcessor } from "./import-export.processor";
import { NotificationsProcessor } from "./notifications.processor";
import { RealtimeEmitter } from "./realtime-emitter.service";
import { WorkerRuntime } from "./worker-runtime.service";
import { FileCleanupService } from "./file-cleanup.service";
import { LeaveAccrualScheduler } from "./leave-accrual.scheduler";
import { ApprovalOverdueScheduler } from "./approval-overdue.scheduler";
import { PersonnelDecisionScheduler } from "./personnel-decision.scheduler";
import { ProfileChangesModule } from "../modules/employees/profile-changes.module";
import { PersonnelDecisionsModule } from "../modules/personnel-decisions/personnel-decisions.module";
import { ContractsModule } from "../modules/contracts/contracts.module";
import { PayrollPayslipNoticeScheduler } from "./payroll-payslip-notice.scheduler";
import { PayrollModule } from "../modules/payroll/payroll.module";
import { PayrollTemplateScheduler } from "./payroll-template.scheduler";
import { ContractExpiryScheduler } from "./contract-expiry.scheduler";
import { EmployeeTerminationScheduler } from "./employee-termination.scheduler";

// Root module of the background worker process (src/worker.ts). No HTTP server: it consumes the
// BullMQ queues the API produces into. AdminSettingsModule provides the SMTP settings for email.
@Module({
  imports: [
    ConfigModule.forRoot({
      envFilePath: [resolve(process.cwd(), ".env"), resolve(process.cwd(), "../../.env")],
      isGlobal: true
    }),
    PrismaModule,
    AccountAccessModule,
    QueueModule,
    AuditModule,
    // AdminSettingsModule pulls in AuthModule, whose AuthController needs the global DataScopeService.
    DataScopeModule,
    AdminSettingsModule,
    // Imports/exports: the jobs, their handlers and the object storage they read and write.
    FilesModule,
    PiiModule,
    EmployeeFieldsModule,
    ImportExportModule,
    EmployeeTransferModule,
    EmployeeLifecycleModule,
    AttendanceCalculationModule,
    AttendanceTransferModule,
    AttendanceReminderModule,
    LeaveAccrualModule,
    // AP-21: the approval engine with every request type, so an overdue step approved by the
    // system runs the same follow-up (leave balance, timesheet) as one approved by a person.
    ApprovalsModule,
    PayrollApprovalsModule,
    ShiftPlanApprovalsModule,
    PayrollCalculationModule,
    PayrollModule,
    NotificationsModule,
    LeaveModule,
    AttendanceRequestsModule,
    ProposalsModule,
    // HR-19: approved decisions applied on their effective date.
    PersonnelDecisionsModule,
    ProfileChangesModule,
    ContractsModule
  ],
  providers: [AttendanceDdnsScheduler, MailResendScheduler, AttendanceDailyScheduler, PayrollTemplateScheduler, PayrollCalculationProcessor, AssignmentAutoAttendanceScheduler, AccountActivationScheduler, WorkerRuntime, RealtimeEmitter, NotificationDeliveryService, NotificationsProcessor, EmailProcessor, ImportExportProcessor, AttendanceRecalcProcessor, EmployeeSyncProcessor, FileCleanupService, AttendanceReminderScheduler, AttendanceRequestsLockScheduler, LeaveAccrualScheduler, ApprovalOverdueScheduler, PersonnelDecisionScheduler, EmployeeTerminationScheduler, ContractWarningScheduler, ContractExpiryScheduler, PayrollPayslipNoticeScheduler],
  exports: [WorkerRuntime]
})
export class WorkerModule {}
