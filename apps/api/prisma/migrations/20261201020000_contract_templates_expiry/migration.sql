CREATE TABLE "ContractTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "contractTypeId" TEXT,
    "fileId" TEXT NOT NULL,
    "status" "JobCatalogStatus" NOT NULL DEFAULT 'active',
    "fields" TEXT[] NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContractTemplate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ContractTemplate_name_key" ON "ContractTemplate"("name");
CREATE UNIQUE INDEX "ContractTemplate_fileId_key" ON "ContractTemplate"("fileId");
CREATE INDEX "ContractTemplate_contractTypeId_status_idx" ON "ContractTemplate"("contractTypeId", "status");

ALTER TABLE "ContractTemplate" ADD CONSTRAINT "ContractTemplate_contractTypeId_fkey" FOREIGN KEY ("contractTypeId") REFERENCES "ContractType"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ContractTemplate" ADD CONSTRAINT "ContractTemplate_fileId_fkey" FOREIGN KEY ("fileId") REFERENCES "StoredFile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "ContractExpiryReminder" (
    "contractId" TEXT NOT NULL,
    "endDate" DATE NOT NULL,
    "daysBefore" INTEGER NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContractExpiryReminder_pkey" PRIMARY KEY ("contractId", "endDate", "daysBefore"),
    CONSTRAINT "ContractExpiryReminder_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "Contract"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
