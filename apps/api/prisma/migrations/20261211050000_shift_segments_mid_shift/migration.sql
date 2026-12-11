-- AT-30: shifts with several work segments and the mid-shift settings.
ALTER TABLE "Shift" ADD COLUMN "segments" JSONB;
ALTER TABLE "Shift" ADD COLUMN "midShiftPunchRequired" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Shift" ADD COLUMN "midShiftOvertimeMode" TEXT NOT NULL DEFAULT 'reject';
ALTER TABLE "Shift" ADD COLUMN "midShiftLateEarly" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Shift" ADD COLUMN "midShiftCheckoutWindowMinutes" INTEGER;
ALTER TABLE "Shift" ADD COLUMN "midShiftCheckinWindowMinutes" INTEGER;
