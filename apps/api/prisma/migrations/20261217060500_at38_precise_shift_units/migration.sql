-- Preserve the configured units for imports and computation. Existing rows keep their value.
ALTER TABLE "Shift" ADD COLUMN "sourceWorkUnits" DECIMAL(7, 5);
