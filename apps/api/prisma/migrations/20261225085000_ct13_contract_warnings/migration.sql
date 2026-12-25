CREATE TABLE "ContractWarning" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "definition" JSONB NOT NULL,
    "editor" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "scannedAt" TIMESTAMP(3),
    "deliveredOn" TEXT,
    "matches" JSONB NOT NULL DEFAULT '{}',
    CONSTRAINT "ContractWarning_pkey" PRIMARY KEY ("id")
);
