ALTER TABLE "LeaveBalanceTransaction" ADD COLUMN "effectiveDate" DATE, ADD COLUMN "category" TEXT;
CREATE TABLE "LeaveManualEntry" (
 "id" TEXT NOT NULL, "employeeId" TEXT NOT NULL, "year" INTEGER NOT NULL,
 "effectiveDate" DATE NOT NULL, "category" TEXT NOT NULL, "amount" DECIMAL(6,2) NOT NULL,
 "note" TEXT NOT NULL DEFAULT '', "appliedAmount" DECIMAL(6,2) NOT NULL DEFAULT 0,
 "deletedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "LeaveManualEntry_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "LeaveManualEntry_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "LeaveManualEntry_employeeId_year_idx" ON "LeaveManualEntry"("employeeId", "year");
CREATE INDEX "LeaveManualEntry_effectiveDate_deletedAt_idx" ON "LeaveManualEntry"("effectiveDate", "deletedAt");
