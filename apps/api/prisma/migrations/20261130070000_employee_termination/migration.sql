CREATE TABLE "EmployeeTermination" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "requestId" TEXT,
    "lastWorkingDate" DATE NOT NULL,
    "reason" TEXT NOT NULL,
    "handover" TEXT,
    "snapshot" JSONB NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "lockedAccountId" TEXT,
    "accountLockedAt" TIMESTAMP(3),
    "keycloakSyncedAt" TIMESTAMP(3),
    CONSTRAINT "EmployeeTermination_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EmployeeTermination_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "EmployeeTermination_requestId_key" ON "EmployeeTermination"("requestId");
CREATE INDEX "EmployeeTermination_employeeId_cancelledAt_idx" ON "EmployeeTermination"("employeeId", "cancelledAt");
CREATE INDEX "EmployeeTermination_completedAt_cancelledAt_lastWorkingDate_idx" ON "EmployeeTermination"("completedAt", "cancelledAt", "lastWorkingDate");
CREATE UNIQUE INDEX "EmployeeTermination_one_scheduled_per_employee" ON "EmployeeTermination"("employeeId")
WHERE "cancelledAt" IS NULL AND "completedAt" IS NULL;
