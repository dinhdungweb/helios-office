ALTER TABLE "PayrollProduct" ADD COLUMN "audience" JSONB;

CREATE TABLE "PayrollPiecework" (
  "id" TEXT PRIMARY KEY,
  "cycleId" TEXT NOT NULL REFERENCES "PayrollCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "employeeId" TEXT NOT NULL REFERENCES "Employee"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "productId" TEXT NOT NULL REFERENCES "PayrollProduct"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "typeId" TEXT NOT NULL,
  "typeName" TEXT NOT NULL,
  "productName" TEXT NOT NULL,
  "workDate" DATE NOT NULL,
  "dayKind" TEXT NOT NULL CHECK ("dayKind" IN ('weekday', 'weekend', 'holiday')),
  "quantity" DECIMAL(18,4) NOT NULL CHECK ("quantity" > 0),
  "unitPrice" DECIMAL(18,4) NOT NULL CHECK ("unitPrice" >= 0)
);
CREATE UNIQUE INDEX "PayrollPiecework_cycleId_employeeId_productId_typeId_workDate_key"
  ON "PayrollPiecework"("cycleId", "employeeId", "productId", "typeId", "workDate");

CREATE TABLE "PayrollConsolidation" (
  "id" TEXT PRIMARY KEY,
  "name" TEXT NOT NULL,
  "month" TEXT NOT NULL,
  "sources" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "PayrollPayslipNotice" (
  "cycleId" TEXT PRIMARY KEY REFERENCES "PayrollCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dispatchedAt" TIMESTAMP(3)
);
CREATE INDEX "PayrollPayslipNotice_dispatchedAt_createdAt_idx" ON "PayrollPayslipNotice"("dispatchedAt", "createdAt");
