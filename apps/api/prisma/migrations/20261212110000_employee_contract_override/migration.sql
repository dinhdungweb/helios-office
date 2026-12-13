-- Null preserves the legacy typed JSON flag until an explicit override.
ALTER TABLE "Employee" ADD COLUMN "isDigitalContract" BOOLEAN;
