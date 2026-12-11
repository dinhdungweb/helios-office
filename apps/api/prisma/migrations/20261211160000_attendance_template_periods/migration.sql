CREATE TABLE "AttendanceTemplatePeriod" (
  "templateId" TEXT NOT NULL,
  "month" TEXT NOT NULL,
  "from" DATE NOT NULL,
  "to" DATE NOT NULL,
  "employeeIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "lockedAt" TIMESTAMP(3),
  "lockedById" TEXT,
  "requestsLockedAt" TIMESTAMP(3),
  "requestsLockedById" TEXT,
  "snapshot" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "AttendanceTemplatePeriod_pkey" PRIMARY KEY ("templateId", "month"),
  CONSTRAINT "AttendanceTemplatePeriod_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "AttendanceTemplate"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "AttendanceTemplatePeriod_from_to_idx" ON "AttendanceTemplatePeriod"("from", "to");
CREATE INDEX "AttendanceTemplatePeriod_employeeIds_idx" ON "AttendanceTemplatePeriod" USING GIN ("employeeIds");
