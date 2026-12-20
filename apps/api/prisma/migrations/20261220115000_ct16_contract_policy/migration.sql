CREATE TABLE "ContractPolicy" (
    "id" TEXT NOT NULL,
    "pattern" TEXT NOT NULL,
    "counter" INTEGER NOT NULL,
    "allowCodeEdit" BOOLEAN NOT NULL,
    "requireApproval" BOOLEAN NOT NULL,
    "allowSalaryView" BOOLEAN NOT NULL,
    "excludeExpiredSalary" BOOLEAN NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "ContractPolicy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ContractApprovalDraft" (
    "id" TEXT NOT NULL,
    "dataCipher" TEXT NOT NULL,
    CONSTRAINT "ContractApprovalDraft_pkey" PRIMARY KEY ("id")
);
