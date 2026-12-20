-- HR-04/HR-10. Position metadata does not assign access to any account.
CREATE TABLE "JobPositionSettings" (
    "id" TEXT NOT NULL,
    "parentId" TEXT,
    "titleId" TEXT,
    "permissionGroupId" TEXT,
    "salaryMin" TEXT,
    "salaryMax" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "JobPositionSettings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "JobPositionSettings_id_fkey" FOREIGN KEY ("id") REFERENCES "JobPosition"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "JobPositionSettings_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "JobPosition"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "JobPositionSettings_titleId_fkey" FOREIGN KEY ("titleId") REFERENCES "JobTitle"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "JobPositionSettings_permissionGroupId_fkey" FOREIGN KEY ("permissionGroupId") REFERENCES "PermissionGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "JobPositionSettings_parentId_idx" ON "JobPositionSettings"("parentId");
CREATE INDEX "JobPositionSettings_titleId_idx" ON "JobPositionSettings"("titleId");
CREATE INDEX "JobPositionSettings_permissionGroupId_idx" ON "JobPositionSettings"("permissionGroupId");
