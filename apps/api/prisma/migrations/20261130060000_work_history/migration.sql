-- CreateTable
CREATE TABLE "EmployeeWorkHistory" (
    "id" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "effectiveDate" DATE NOT NULL,
    "before" JSONB,
    "after" JSONB,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmployeeWorkHistory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmployeeWorkHistory_employeeId_effectiveDate_idx" ON "EmployeeWorkHistory"("employeeId", "effectiveDate");

-- AddForeignKey
ALTER TABLE "EmployeeWorkHistory" ADD CONSTRAINT "EmployeeWorkHistory_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Existing profiles start their history with their start date, and existing contracts are listed.
INSERT INTO "EmployeeWorkHistory" ("id", "employeeId", "kind", "effectiveDate", "after", "sourceType", "title", "createdAt")
SELECT 'wh-hire-' || e."id", e."id", 'hire', e."startDate"::date,
       jsonb_build_object('department', jsonb_build_object('id', d."id", 'name', d."name"), 'position', CASE WHEN p."id" IS NULL THEN NULL ELSE jsonb_build_object('id', p."id", 'name', p."name") END, 'jobTitle', CASE WHEN t."id" IS NULL THEN NULL ELSE jsonb_build_object('id', t."id", 'name', t."name") END),
       'profile', 'Tiếp nhận nhân sự', CURRENT_TIMESTAMP
FROM "Employee" e
JOIN "Department" d ON d."id" = e."departmentId"
LEFT JOIN "JobPosition" p ON p."id" = e."positionId"
LEFT JOIN "JobTitle" t ON t."id" = e."jobTitleId";

INSERT INTO "EmployeeWorkHistory" ("id", "employeeId", "kind", "effectiveDate", "after", "sourceType", "sourceId", "title", "createdAt")
SELECT 'wh-contract-' || c."id", c."employeeId", 'contract', c."startDate"::date,
       jsonb_build_object('contract', jsonb_build_object('id', c."id", 'code', c."code", 'type', COALESCE(ct."name", c."type"))),
       'contract', c."id", COALESCE(ct."name", c."type"), CURRENT_TIMESTAMP
FROM "Contract" c LEFT JOIN "ContractType" ct ON ct."id" = c."contractTypeId";
