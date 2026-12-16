ALTER TABLE "AttendanceRecalcJob" ADD COLUMN "overtimeReportFormula" TEXT;
CREATE INDEX "AttendanceRecalcJob_completed_template_idx"
    ON "AttendanceRecalcJob" ("finishedAt" DESC, "createdAt" DESC, "id" DESC)
    WHERE "status" = 'done' AND "overtimeReportFormula" IS NOT NULL;
