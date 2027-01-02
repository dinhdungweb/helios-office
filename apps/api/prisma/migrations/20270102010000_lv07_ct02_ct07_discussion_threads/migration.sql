-- Preserve historical comments as roots and use their original creation time as the first version.
-- Scope the parent FK to the same record, even if a client supplies a valid id from another thread.
BEGIN;

ALTER TABLE "RequestComment"
  ADD COLUMN "parentId" TEXT,
  ADD COLUMN "updatedAt" TIMESTAMP(3),
  ADD COLUMN "editedAt" TIMESTAMP(3),
  ADD COLUMN "deletedAt" TIMESTAMP(3),
  ADD CONSTRAINT "RequestComment_not_own_parent" CHECK ("parentId" <> "id");
UPDATE "RequestComment" SET "updatedAt" = "createdAt";
ALTER TABLE "RequestComment" ALTER COLUMN "updatedAt" SET NOT NULL, ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;
CREATE UNIQUE INDEX "RequestComment_requestId_id_key" ON "RequestComment"("requestId", "id");
CREATE INDEX "RequestComment_requestId_parentId_idx" ON "RequestComment"("requestId", "parentId");
ALTER TABLE "RequestComment" ADD CONSTRAINT "RequestComment_requestId_parentId_fkey"
  FOREIGN KEY ("requestId", "parentId") REFERENCES "RequestComment"("requestId", "id")
  ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "ContractComment"
  ADD COLUMN "parentId" TEXT,
  ADD COLUMN "updatedAt" TIMESTAMP(3),
  ADD COLUMN "editedAt" TIMESTAMP(3),
  ADD COLUMN "deletedAt" TIMESTAMP(3),
  ADD CONSTRAINT "ContractComment_not_own_parent" CHECK ("parentId" <> "id");
UPDATE "ContractComment" SET "updatedAt" = "createdAt";
ALTER TABLE "ContractComment" ALTER COLUMN "updatedAt" SET NOT NULL, ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;
CREATE UNIQUE INDEX "ContractComment_contractId_id_key" ON "ContractComment"("contractId", "id");
CREATE INDEX "ContractComment_contractId_parentId_idx" ON "ContractComment"("contractId", "parentId");
ALTER TABLE "ContractComment" ADD CONSTRAINT "ContractComment_contractId_parentId_fkey"
  FOREIGN KEY ("contractId", "parentId") REFERENCES "ContractComment"("contractId", "id")
  ON DELETE NO ACTION ON UPDATE NO ACTION;

ALTER TABLE "ContractAppendixComment"
  ADD COLUMN "parentId" TEXT,
  ADD COLUMN "updatedAt" TIMESTAMP(3),
  ADD COLUMN "editedAt" TIMESTAMP(3),
  ADD COLUMN "deletedAt" TIMESTAMP(3),
  ADD CONSTRAINT "ContractAppendixComment_not_own_parent" CHECK ("parentId" <> "id");
UPDATE "ContractAppendixComment" SET "updatedAt" = "createdAt";
ALTER TABLE "ContractAppendixComment" ALTER COLUMN "updatedAt" SET NOT NULL, ALTER COLUMN "updatedAt" SET DEFAULT CURRENT_TIMESTAMP;
CREATE UNIQUE INDEX "ContractAppendixComment_appendixId_id_key" ON "ContractAppendixComment"("appendixId", "id");
CREATE INDEX "ContractAppendixComment_appendixId_parentId_idx" ON "ContractAppendixComment"("appendixId", "parentId");
ALTER TABLE "ContractAppendixComment" ADD CONSTRAINT "ContractAppendixComment_appendixId_parentId_fkey"
  FOREIGN KEY ("appendixId", "parentId") REFERENCES "ContractAppendixComment"("appendixId", "id")
  ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT;
