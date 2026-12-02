-- AlterTable
ALTER TABLE "Contract" ADD COLUMN     "allowances" JSONB,
ADD COLUMN     "basicSalary" TEXT,
ADD COLUMN     "insuranceSalary" TEXT;

-- CreateTable
CREATE TABLE "SalaryComponent" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "taxable" BOOLEAN NOT NULL DEFAULT true,
    "insurable" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "status" "JobCatalogStatus" NOT NULL DEFAULT 'active',
    "archivedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalaryComponent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryProfile" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE,
    "insuranceSalary" TEXT,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalaryProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalaryProfileLine" (
    "id" TEXT NOT NULL,
    "salaryProfileId" TEXT NOT NULL,
    "componentId" TEXT NOT NULL,
    "amount" TEXT NOT NULL,

    CONSTRAINT "SalaryProfileLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SalaryComponent_code_key" ON "SalaryComponent"("code");

-- CreateIndex
CREATE INDEX "SalaryComponent_status_idx" ON "SalaryComponent"("status");

-- CreateIndex
CREATE INDEX "SalaryProfile_employeeId_effectiveFrom_idx" ON "SalaryProfile"("employeeId", "effectiveFrom");

-- CreateIndex
CREATE INDEX "SalaryProfileLine_salaryProfileId_idx" ON "SalaryProfileLine"("salaryProfileId");

-- CreateIndex
CREATE INDEX "SalaryProfileLine_componentId_idx" ON "SalaryProfileLine"("componentId");

-- AddForeignKey
ALTER TABLE "SalaryProfile" ADD CONSTRAINT "SalaryProfile_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryProfileLine" ADD CONSTRAINT "SalaryProfileLine_salaryProfileId_fkey" FOREIGN KEY ("salaryProfileId") REFERENCES "SalaryProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalaryProfileLine" ADD CONSTRAINT "SalaryProfileLine_componentId_fkey" FOREIGN KEY ("componentId") REFERENCES "SalaryComponent"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Default salary / allowance items (HR edits them in Cài đặt nhân sự → Thành phần lương).
INSERT INTO "SalaryComponent" ("id", "code", "name", "kind", "taxable", "insurable", "updatedAt") VALUES
  ('salcomp-basic', 'basic', 'Lương cơ bản', 'salary', true, true, CURRENT_TIMESTAMP),
  ('salcomp-hourly', 'hourly', 'Lương theo giờ', 'salary', true, false, CURRENT_TIMESTAMP),
  ('salcomp-daily', 'daily', 'Lương ngày công', 'salary', true, false, CURRENT_TIMESTAMP),
  ('salcomp-position', 'position', 'Phụ cấp chức vụ', 'allowance', true, true, CURRENT_TIMESTAMP),
  ('salcomp-responsibility', 'responsibility', 'Phụ cấp trách nhiệm', 'allowance', true, true, CURRENT_TIMESTAMP),
  ('salcomp-seniority', 'seniority', 'Phụ cấp thâm niên', 'allowance', true, true, CURRENT_TIMESTAMP),
  ('salcomp-lunch', 'lunch', 'Phụ cấp ăn trưa', 'allowance', false, false, CURRENT_TIMESTAMP),
  ('salcomp-phone', 'phone', 'Phụ cấp điện thoại', 'allowance', false, false, CURRENT_TIMESTAMP),
  ('salcomp-fuel', 'fuel', 'Phụ cấp xăng xe, đi lại', 'allowance', false, false, CURRENT_TIMESTAMP),
  ('salcomp-housing', 'housing', 'Phụ cấp nhà ở', 'allowance', true, false, CURRENT_TIMESTAMP),
  ('salcomp-other-allowance', 'other_allowance', 'Phụ cấp khác', 'allowance', true, false, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;
