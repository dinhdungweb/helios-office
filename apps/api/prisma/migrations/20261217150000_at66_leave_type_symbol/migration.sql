-- AT-66: the company's own sign for a leave type, as in 1Office ("Ký hiệu").
ALTER TABLE "LeaveType" ADD COLUMN "symbol" TEXT;

-- Keep the signs the timesheet already showed. Skip one that another type's code would collide with.
UPDATE "LeaveType" AS t SET "symbol" = v.symbol
FROM (VALUES ('annual', 'P', 'p'), ('sick', 'Ô', 'o'), ('unpaid', 'SIL', 'sil'), ('maternity', 'TS', 'ts')) AS v(code, symbol, taken)
WHERE t."code" = v.code AND NOT EXISTS (SELECT 1 FROM "LeaveType" AS other WHERE other."code" = v.taken);

CREATE UNIQUE INDEX "LeaveType_symbol_key" ON "LeaveType"("symbol");
