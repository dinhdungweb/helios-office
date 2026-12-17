-- LV-37: rules of a leave reason, as in 1Office. Existing types keep working without any new limit.
ALTER TABLE "LeaveType"
  ADD COLUMN "minDaysBefore" INTEGER,
  ADD COLUMN "maxDaysWeek" DECIMAL(6,2),
  ADD COLUMN "maxDaysMonth" DECIMAL(6,2),
  ADD COLUMN "maxDaysQuarter" DECIMAL(6,2),
  ADD COLUMN "maxDaysYear" DECIMAL(6,2),
  ADD COLUMN "departmentIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "positionIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "accountIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "requireAnnualUsed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "annualUsedThreshold" DECIMAL(6,2),
  ADD COLUMN "description" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "createdById" TEXT,
  ADD COLUMN "updatedById" TEXT;
