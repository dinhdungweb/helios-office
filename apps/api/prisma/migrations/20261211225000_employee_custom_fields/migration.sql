CREATE TABLE "EmployeeField" (
  "id" TEXT NOT NULL, "name" TEXT NOT NULL, "type" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true, "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "version" INTEGER NOT NULL DEFAULT 1, "definition" TEXT NOT NULL,
  "createdById" TEXT NOT NULL, "updatedById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmployeeField_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "EmployeeField_active_sortOrder_idx" ON "EmployeeField"("active", "sortOrder");
CREATE TABLE "EmployeeCustomFieldValue" (
  "employeeId" TEXT NOT NULL, "fieldId" TEXT NOT NULL, "value" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "EmployeeCustomFieldValue_pkey" PRIMARY KEY ("employeeId", "fieldId"),
  CONSTRAINT "EmployeeCustomFieldValue_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "EmployeeCustomFieldValue_fieldId_fkey" FOREIGN KEY ("fieldId") REFERENCES "EmployeeField"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "EmployeeCustomFieldValue_fieldId_idx" ON "EmployeeCustomFieldValue"("fieldId");
