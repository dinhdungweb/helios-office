CREATE TABLE "InsuranceMovement" (
    "id" TEXT PRIMARY KEY,
    "employeeId" TEXT NOT NULL REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "kind" TEXT NOT NULL CHECK ("kind" IN ('increase', 'decrease')),
    "effectiveDate" DATE NOT NULL,
    "createdByAccountId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "InsuranceMovement_employeeId_effectiveDate_kind_key" ON "InsuranceMovement"("employeeId", "effectiveDate", "kind");
CREATE INDEX "InsuranceMovement_kind_effectiveDate_idx" ON "InsuranceMovement"("kind","effectiveDate");
