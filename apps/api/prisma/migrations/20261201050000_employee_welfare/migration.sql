CREATE TABLE "EmployeeWelfareGrant" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "benefitId" TEXT NOT NULL,
    "benefitName" TEXT NOT NULL,
    "packageId" TEXT,
    "packageName" TEXT,
    "effectiveDate" DATE NOT NULL,
    "amount" TEXT NOT NULL,
    "paymentMethod" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeWelfareGrant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "EmployeeWelfareGrant_employeeId_benefitId_effectiveDate_key" ON "EmployeeWelfareGrant"("employeeId", "benefitId", "effectiveDate");
CREATE INDEX "EmployeeWelfareGrant_employeeId_effectiveDate_createdAt_idx" ON "EmployeeWelfareGrant"("employeeId", "effectiveDate", "createdAt");
ALTER TABLE "EmployeeWelfareGrant" ADD CONSTRAINT "EmployeeWelfareGrant_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
