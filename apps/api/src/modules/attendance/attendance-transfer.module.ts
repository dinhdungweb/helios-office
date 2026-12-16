import {AttendanceTemplateImports} from "./attendance-template-imports";
import { AutomaticExportHandler } from "./automatic-export.handler";
import { DeviceTransferHandler } from "./device-transfer.handler";
import { Module } from "@nestjs/common";
import { AttendanceCalculationModule } from "./attendance-calculation.module";
import { AttendanceConfirmationService } from "./attendance-confirmation.service";
import { AttendanceTimesheetService } from "./attendance-timesheet.service";
import { TimesheetExportHandler } from "./timesheet-export.handler";
import { AttendanceWorkdayImportHandler } from "./attendance-workday-import.handler";
import { AttendanceDayFieldsImportHandler } from "./attendance-day-fields-import.handler";
import { AttendanceOvertimeImportHandler } from "./attendance-overtime-import.handler";
import { AttendancePunchGridImportHandler, AttendancePunchLogImportHandler } from "./attendance-punch-import.handler";

// Timesheet reading and its Excel export (AT-16, AT-18, AT-24) without HTTP routes, so the worker
// process can build exports too; AttendanceModule and the worker both import it.
@Module({
  imports: [AttendanceCalculationModule],
  providers: [AttendanceTemplateImports, DeviceTransferHandler, AutomaticExportHandler, AttendanceTimesheetService, AttendanceConfirmationService, TimesheetExportHandler, AttendanceWorkdayImportHandler, AttendancePunchGridImportHandler, AttendancePunchLogImportHandler, AttendanceOvertimeImportHandler, AttendanceDayFieldsImportHandler],
  exports: [AttendanceTimesheetService, AttendanceConfirmationService]
})
export class AttendanceTransferModule {}
