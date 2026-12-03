CREATE TABLE "PayrollSecondaryAssignment" (
  "id" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "departmentId" TEXT NOT NULL,
  "startsOn" DATE NOT NULL,
  "endsOn" DATE,
  CONSTRAINT "PayrollSecondaryAssignment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PayrollSecondaryAssignment_dates_check" CHECK ("endsOn" IS NULL OR "endsOn" >= "startsOn"),
  CONSTRAINT "PayrollSecondaryAssignment_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "PayrollSecondaryAssignment_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "PayrollSecondaryAssignment_employeeId_departmentId_startsOn_key" ON "PayrollSecondaryAssignment"("employeeId", "departmentId", "startsOn");
CREATE INDEX "PayrollSecondaryAssignment_departmentId_startsOn_endsOn_idx" ON "PayrollSecondaryAssignment"("departmentId", "startsOn", "endsOn");
