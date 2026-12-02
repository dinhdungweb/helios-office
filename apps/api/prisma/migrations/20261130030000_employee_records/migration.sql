-- Phase 4 task 3 (HR-23 → HR-26, HR-37, CORE-21): identity documents, tax / social insurance numbers,
-- bank accounts, relatives, qualifications, experiences. Numbers are stored encrypted by the API.

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "socialInsuranceIndex" TEXT,
ADD COLUMN     "socialInsuranceLast4" TEXT,
ADD COLUMN     "socialInsuranceNumber" TEXT,
ADD COLUMN     "taxCode" TEXT,
ADD COLUMN     "taxCodeIndex" TEXT,
ADD COLUMN     "taxCodeLast4" TEXT;

-- CreateTable
CREATE TABLE "EmployeeIdentityDocument" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "numberLast4" TEXT NOT NULL,
    "numberIndex" TEXT NOT NULL,
    "issuedDate" DATE,
    "issuedPlace" TEXT,
    "expiryDate" DATE,
    "subType" TEXT,
    "frontFileId" TEXT,
    "backFileId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeIdentityDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeBankAccount" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "bankBranch" TEXT,
    "accountName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "accountNumberLast4" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeBankAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeRelative" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "relation" TEXT NOT NULL,
    "birthDate" DATE,
    "phone" TEXT,
    "occupation" TEXT,
    "identityNumber" TEXT,
    "identityNumberLast4" TEXT,
    "taxCode" TEXT,
    "taxCodeLast4" TEXT,
    "isDependent" BOOLEAN NOT NULL DEFAULT false,
    "dependentFrom" DATE,
    "dependentTo" DATE,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeRelative_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeQualification" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "institution" TEXT,
    "major" TEXT,
    "level" TEXT,
    "grade" TEXT,
    "number" TEXT,
    "fromDate" DATE,
    "toDate" DATE,
    "expiryDate" DATE,
    "attachmentFileId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeQualification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmployeeExperience" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "position" TEXT,
    "fromDate" DATE,
    "toDate" DATE,
    "description" TEXT,
    "reference" TEXT,
    "referencePhone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeExperience_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmployeeIdentityDocument_employeeId_idx" ON "EmployeeIdentityDocument"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "EmployeeIdentityDocument_kind_numberIndex_key" ON "EmployeeIdentityDocument"("kind", "numberIndex");

-- CreateIndex
CREATE INDEX "EmployeeBankAccount_employeeId_idx" ON "EmployeeBankAccount"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeRelative_employeeId_idx" ON "EmployeeRelative"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeQualification_employeeId_idx" ON "EmployeeQualification"("employeeId");

-- CreateIndex
CREATE INDEX "EmployeeExperience_employeeId_idx" ON "EmployeeExperience"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_taxCodeIndex_key" ON "Employee"("taxCodeIndex");

-- CreateIndex
CREATE UNIQUE INDEX "Employee_socialInsuranceIndex_key" ON "Employee"("socialInsuranceIndex");

-- AddForeignKey
ALTER TABLE "EmployeeIdentityDocument" ADD CONSTRAINT "EmployeeIdentityDocument_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeBankAccount" ADD CONSTRAINT "EmployeeBankAccount_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeRelative" ADD CONSTRAINT "EmployeeRelative_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeQualification" ADD CONSTRAINT "EmployeeQualification_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeExperience" ADD CONSTRAINT "EmployeeExperience_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

