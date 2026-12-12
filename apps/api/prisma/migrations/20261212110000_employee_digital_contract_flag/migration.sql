ALTER TABLE "Employee" ADD COLUMN "isDigitalContract" BOOLEAN NOT NULL DEFAULT false;

-- The existing create form stored this exact JSON boolean. Do not infer from
-- account presence, contracts, certificate status, strings or other JSON keys.
UPDATE "Employee"
SET "isDigitalContract" = true
WHERE "profileData" -> 'isDigitalContract' = 'true'::jsonb;
