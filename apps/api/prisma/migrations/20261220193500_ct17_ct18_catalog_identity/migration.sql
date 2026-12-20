-- Stable public spreadsheet number. UUID references and payroll formula codes remain unchanged.
ALTER TABLE "SalaryComponent" ADD COLUMN "catalogNumber" SERIAL;
ALTER TABLE "ContractComponentSettings" ADD COLUMN "displayCode" TEXT;
