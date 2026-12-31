-- HR-09: "Khối nghiệp vụ" and "Loại phòng ban" become catalogs. Departments keep the values they hold today as ids.
CREATE TABLE "DepartmentCatalog" (
  "id" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdById" TEXT,
  "updatedById" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3),
  CONSTRAINT "DepartmentCatalog_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DepartmentCatalog_kind_check" CHECK ("kind" IN ('businessUnit', 'departmentType'))
);
CREATE INDEX "DepartmentCatalog_kind_createdAt_idx" ON "DepartmentCatalog"("kind", "createdAt");

INSERT INTO "DepartmentCatalog" ("id", "kind", "name", "createdAt") VALUES
  ('business', 'businessUnit', 'Khối kinh doanh', CURRENT_TIMESTAMP - INTERVAL '4 seconds'),
  ('operations', 'businessUnit', 'Khối vận hành', CURRENT_TIMESTAMP - INTERVAL '3 seconds'),
  ('accounting', 'businessUnit', 'Khối kế toán', CURRENT_TIMESTAMP - INTERVAL '2 seconds'),
  ('people', 'businessUnit', 'Khối nhân sự', CURRENT_TIMESTAMP - INTERVAL '1 second'),
  ('department', 'departmentType', 'Phòng ban', CURRENT_TIMESTAMP - INTERVAL '4 seconds'),
  ('branch', 'departmentType', 'Chi nhánh', CURRENT_TIMESTAMP - INTERVAL '3 seconds'),
  ('team', 'departmentType', 'Nhóm', CURRENT_TIMESTAMP - INTERVAL '2 seconds'),
  ('division', 'departmentType', 'Khối', CURRENT_TIMESTAMP - INTERVAL '1 second');

UPDATE "Department" SET "businessUnit" = NULL WHERE btrim("businessUnit") = '';
UPDATE "Department" SET "departmentType" = NULL WHERE btrim("departmentType") = '';

-- An imported label of a built-in value becomes that value.
UPDATE "Department" d SET "businessUnit" = c."id" FROM "DepartmentCatalog" c
  WHERE c."kind" = 'businessUnit' AND lower(btrim(d."businessUnit")) = lower(c."name");
UPDATE "Department" d SET "departmentType" = c."id" FROM "DepartmentCatalog" c
  WHERE c."kind" = 'departmentType' AND lower(btrim(d."departmentType")) = lower(c."name");

-- Any other value in use becomes a row of its own, named after itself.
-- A value that the other catalog already uses as an id gets a new id.
INSERT INTO "DepartmentCatalog" ("id", "kind", "name")
  SELECT CASE WHEN c."id" IS NULL THEN u."value" ELSE gen_random_uuid()::text END, 'businessUnit', u."value"
  FROM (SELECT DISTINCT "businessUnit" AS "value" FROM "Department" WHERE "businessUnit" IS NOT NULL) u
  LEFT JOIN "DepartmentCatalog" c ON c."id" = u."value"
  WHERE c."id" IS NULL OR c."kind" <> 'businessUnit';
UPDATE "Department" d SET "businessUnit" = c."id" FROM "DepartmentCatalog" c
  WHERE c."kind" = 'businessUnit' AND c."name" = d."businessUnit";

INSERT INTO "DepartmentCatalog" ("id", "kind", "name")
  SELECT CASE WHEN c."id" IS NULL THEN u."value" ELSE gen_random_uuid()::text END, 'departmentType', u."value"
  FROM (SELECT DISTINCT "departmentType" AS "value" FROM "Department" WHERE "departmentType" IS NOT NULL) u
  LEFT JOIN "DepartmentCatalog" c ON c."id" = u."value"
  WHERE c."id" IS NULL OR c."kind" <> 'departmentType';
UPDATE "Department" d SET "departmentType" = c."id" FROM "DepartmentCatalog" c
  WHERE c."kind" = 'departmentType' AND c."name" = d."departmentType";

ALTER TABLE "Department"
  ADD CONSTRAINT "Department_departmentType_fkey" FOREIGN KEY ("departmentType") REFERENCES "DepartmentCatalog"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "Department_businessUnit_fkey" FOREIGN KEY ("businessUnit") REFERENCES "DepartmentCatalog"("id") ON DELETE SET NULL ON UPDATE CASCADE;
