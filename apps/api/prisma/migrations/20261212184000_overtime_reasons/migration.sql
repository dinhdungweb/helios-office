CREATE TABLE "OvertimeReason" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "maximum" INTEGER,
    "period" TEXT NOT NULL,
    "requiredPunches" BOOLEAN NOT NULL,
    "departmentIds" TEXT[],
    "positionIds" TEXT[],
    "accountIds" TEXT[],
    "description" TEXT NOT NULL DEFAULT '',
    "breaks" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "OvertimeReason_name_key" ON "OvertimeReason"("name");
