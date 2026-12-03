CREATE TABLE "PayrollPayslipMessage" (
  "id" TEXT NOT NULL,
  "payrollItemId" TEXT NOT NULL,
  "authorAccountId" TEXT NOT NULL,
  "fromHr" BOOLEAN NOT NULL,
  "bodyCipher" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PayrollPayslipMessage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PayrollPayslipMessage_payrollItemId_fkey" FOREIGN KEY ("payrollItemId") REFERENCES "PayrollItem"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "PayrollPayslipMessage_payrollItemId_createdAt_id_idx" ON "PayrollPayslipMessage"("payrollItemId", "createdAt", "id");
