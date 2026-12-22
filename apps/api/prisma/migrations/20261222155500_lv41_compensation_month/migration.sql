ALTER TABLE "LeaveBalanceTransaction" ADD COLUMN "compensatoryMinutes" DECIMAL(10,2);
CREATE TABLE "CompensationMonthClose" (
    "employeeId" TEXT NOT NULL,
    "leaveTypeId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "totals" JSONB NOT NULL,
    "closedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedBy" TEXT NOT NULL,
    CONSTRAINT "CompensationMonthClose_pkey" PRIMARY KEY ("employeeId", "leaveTypeId", "month")
);
CREATE INDEX "CompensationMonthClose_leaveTypeId_month_idx" ON "CompensationMonthClose"("leaveTypeId", "month");
ALTER TABLE "Holiday" ADD COLUMN "repeatUntil" INTEGER;
ALTER TABLE "Holiday"
  ADD COLUMN "departmentIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "positionIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "jobTitleIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "exceptional" BOOLEAN NOT NULL DEFAULT false;
