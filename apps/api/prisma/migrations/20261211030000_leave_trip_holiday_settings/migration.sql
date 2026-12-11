ALTER TABLE "AttendancePolicy" ADD COLUMN "leaveOverridesBusinessTrip" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "unpaidLeaveCancelsHoliday" BOOLEAN NOT NULL DEFAULT false;
