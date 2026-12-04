ALTER TABLE "UserAccount" ADD COLUMN "username" TEXT, ADD COLUMN "activationScheduledAt" TIMESTAMP(3);
CREATE UNIQUE INDEX "UserAccount_username_key" ON "UserAccount"("username");
CREATE INDEX "UserAccount_activationScheduledAt_idx" ON "UserAccount"("activationScheduledAt");
