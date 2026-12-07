CREATE TABLE "LeavePolicySettings" (
 "id" TEXT NOT NULL DEFAULT 'default', "monthlyStartDay" INTEGER NOT NULL DEFAULT 1,
 "policies" JSONB NOT NULL, "revision" INTEGER NOT NULL DEFAULT 1, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "LeavePolicySettings_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "LeavePolicyState" (
 "employeeId" TEXT NOT NULL, "year" INTEGER NOT NULL, "revision" INTEGER NOT NULL, "asOf" TEXT NOT NULL,
 "entries" JSONB NOT NULL, "closing" JSONB NOT NULL, "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "LeavePolicyState_pkey" PRIMARY KEY ("employeeId", "year"),
 CONSTRAINT "LeavePolicyState_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
