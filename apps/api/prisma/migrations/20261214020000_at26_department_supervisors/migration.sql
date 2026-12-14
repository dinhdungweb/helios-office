ALTER TABLE "Department"
  ADD COLUMN "supervisorIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "supervisorsConfigured" BOOLEAN NOT NULL DEFAULT false;
