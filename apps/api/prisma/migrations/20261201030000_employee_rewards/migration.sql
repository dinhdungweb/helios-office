CREATE TYPE "EmployeeRewardForm" AS ENUM ('certificate', 'training', 'gift', 'sticker', 'cash');
CREATE TYPE "EmployeeRewardPayment" AS ENUM ('paid', 'payroll');

CREATE TABLE "EmployeeReward" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "decisionNumber" TEXT NOT NULL,
    "decisionDate" DATE NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "issuingAuthority" TEXT,
    "form" "EmployeeRewardForm" NOT NULL,
    "reason" TEXT,
    "amount" TEXT,
    "payment" "EmployeeRewardPayment",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeReward_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "EmployeeReward_amount_payment_check" CHECK (("amount" IS NULL) = ("payment" IS NULL))
);

CREATE UNIQUE INDEX "EmployeeReward_employeeId_decisionNumber_key" ON "EmployeeReward"("employeeId", "decisionNumber");
CREATE INDEX "EmployeeReward_employeeId_effectiveDate_createdAt_idx" ON "EmployeeReward"("employeeId", "effectiveDate", "createdAt");

ALTER TABLE "EmployeeReward" ADD CONSTRAINT "EmployeeReward_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;
