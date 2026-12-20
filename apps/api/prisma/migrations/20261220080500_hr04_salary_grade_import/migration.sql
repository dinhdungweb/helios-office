CREATE TABLE "SalaryGradeImport" (
    "id" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3) NOT NULL,
    "fileName" TEXT NOT NULL,
    "total" INTEGER NOT NULL,
    "imported" INTEGER NOT NULL,
    "failed" INTEGER NOT NULL,
    "skipped" INTEGER NOT NULL,
    "importedGrades" INTEGER NOT NULL,
    "payload" TEXT NOT NULL,

    CONSTRAINT "SalaryGradeImport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SalaryGradeImport_createdAt_idx" ON "SalaryGradeImport"("createdAt");
