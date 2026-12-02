CREATE TABLE "PayrollTemplate" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "currentVersion" INTEGER NOT NULL DEFAULT 1,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PayrollTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "PayrollTemplateVersion" (
    "templateId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "columns" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PayrollTemplateVersion_pkey" PRIMARY KEY ("templateId", "number")
);

CREATE UNIQUE INDEX "PayrollTemplate_code_key" ON "PayrollTemplate"("code");

ALTER TABLE "PayrollTemplateVersion"
    ADD CONSTRAINT "PayrollTemplateVersion_templateId_fkey"
    FOREIGN KEY ("templateId") REFERENCES "PayrollTemplate"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
