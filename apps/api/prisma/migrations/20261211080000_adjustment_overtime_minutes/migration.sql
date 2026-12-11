-- AT-40: HR (import) may set a day's actual overtime minutes.
ALTER TABLE "AttendanceAdjustment" ADD COLUMN "overtimeMinutes" INTEGER;
