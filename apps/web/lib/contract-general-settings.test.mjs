import assert from "node:assert/strict";
import { test } from "node:test";
import { filterSettingsHistory } from "./contract-general-settings.ts";

const change = {
  id: "qa", actor: "QA", createdAt: "2026-12-19T17:00:00Z", action: "update", changes: ["Cho phép chỉnh sửa"]
};

test("CT-16 filters history by company date and action", () => {
  const query = { from: "2026-12-20", to: "2026-12-20", action: "update" };
  const rows = [change, { ...change, action: "create" }, { ...change, createdAt: "2026-12-19T16:59:59Z" }];
  const data = filterSettingsHistory(rows, query);
  assert.equal(data.entries.length, 1);
  assert.deepEqual(data.entries[0].changedFields, change.changes);
  assert.equal(filterSettingsHistory(rows, { action: "delete" }).entries.length, 0);
});

test("CT-16 filters before pagination and stops at last change", () => {
  const rows = Array.from({ length: 31 }, (_, index) => ({ ...change, id: String(index) }));
  assert.equal(filterSettingsHistory(rows, {}).nextPage, 2);
  const last = filterSettingsHistory(rows, { page: 2 });
  assert.equal(last.nextPage, null);
  assert.deepEqual(last.entries.map(entry => entry.id), ["30"]);
});

test("CT-16 keeps the historical before and after values of the selected activity", () => {
  const details = [
    { label: "Cho phép chỉnh sửa", before: "1", after: "0", changed: true },
    { label: "Bộ đếm tự tăng bắt đầu từ", before: "0", after: "0", changed: false }
  ];
  const { entries } = filterSettingsHistory([{ ...change, details }, { ...change, id: "legacy" }], {});
  assert.deepEqual(entries[0].details, details);
  assert.deepEqual(entries[0].changedFields, change.changes);
  assert.equal(entries[1].details, undefined);
});
