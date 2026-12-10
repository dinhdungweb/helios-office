-- AT-44: 1Office "Mã chấm công lấy theo" (manual = existing behaviour).
ALTER TABLE "AttendancePolicy" ADD COLUMN "attendanceCodeSource" TEXT NOT NULL DEFAULT 'manual';
-- AT-45: 1Office "Khoảng thời gian rỗi được phép miễn chốt" (0 = off, existing behaviour).
ALTER TABLE "AttendancePolicy" ADD COLUMN "shiftGapExemptMinutes" INTEGER NOT NULL DEFAULT 0;
