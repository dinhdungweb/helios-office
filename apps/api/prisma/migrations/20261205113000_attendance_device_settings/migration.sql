ALTER TABLE "AttendanceDevice"
 ADD COLUMN "machineType" TEXT,
 ADD COLUMN "locationName" TEXT,
 ADD COLUMN "ipAddress" TEXT,
 ADD COLUMN "syncFromDate" DATE,
 ADD COLUMN "allowedPunches" TEXT NOT NULL DEFAULT 'both',
 ADD COLUMN "createdById" TEXT,
 ADD COLUMN "createdByName" TEXT;
