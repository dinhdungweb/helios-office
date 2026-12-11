CREATE TABLE "EmployeeLabel" (
 "id" TEXT NOT NULL, "name" TEXT NOT NULL, "color" TEXT NOT NULL,
 "active" BOOLEAN NOT NULL DEFAULT true, "version" INTEGER NOT NULL DEFAULT 1,
 "sortOrder" INTEGER NOT NULL DEFAULT 0, "createdById" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "EmployeeLabel_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EmployeeLabel_name_key" ON "EmployeeLabel"("name");
CREATE TABLE "EmployeeLabelAssignment" (
 "employeeId" TEXT NOT NULL, "labelId" TEXT NOT NULL, "createdById" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "EmployeeLabelAssignment_pkey" PRIMARY KEY ("employeeId", "labelId"),
 CONSTRAINT "EmployeeLabelAssignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "EmployeeLabelAssignment_labelId_fkey" FOREIGN KEY ("labelId") REFERENCES "EmployeeLabel"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "EmployeeLabelAssignment_labelId_idx" ON "EmployeeLabelAssignment"("labelId");
CREATE TABLE "EmployeeLabelSelection" (
 "employeeId" TEXT NOT NULL, "version" INTEGER NOT NULL DEFAULT 1, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "EmployeeLabelSelection_pkey" PRIMARY KEY ("employeeId"),
 CONSTRAINT "EmployeeLabelSelection_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
