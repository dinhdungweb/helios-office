CREATE TABLE "ContractComponentSettings" (
    "id" TEXT NOT NULL,
    "amount" TEXT,
    "unit" TEXT,
    "taxSpecified" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContractComponentSettings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ContractComponentSettings_id_fkey" FOREIGN KEY ("id") REFERENCES "SalaryComponent"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "ContractCatalogImport" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3) NOT NULL,
    "fileName" TEXT NOT NULL,
    "total" INTEGER NOT NULL,
    "imported" INTEGER NOT NULL,
    "failed" INTEGER NOT NULL,
    "skipped" INTEGER NOT NULL,
    "payload" TEXT NOT NULL,
    CONSTRAINT "ContractCatalogImport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ContractCatalogImport_kind_createdAt_idx" ON "ContractCatalogImport"("kind", "createdAt");
