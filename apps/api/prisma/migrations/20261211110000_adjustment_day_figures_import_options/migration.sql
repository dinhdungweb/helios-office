ALTER TABLE "AttendanceAdjustment" ADD COLUMN "workedMinutes" INTEGER, ADD COLUMN "lateMinutes" INTEGER, ADD COLUMN "earlyMinutes" INTEGER;
ALTER TABLE "ImportJob" ADD COLUMN "options" JSONB;
