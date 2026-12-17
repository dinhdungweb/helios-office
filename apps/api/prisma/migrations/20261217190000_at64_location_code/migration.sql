-- AT-64: the place code ("Mã địa điểm") names its column in attendance formulas, as in 1Office.
-- Places saved before this migration get a short code from their number.
ALTER TABLE "AttendanceLocation"
  ADD COLUMN "code" TEXT,
  ADD COLUMN "number" SERIAL;
