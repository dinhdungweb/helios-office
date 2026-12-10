-- AT-41: timesheet display, automatic Chốt đơn and leave rounding settings.
ALTER TABLE "AttendancePolicy" ADD COLUMN "timesheetDisplay" TEXT NOT NULL DEFAULT 'shift_units';
ALTER TABLE "AttendancePolicy" ADD COLUMN "requestsLockMode" TEXT NOT NULL DEFAULT 'manual';
ALTER TABLE "AttendancePolicy" ADD COLUMN "requestsLockAfterDays" INTEGER NOT NULL DEFAULT 10;
ALTER TABLE "AttendancePolicy" ADD COLUMN "leaveRoundingDecimals" INTEGER NOT NULL DEFAULT 2;
