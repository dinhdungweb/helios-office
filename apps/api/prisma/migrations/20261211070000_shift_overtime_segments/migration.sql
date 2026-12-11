-- AT-30: fixed overtime windows of a shift ("Ca làm thêm") and the date their minutes count on.
ALTER TABLE "Shift" ADD COLUMN "overtimeSegments" JSONB;
ALTER TABLE "Shift" ADD COLUMN "overtimeOnShiftDate" BOOLEAN NOT NULL DEFAULT false;
