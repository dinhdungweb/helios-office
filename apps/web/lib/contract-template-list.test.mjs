import test from "node:test";
import assert from "node:assert/strict";
import {
  columns,
  defaultLayout,
  readLayout,
  moveField,
  sortable,
  sortTemplates,
} from "./contract-template-list.ts";

test("CT-10 restores prior hidden fields, validates local options and rejects invalid orders", () => {
  assert.deepEqual(readLayout("[0,6]").hidden, [0, 6, 8]);
  for (const raw of [
    "[1,]",
    "[9]",
    "{}",
    "null",
    "[0,1,2,3,4,5,6,7]",
    JSON.stringify({ ...defaultLayout, order: columns.map(() => 1) }),
  ])
    assert.deepEqual(readLayout(raw), defaultLayout);
  const order = moveField(defaultLayout.order, 8, 0);
  assert.deepEqual(order, [8, 0, 1, 2, 3, 4, 5, 6, 7]);
  const layout = { order, hidden: [], sort: { column: 1, descending: false } };
  assert.deepEqual(readLayout(JSON.stringify(layout)), layout);
  assert.deepEqual(moveField(order, 8, 7), defaultLayout.order);
});
test("CT-10 sorts the whole result before pagination and export, preserves ties and clears sort", () => {
  const rows = Array.from({ length: 55 }, (_, i) => ({
    name: "Mẫu " + (55 - i),
    fileName: "a.docx",
    target: "contract",
    createdAt: "2026-05-31T23:00Z",
    updatedAt: "2026-06-01T00:00Z",
    createdBy: "B",
    updatedBy: "A",
  }));
  rows[0].updatedAt = "2026-06-01T05:00+07:00";
  for (const column of sortable) assert.equal(sortTemplates(rows, { column, descending: false }).length, 55);
  assert.equal(sortTemplates(rows, { column: 1, descending: false })[0], rows[54]);
  assert.equal(sortTemplates(rows, { column: 1, descending: true })[50].name, "Mẫu 5");
  assert.equal(sortTemplates(rows, { column: 4, descending: true })[0], rows[1]);
  assert.deepEqual(sortTemplates(rows, { column: 6, descending: false }), rows);
  assert.equal(sortTemplates(rows, null)[0].name, "Mẫu 55");
});
