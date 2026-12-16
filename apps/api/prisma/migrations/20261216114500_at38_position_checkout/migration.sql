-- Empty on existing shifts. Only explicitly selected positions can receive a checkout.
ALTER TABLE "Shift" ADD COLUMN "autoCheckoutPositionIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
