BEGIN;
CREATE TABLE "ShiftAssignmentPlan" (
 "id" TEXT NOT NULL, "title" TEXT NOT NULL, "config" JSONB NOT NULL, "scope" JSONB NOT NULL,
 "from" DATE NOT NULL, "to" DATE, "active" BOOLEAN NOT NULL DEFAULT true,
 "createdById" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL, CONSTRAINT "ShiftAssignmentPlan_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ShiftAssignmentPlan_active_from_idx" ON "ShiftAssignmentPlan"("active", "from");
COMMIT;
