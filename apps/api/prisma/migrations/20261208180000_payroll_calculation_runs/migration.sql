CREATE TABLE "PayrollCalculationRun" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "payrollCycleId" TEXT NOT NULL REFERENCES "PayrollCycle"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "requestedById" TEXT NOT NULL REFERENCES "UserAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "status" TEXT NOT NULL DEFAULT 'queued' CHECK ("status" IN ('queued','running','completed','failed')),
  "targets" JSONB NOT NULL,
  "processed" JSONB NOT NULL DEFAULT '[]',
  "errors" JSONB NOT NULL DEFAULT '[]',
  "total" INTEGER NOT NULL CHECK ("total" >= 0),
  "completed" INTEGER NOT NULL DEFAULT 0 CHECK ("completed" >= 0),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "startedAt" TIMESTAMP(3), "finishedAt" TIMESTAMP(3)
);
CREATE INDEX "PayrollCalculationRun_payrollCycleId_createdAt_idx" ON "PayrollCalculationRun"("payrollCycleId", "createdAt");
CREATE UNIQUE INDEX "PayrollCalculationRun_one_active_cycle" ON "PayrollCalculationRun"("payrollCycleId") WHERE "status" IN ('queued', 'running');
