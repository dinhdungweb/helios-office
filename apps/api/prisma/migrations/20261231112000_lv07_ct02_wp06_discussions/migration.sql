-- Existing messages remain plain text, including any literal HTML.
ALTER TABLE "ContractComment" ADD COLUMN "bodyHtml" TEXT;
ALTER TABLE "ContractAppendixComment" ADD COLUMN "bodyHtml" TEXT;
ALTER TABLE "Comment" ADD COLUMN "bodyHtml" TEXT;
CREATE INDEX "Comment_postId_createdAt_idx" ON "Comment"("postId", "createdAt");
