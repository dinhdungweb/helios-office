ALTER TABLE "PayrollCycle" ADD COLUMN "application" JSONB;

CREATE TABLE "PayrollCycleMember" (
    "payrollCycleId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    CONSTRAINT "PayrollCycleMember_pkey" PRIMARY KEY ("payrollCycleId", "employeeId")
);

CREATE INDEX "PayrollCycleMember_employeeId_idx" ON "PayrollCycleMember"("employeeId");

ALTER TABLE "PayrollCycleMember"
    ADD CONSTRAINT "PayrollCycleMember_payrollCycleId_fkey" FOREIGN KEY ("payrollCycleId") REFERENCES "PayrollCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "PayrollCycleMember_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
