CREATE TABLE "AbsenceReason" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "description" TEXT NOT NULL DEFAULT '',
    "departmentIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "positionIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "accountIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT NOT NULL,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "maximum" INTEGER,
    "period" TEXT NOT NULL,
    "requiredPunches" BOOLEAN NOT NULL,
    "paid" BOOLEAN NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false
);
CREATE UNIQUE INDEX "AbsenceReason_name_key" ON "AbsenceReason"("name");
