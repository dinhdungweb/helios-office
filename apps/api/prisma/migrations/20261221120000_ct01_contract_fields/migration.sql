ALTER TABLE "Contract" ADD COLUMN "jobLevelId" TEXT,
  ADD COLUMN "authorizationNumber" TEXT, ADD COLUMN "currencyCode" TEXT, ADD COLUMN "exchangeRate" TEXT;

CREATE TABLE "ContractComment" (
  "id" TEXT PRIMARY KEY,
  "contractId" TEXT NOT NULL REFERENCES "Contract"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "authorId" TEXT NOT NULL,
  "authorName" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ContractComment_contractId_createdAt_idx" ON "ContractComment"("contractId", "createdAt");
