CREATE TABLE "EmployeeCertificateType" (
 "id" TEXT NOT NULL,
 "name" TEXT NOT NULL,
 "active" BOOLEAN NOT NULL DEFAULT true,
 "version" INTEGER NOT NULL DEFAULT 1,
 "createdById" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "EmployeeCertificateType_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "EmployeeCertificateType_active_name_idx" ON "EmployeeCertificateType"("active", "name");
CREATE TABLE "EmployeeQualificationCertificateType" (
 "qualificationId" TEXT NOT NULL,
 "typeId" TEXT NOT NULL,
 CONSTRAINT "EmployeeQualificationCertificateType_pkey" PRIMARY KEY ("qualificationId"),
 CONSTRAINT "EmployeeQualificationCertificateType_qualificationId_fkey" FOREIGN KEY ("qualificationId") REFERENCES "EmployeeQualification"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 CONSTRAINT "EmployeeQualificationCertificateType_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "EmployeeCertificateType"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "EmployeeQualificationCertificateType_typeId_idx" ON "EmployeeQualificationCertificateType"("typeId");
