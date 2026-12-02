-- AlterTable
ALTER TABLE "Contract" ADD COLUMN     "code" TEXT,
ADD COLUMN     "contractTypeId" TEXT,
ADD COLUMN     "createdById" TEXT,
ADD COLUMN     "departmentId" TEXT,
ADD COLUMN     "jobTitleId" TEXT,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "positionId" TEXT,
ADD COLUMN     "renewedFromId" TEXT,
ADD COLUMN     "signedDate" DATE,
ADD COLUMN     "signerId" TEXT,
ADD COLUMN     "terminatedAt" DATE,
ADD COLUMN     "terminationNote" TEXT,
ADD COLUMN     "terminationReason" TEXT,
ADD COLUMN     "workMode" TEXT,
ADD COLUMN     "workingHours" TEXT,
ADD COLUMN     "workplaceId" TEXT;

-- CreateTable
CREATE TABLE "ContractType" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "durationMonths" INTEGER,
    "isProbation" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "status" "JobCatalogStatus" NOT NULL DEFAULT 'active',
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContractType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContractAppendix" (
    "id" TEXT NOT NULL,
    "contractId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "signedDate" DATE,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "changes" JSONB,
    "note" TEXT,
    "salaryProfileId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ContractAppendix_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ContractType_code_key" ON "ContractType"("code");

-- CreateIndex
CREATE INDEX "ContractType_status_idx" ON "ContractType"("status");

-- CreateIndex
CREATE UNIQUE INDEX "ContractAppendix_code_key" ON "ContractAppendix"("code");

-- CreateIndex
CREATE INDEX "ContractAppendix_contractId_idx" ON "ContractAppendix"("contractId");

-- CreateIndex
CREATE UNIQUE INDEX "Contract_code_key" ON "Contract"("code");

-- AddForeignKey
ALTER TABLE "Contract" ADD CONSTRAINT "Contract_contractTypeId_fkey" FOREIGN KEY ("contractTypeId") REFERENCES "ContractType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContractAppendix" ADD CONSTRAINT "ContractAppendix_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Default contract types (HR edits them in Cài đặt nhân sự → Loại hợp đồng).
INSERT INTO "ContractType" ("id", "code", "name", "durationMonths", "isProbation", "updatedAt") VALUES
  ('ctype-probation', 'probation', 'Hợp đồng thử việc', 2, true, CURRENT_TIMESTAMP),
  ('ctype-fixed-term', 'fixed_term', 'Hợp đồng xác định thời hạn', 12, false, CURRENT_TIMESTAMP),
  ('ctype-indefinite', 'indefinite', 'Hợp đồng không xác định thời hạn', NULL, false, CURRENT_TIMESTAMP),
  ('ctype-part-time', 'part_time', 'Hợp đồng lao động bán thời gian', 12, false, CURRENT_TIMESTAMP),
  ('ctype-seasonal', 'seasonal', 'Hợp đồng thời vụ', 6, false, CURRENT_TIMESTAMP),
  ('ctype-service', 'service', 'Hợp đồng dịch vụ', NULL, false, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;

-- Existing contracts: type reference, a code, and only the stored statuses (expiry is read from dates).
UPDATE "Contract" c SET "contractTypeId" = t."id" FROM "ContractType" t WHERE c."contractTypeId" IS NULL AND (t."code" = c."type" OR (c."type" = 'official' AND t."code" = 'fixed_term'));
UPDATE "Contract" SET "status" = 'active' WHERE "status" NOT IN ('active', 'superseded', 'terminated');
WITH numbered AS (
  SELECT "id", EXTRACT(YEAR FROM "startDate")::int AS y, ROW_NUMBER() OVER (PARTITION BY EXTRACT(YEAR FROM "startDate") ORDER BY "createdAt", "id") AS n
  FROM "Contract" WHERE "code" IS NULL
)
UPDATE "Contract" c SET "code" = 'HĐ-' || numbered.y || '-' || LPAD(numbered.n::text, 4, '0') FROM numbered WHERE c."id" = numbered."id";
