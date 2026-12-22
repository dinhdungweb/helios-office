DROP INDEX "Holiday_date_key";
ALTER TABLE "Holiday" ADD COLUMN "groupId" TEXT,
  ADD COLUMN "annual" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "startMinute" INTEGER, ADD COLUMN "endMinute" INTEGER,
  ADD COLUMN "scopeKey" TEXT NOT NULL DEFAULT '';
CREATE INDEX "Holiday_groupId_idx" ON "Holiday"("groupId");
CREATE INDEX "Holiday_annual_date_idx" ON "Holiday"("annual","date");
-- Compact canonical keys keep large multi-selects within the btree key limit.
-- Existing rows have no time window. Global days retain the empty default.
UPDATE "Holiday" SET "scopeKey" = encode(sha256(convert_to(
  '[' || array_to_json(ARRAY(SELECT item FROM unnest("departmentIds") AS ids(item) ORDER BY item COLLATE "C"))::text ||
  ',' || array_to_json(ARRAY(SELECT item FROM unnest("positionIds") AS ids(item) ORDER BY item COLLATE "C"))::text ||
  ',' || array_to_json(ARRAY(SELECT item FROM unnest("jobTitleIds") AS ids(item) ORDER BY item COLLATE "C"))::text ||
  ',null,null]', 'UTF8')), 'hex')
WHERE cardinality("departmentIds") + cardinality("positionIds") + cardinality("jobTitleIds") > 0;
CREATE UNIQUE INDEX "Holiday_date_scopeKey_key" ON "Holiday"("date","scopeKey");
ALTER TABLE "Holiday" ADD CONSTRAINT "Holiday_valid_window" CHECK (
  ("startMinute" IS NULL AND "endMinute" IS NULL) OR
  ("startMinute" IS NOT NULL AND "endMinute" IS NOT NULL AND "startMinute">=0 AND "startMinute"<"endMinute" AND "endMinute"<=1440)
);

-- An entry without a saved term predates configurable expiry.
ALTER TABLE "LeaveBalanceTransaction" ADD COLUMN "compensatoryExpiry" TEXT;
