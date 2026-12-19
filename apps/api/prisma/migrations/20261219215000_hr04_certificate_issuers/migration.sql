-- Global quick-create catalog. Do not infer entries from personal certificates.
CREATE TABLE "EmployeeCertificateIssuer" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "nameKey" TEXT NOT NULL,
  "createdById" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EmployeeCertificateIssuer_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EmployeeCertificateIssuer_nameKey_key" ON "EmployeeCertificateIssuer"("nameKey");
