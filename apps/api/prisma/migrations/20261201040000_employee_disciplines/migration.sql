CREATE TYPE "EmployeeDisciplineExecution" AS ENUM ('settled', 'payroll');

CREATE TABLE "EmployeeDiscipline" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "penaltyId" TEXT,
    "penaltyName" TEXT NOT NULL,
    "decisionNumber" TEXT NOT NULL,
    "decisionDate" DATE NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "issuingAuthority" TEXT,
    "reason" TEXT,
    "compensation" TEXT,
    "execution" "EmployeeDisciplineExecution",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeDiscipline_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EmployeeDiscipline_compensation_execution_check" CHECK (("compensation" IS NULL) = ("execution" IS NULL))
);

CREATE UNIQUE INDEX "EmployeeDiscipline_employeeId_decisionNumber_key" ON "EmployeeDiscipline"("employeeId", "decisionNumber");
CREATE INDEX "EmployeeDiscipline_employeeId_effectiveDate_createdAt_idx" ON "EmployeeDiscipline"("employeeId", "effectiveDate", "createdAt");
CREATE INDEX "EmployeeDiscipline_penaltyId_idx" ON "EmployeeDiscipline"("penaltyId");

ALTER TABLE "EmployeeDiscipline" ADD CONSTRAINT "EmployeeDiscipline_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EmployeeDiscipline" ADD CONSTRAINT "EmployeeDiscipline_penaltyId_fkey" FOREIGN KEY ("penaltyId") REFERENCES "InternalPenalty"("id") ON DELETE SET NULL ON UPDATE CASCADE;
