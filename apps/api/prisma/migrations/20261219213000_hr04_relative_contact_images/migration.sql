-- HR-04. Legacy relative rows have no addresses or identity pictures.
ALTER TABLE "EmployeeRelative"
  ADD COLUMN "permanentAddress" TEXT,
  ADD COLUMN "temporaryAddress" TEXT,
  ADD COLUMN "currentAddress" TEXT,
  ADD COLUMN "frontFileId" TEXT,
  ADD COLUMN "backFileId" TEXT;
