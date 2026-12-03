ALTER TABLE "PayrollCycle"
    ADD COLUMN "importedKind" TEXT,
    ADD COLUMN "importFingerprint" TEXT,
    ADD COLUMN "importedColumns" JSONB;

CREATE UNIQUE INDEX "PayrollCycle_importFingerprint_key" ON "PayrollCycle"("importFingerprint");

ALTER TABLE "PayrollItem"
    ALTER COLUMN "grossAmount" DROP NOT NULL,
    ALTER COLUMN "netAmount" DROP NOT NULL,
    ADD COLUMN "amountsCipher" TEXT,
    ADD COLUMN "importedDataCipher" TEXT;

ALTER TABLE "PayrollItem" ADD CONSTRAINT "PayrollItem_amounts_check"
    CHECK (("amountsCipher" IS NULL AND "netAmount" IS NOT NULL) OR
           ("amountsCipher" IS NOT NULL AND "grossAmount" IS NULL AND "netAmount" IS NULL));
