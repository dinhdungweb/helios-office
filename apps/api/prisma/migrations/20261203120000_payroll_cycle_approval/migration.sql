ALTER TABLE "PayrollCycle"
  ADD COLUMN "lockedAt" TIMESTAMP(3),
  ADD COLUMN "publishedAt" TIMESTAMP(3),
  ADD COLUMN "approvalRequestId" TEXT;

CREATE UNIQUE INDEX "PayrollCycle_approvalRequestId_key" ON "PayrollCycle"("approvalRequestId");

ALTER TABLE "PayrollCycle"
  ADD CONSTRAINT "PayrollCycle_approvalRequestId_fkey"
  FOREIGN KEY ("approvalRequestId") REFERENCES "Request"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
