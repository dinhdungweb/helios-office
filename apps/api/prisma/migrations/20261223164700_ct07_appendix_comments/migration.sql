CREATE TABLE "ContractAppendixComment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "appendixId" TEXT NOT NULL REFERENCES "ContractAppendix"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "authorId" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "ContractAppendixComment_appendixId_createdAt_idx" ON "ContractAppendixComment"("appendixId", "createdAt");
