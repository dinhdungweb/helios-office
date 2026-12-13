import { AttendanceTemplateSharesController } from "./attendance-template-shares.controller";
import { AttendanceTemplateSharesService } from "./attendance-template-shares.service";
import {AttendanceTemplatePersonalService} from "./attendance-template-personal.service";
import {AttendanceTemplatePersonalController} from "./attendance-template-personal.controller";
import { AttendanceTemplateController } from "./attendance-template.controller";
import { AttendanceReportsController } from "./attendance-reports.controller";
import { AttendanceEditAccess, AttendanceEditGuard } from "./attendance-edit-access";
import { AttendanceBoardService, AttendanceHistoryService } from "./attendance-history.service";
import { AttendanceReportsService } from "./attendance-reports.service";
import { AttendanceTemplateService } from "./attendance-template.service";
import {AttendanceTemplatePeriodService} from "./attendance-template-period.service";
import { AutomaticAttendanceController } from "./automatic-attendance.controller";
import { AutomaticAttendanceService } from "./automatic-attendance.service";
import { DeviceConnectorService } from "./device-connector.service";
import { Module } from "@nestjs/common";
import { AttendanceAdjustmentsService } from "./attendance-adjustments.service";
import { AttendanceController } from "./attendance.controller";
import { AttendanceDevicesController } from "./attendance-devices.controller";
import { AttendanceDevicesService } from "./attendance-devices.service";
import { AttendanceCheckInController } from "./attendance-check-in.controller";
import { AttendanceCheckInService } from "./attendance-check-in.service";
import { AttendanceLocationsController } from "./attendance-locations.controller";
import { AttendanceLocationsService } from "./attendance-locations.service";
import { AttendanceLogsService } from "./attendance-logs.service";
import { AttendanceCalculationModule } from "./attendance-calculation.module";
import { AttendanceReminderModule } from "./attendance-reminder.module";
import { AttendanceTransferModule } from "./attendance-transfer.module";
import { AttendanceService } from "./attendance.service";
import { AttendanceSyncGuard } from "./attendance-sync.guard";
import { CheckinPhotoFilePolicy } from "./checkin-photo-file.policy";
import { StandardWorkdayController } from "./standard-workdays.controller";
import { AuthModule } from "../auth/auth.module";

@Module({
  imports: [AuthModule, AttendanceCalculationModule, AttendanceTransferModule, AttendanceReminderModule],
  controllers: [AttendanceTemplateSharesController, AttendanceTemplatePersonalController,AttendanceReportsController, AttendanceTemplateController, AutomaticAttendanceController, AttendanceController, AttendanceCheckInController, AttendanceDevicesController, AttendanceLocationsController, StandardWorkdayController],
  providers: [AttendanceTemplateSharesService, AttendanceTemplatePersonalService,AttendanceEditAccess, AttendanceEditGuard, AttendanceHistoryService, AttendanceBoardService, AttendanceReportsService, AttendanceTemplateService, AttendanceTemplatePeriodService, AutomaticAttendanceService, DeviceConnectorService, AttendanceService, AttendanceAdjustmentsService, AttendanceDevicesService, AttendanceCheckInService, AttendanceLocationsService, AttendanceLogsService, AttendanceSyncGuard, CheckinPhotoFilePolicy]
})
export class AttendanceModule {}
