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
CREATE TABLE "EmployeeWageAssignment" (
  "employeeId" TEXT PRIMARY KEY REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "regionId" TEXT NOT NULL REFERENCES "EmployeeMinimumWageRegion"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "EmployeeWageAssignment_regionId_idx" ON "EmployeeWageAssignment"("regionId");
