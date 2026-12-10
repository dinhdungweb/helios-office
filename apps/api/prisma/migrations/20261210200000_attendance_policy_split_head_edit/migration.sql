-- AT-41: department heads may edit attendance; split timesheet rows on changes.
ALTER TABLE "AttendancePolicy" ADD COLUMN "departmentHeadCanEditAttendance" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AttendancePolicy" ADD COLUMN "timesheetSplit" TEXT[] DEFAULT ARRAY[]::TEXT[];
