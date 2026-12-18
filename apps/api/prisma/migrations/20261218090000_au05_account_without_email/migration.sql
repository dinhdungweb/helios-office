-- AU-05: like 1Office, an account can be provisioned for a profile without email.
ALTER TABLE "UserAccount" ALTER COLUMN "email" DROP NOT NULL;
