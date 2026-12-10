-- AT-40: "Chốt đơn" — lock new attendance requests for a month.
ALTER TABLE "AttendancePeriod" ADD COLUMN "requestsLockedAt" TIMESTAMP(3);
ALTER TABLE "AttendancePeriod" ADD COLUMN "requestsLockedById" TEXT;
