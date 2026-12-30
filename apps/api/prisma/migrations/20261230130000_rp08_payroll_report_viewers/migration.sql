-- RP-08: viewers of payroll reports.
CREATE TABLE "PayrollReportViewer" (
    "id" TEXT NOT NULL,
    "reportKey" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayrollReportViewer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PayrollReportViewer_reportKey_employeeId_key" ON "PayrollReportViewer"("reportKey", "employeeId");
CREATE INDEX "PayrollReportViewer_employeeId_idx" ON "PayrollReportViewer"("employeeId");

ALTER TABLE "PayrollReportViewer" ADD CONSTRAINT "PayrollReportViewer_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
