-- LV-34: overtime reasons become a managed catalogue like the other request reasons.
ALTER TABLE "OvertimeReason"
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "archived" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "createdById" TEXT,
  ADD COLUMN "updatedById" TEXT;
