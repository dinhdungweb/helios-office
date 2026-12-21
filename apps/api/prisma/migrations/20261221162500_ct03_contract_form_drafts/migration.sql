CREATE TABLE "ContractFormDraft" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "accountId" TEXT NOT NULL REFERENCES "UserAccount"("id") ON DELETE CASCADE,
    "employeeId" TEXT NOT NULL REFERENCES "Employee"("id") ON DELETE CASCADE,
    "slot" TEXT NOT NULL,
    "dataCipher" TEXT NOT NULL,
    "salary" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX "ContractFormDraft_accountId_slot_key" ON "ContractFormDraft"("accountId", "slot");
