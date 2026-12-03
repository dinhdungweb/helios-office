ALTER TABLE "PayrollCycle" ADD COLUMN "deletedAt" TIMESTAMP(3);

DROP INDEX "PayrollCycle_templateId_periodStart_key";
CREATE UNIQUE INDEX "PayrollCycle_active_template_period_key"
    ON "PayrollCycle"("templateId", "periodStart") WHERE "deletedAt" IS NULL;
