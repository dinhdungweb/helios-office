CREATE TABLE "PayrollDataset" (
  "id" TEXT PRIMARY KEY, "templateId" TEXT, "cycleId" TEXT,
  "keyword" TEXT NOT NULL, "name" TEXT NOT NULL, "columns" JSONB NOT NULL,
  "rowsCipher" TEXT NOT NULL, "rowCount" INTEGER NOT NULL, "createdById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayrollDataset_owner_check" CHECK (num_nonnulls("templateId", "cycleId") = 1),
  CONSTRAINT "PayrollDataset_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "PayrollTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "PayrollDataset_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "PayrollCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PayrollDataset_templateId_keyword_key" ON "PayrollDataset"("templateId", "keyword");
CREATE UNIQUE INDEX "PayrollDataset_cycleId_keyword_key" ON "PayrollDataset"("cycleId", "keyword");
