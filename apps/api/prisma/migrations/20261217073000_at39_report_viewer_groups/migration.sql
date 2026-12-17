CREATE TABLE "AttendanceReportViewerGroup" (
    "reportKey" TEXT NOT NULL,
    "groupKey" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AttendanceReportViewerGroup_pkey" PRIMARY KEY ("reportKey", "groupKey")
);
