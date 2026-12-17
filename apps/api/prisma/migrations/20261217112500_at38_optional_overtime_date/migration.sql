-- Preserve explicit false on existing shifts. A blank Trial field is distinct.
ALTER TABLE "Shift" ALTER COLUMN "overtimeOnShiftDate" DROP NOT NULL;
