-- Existing comments are roots. A reply cannot reference another post, even on direct writes.
ALTER TABLE "Comment"
    ADD COLUMN "parentId" TEXT,
    ADD COLUMN "editedAt" TIMESTAMP(3),
    ADD COLUMN "deletedAt" TIMESTAMP(3),
    ADD CONSTRAINT "Comment_not_own_parent" CHECK ("parentId" <> "id");

CREATE UNIQUE INDEX "Comment_postId_id_key" ON "Comment"("postId", "id");
CREATE INDEX "Comment_postId_parentId_idx" ON "Comment"("postId", "parentId");
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_postId_parentId_fkey"
    FOREIGN KEY ("postId", "parentId") REFERENCES "Comment"("postId", "id")
    ON DELETE RESTRICT ON UPDATE NO ACTION;
