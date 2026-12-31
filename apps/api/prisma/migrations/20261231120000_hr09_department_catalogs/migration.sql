-- HR-09: "Khối nghiệp vụ" and "Loại phòng ban" become catalogs. Departments keep the values they hold today as ids.
-- Additive only (CORE-31): the API fills the table when it starts, see DepartmentCatalogService.install.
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
