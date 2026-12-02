ALTER TABLE "PayrollCycle"
    ADD COLUMN "templateId" TEXT,
    ADD COLUMN "templateVersion" INTEGER;

ALTER TABLE "PayrollCycle"
    ADD CONSTRAINT "PayrollCycle_templateId_templateVersion_fkey"
    FOREIGN KEY ("templateId", "templateVersion") REFERENCES "PayrollTemplateVersion"("templateId", "number")
    MATCH FULL ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE UNIQUE INDEX "PayrollCycle_templateId_periodStart_key" ON "PayrollCycle"("templateId", "periodStart");
CREATE INDEX "PayrollCycle_templateId_templateVersion_idx" ON "PayrollCycle"("templateId", "templateVersion");
