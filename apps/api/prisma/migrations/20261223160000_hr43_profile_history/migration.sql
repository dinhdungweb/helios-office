ALTER TABLE "Contract" ADD COLUMN "displayName" TEXT;
CREATE TABLE "EmployeeImportedHistory" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "employeeId" TEXT NOT NULL REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "section" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "EmployeeImportedHistory_employeeId_section_key"
  ON "EmployeeImportedHistory"("employeeId", "section");
