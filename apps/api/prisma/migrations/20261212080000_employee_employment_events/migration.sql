CREATE TYPE "EmployeeEmploymentStatus" AS ENUM ('WAITTING','WORKING','LEAVING','LEAVE_UNPAID','LEAVE_ARMY','LEAVE_STUDY','LEAVE_SICK','STOP_WORKING');
CREATE TABLE "EmployeeEmploymentReason" (
 "id" TEXT NOT NULL, "name" TEXT NOT NULL, "active" BOOLEAN NOT NULL DEFAULT true,
 "version" INTEGER NOT NULL DEFAULT 1, "createdById" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "EmployeeEmploymentReason_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EmployeeEmploymentReason_name_key" ON "EmployeeEmploymentReason"("name");
CREATE TABLE "EmployeeEmploymentState" (
 "employeeId" TEXT NOT NULL, "baseStatus" "EmployeeStatus" NOT NULL,
 "version" INTEGER NOT NULL DEFAULT 1, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "EmployeeEmploymentState_pkey" PRIMARY KEY ("employeeId"),
 CONSTRAINT "EmployeeEmploymentState_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "EmployeeEmploymentEvent" (
 "id" TEXT NOT NULL, "employeeId" TEXT NOT NULL, "status" "EmployeeEmploymentStatus" NOT NULL,
 "startsOn" DATE NOT NULL, "endsOn" DATE, "reasonId" TEXT, "handoverStatus" TEXT,
 "blockAccount" BOOLEAN NOT NULL DEFAULT false, "createdById" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "cancelledAt" TIMESTAMP(3),
 "cancelledById" TEXT, "cancellationReason" TEXT, "lockedAccountId" TEXT,
 "accountLockedAt" TIMESTAMP(3), "keycloakSyncedAt" TIMESTAMP(3),
 CONSTRAINT "EmployeeEmploymentEvent_pkey" PRIMARY KEY ("id"),
 CONSTRAINT "EmployeeEmploymentEvent_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "EmployeeEmploymentEvent_reasonId_fkey" FOREIGN KEY ("reasonId") REFERENCES "EmployeeEmploymentReason"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
 CONSTRAINT "EmployeeEmploymentEvent_dates_check" CHECK ("endsOn" IS NULL OR ("endsOn">="startsOn" AND "status" IN ('LEAVING','LEAVE_UNPAID','LEAVE_ARMY','LEAVE_STUDY','LEAVE_SICK')))
);
CREATE INDEX "EmployeeEmploymentEvent_employeeId_startsOn_createdAt_idx" ON "EmployeeEmploymentEvent"("employeeId","startsOn","createdAt");
CREATE INDEX "EmployeeEmploymentEvent_lockedAccountId_keycloakSyncedAt_idx" ON "EmployeeEmploymentEvent"("lockedAccountId","keycloakSyncedAt");
