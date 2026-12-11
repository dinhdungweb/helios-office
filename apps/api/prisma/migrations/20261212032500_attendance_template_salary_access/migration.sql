CREATE TABLE "AttendanceTemplateAccessRestriction" (
    "templateId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    CONSTRAINT "AttendanceTemplateAccessRestriction_pkey" PRIMARY KEY ("templateId", "kind"),
    CONSTRAINT "AttendanceTemplateAccessRestriction_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "AttendanceTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
