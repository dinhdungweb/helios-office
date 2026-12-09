ALTER TABLE "AttendanceTemplate"
  ADD COLUMN "displayColumns" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "viewerRules" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN "includeSecondary" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "calculationFrom" TEXT;
