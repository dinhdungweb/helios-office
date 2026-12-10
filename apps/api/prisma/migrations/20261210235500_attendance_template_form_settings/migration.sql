ALTER TABLE "AttendanceTemplate"
  ADD COLUMN "criteriaGroups" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "splitMode" TEXT NOT NULL DEFAULT 'none',
  ADD COLUMN "roundingStep" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "displayMode" TEXT NOT NULL DEFAULT 'default',
  ADD COLUMN "overtimeDailyLimit" TEXT NOT NULL DEFAULT 'default',
  ADD COLUMN "overtimeAnnualLimit" INTEGER,
  ADD COLUMN "reportNote" TEXT NOT NULL DEFAULT '';
