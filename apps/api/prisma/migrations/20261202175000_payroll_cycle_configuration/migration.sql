ALTER TABLE "PayrollCycle"
    ADD COLUMN "configurationKeyword" TEXT,
    ADD COLUMN "showPayslip" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "configuration" JSONB;
