CREATE TABLE "AutomaticAttendanceRule" (
  "id" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "startDate" DATE,
  "endDate" DATE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AutomaticAttendanceRule_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AutomaticAttendanceRule_dates_check" CHECK ("startDate" IS NULL OR "endDate" IS NULL OR "startDate" <= "endDate")
);
CREATE INDEX "AutomaticAttendanceRule_employeeId_startDate_endDate_idx" ON "AutomaticAttendanceRule"("employeeId", "startDate", "endDate");
ALTER TABLE "AutomaticAttendanceRule" ADD CONSTRAINT "AutomaticAttendanceRule_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
