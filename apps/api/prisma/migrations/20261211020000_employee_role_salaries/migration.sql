-- AlterTable
ALTER TABLE "AttendancePolicy" ADD COLUMN     "mobileSalaryFromMain" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "EmployeeRoleSalary" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "positionId" TEXT,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeRoleSalary_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeRoleSalaryLine" (
    "id" TEXT NOT NULL,
    "roleSalaryId" TEXT NOT NULL,
    "componentId" TEXT NOT NULL,
    "amount" TEXT NOT NULL,

    CONSTRAINT "EmployeeRoleSalaryLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmployeeRoleSalary_employeeId_kind_effectiveFrom_idx" ON "EmployeeRoleSalary"("employeeId", "kind", "effectiveFrom");

-- CreateIndex
CREATE INDEX "EmployeeRoleSalary_departmentId_idx" ON "EmployeeRoleSalary"("departmentId");

-- CreateIndex
CREATE INDEX "EmployeeRoleSalaryLine_roleSalaryId_idx" ON "EmployeeRoleSalaryLine"("roleSalaryId");

-- CreateIndex
CREATE INDEX "EmployeeRoleSalaryLine_componentId_idx" ON "EmployeeRoleSalaryLine"("componentId");

-- AddForeignKey
ALTER TABLE "EmployeeRoleSalary" ADD CONSTRAINT "EmployeeRoleSalary_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeRoleSalary" ADD CONSTRAINT "EmployeeRoleSalary_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeRoleSalary" ADD CONSTRAINT "EmployeeRoleSalary_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "JobPosition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeRoleSalaryLine" ADD CONSTRAINT "EmployeeRoleSalaryLine_roleSalaryId_fkey" FOREIGN KEY ("roleSalaryId") REFERENCES "EmployeeRoleSalary"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeRoleSalaryLine" ADD CONSTRAINT "EmployeeRoleSalaryLine_componentId_fkey" FOREIGN KEY ("componentId") REFERENCES "SalaryComponent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

