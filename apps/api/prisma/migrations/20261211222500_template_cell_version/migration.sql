-- Old rows continue to interpret unprefixed constants as expressions.
ALTER TABLE "AttendanceTemplate" ADD COLUMN "literalCells" BOOLEAN NOT NULL DEFAULT false;
