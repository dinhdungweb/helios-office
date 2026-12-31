ALTER TABLE "AttendanceLocation"
  ADD COLUMN "ddnsHost" TEXT,
  ADD COLUMN "ddnsAddresses" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "ddnsCheckedAt" TIMESTAMP(3),
  ADD COLUMN "ddnsError" TEXT;
