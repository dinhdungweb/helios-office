-- AT-39: viewers of attendance reports.
CREATE TABLE "AttendanceReportViewer" (
    "id" TEXT NOT NULL,
    "reportKey" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AttendanceReportViewer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AttendanceReportViewer_reportKey_employeeId_key" ON "AttendanceReportViewer"("reportKey", "employeeId");
CREATE INDEX "AttendanceReportViewer_employeeId_idx" ON "AttendanceReportViewer"("employeeId");

ALTER TABLE "AttendanceReportViewer" ADD CONSTRAINT "AttendanceReportViewer_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
