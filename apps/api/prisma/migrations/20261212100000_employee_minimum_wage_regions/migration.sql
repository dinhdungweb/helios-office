CREATE TABLE "EmployeeMinimumWageRegion" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "amount" DECIMAL(20,2) NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmployeeMinimumWageRegion_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "EmployeeMinimumWageRegion_amount_check" CHECK ("amount" >= 0)
);
CREATE UNIQUE INDEX "EmployeeMinimumWageRegion_name_key" ON "EmployeeMinimumWageRegion"("name");
ALTER TABLE "Employee" ADD COLUMN "minimumWageRegionId" TEXT;
CREATE INDEX "Employee_minimumWageRegionId_idx" ON "Employee"("minimumWageRegionId");
ALTER TABLE "Employee" ADD CONSTRAINT "Employee_minimumWageRegionId_fkey" FOREIGN KEY ("minimumWageRegionId") REFERENCES "EmployeeMinimumWageRegion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
