import test from "node:test";
import assert from "node:assert/strict";
import {
  columns,
  activityKind,
  matchesActivity,
  defaultLayout,
  readLayout,
  moveField,
  sortable,
  sortTemplates,
  templateColumnSizes,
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

test("CT-10 starts from each tab’s own intrinsic widths and caps the title minimum", () => {
  for (const [available, signed, expected, expectedMin] of [
    [298, false, [5, 35, 13, 9, 9, 9, 8], 1127.3125],
    [676, true, [5, 34, 13, 9, 10, 10, 8], 1099.03125],
    [1274, false, [5, 33, 14, 9, 10, 10, 8], 1219.546875],
    [1828, false, [6, 26, 15, 10, 11, 11, 9], 1567.84375],
    [1828, true, [6, 25, 16, 11, 11, 11, 9], 1596.390625],
  ]) {
    const cells = templateColumnSizes(available, signed);
    assert.deepEqual(
      cells.map((c) => c.width),
      [...expected.map((n) => n + "%"), undefined],
    );
    assert.equal(
      cells.reduce((sum, c) => sum + c.minWidth, 50),
      expectedMin,
    );
  }
});

test("CT-10 history dates are inclusive in Vietnam and actions distinguish files from metadata", () => {
  const create = { action: "contract_template.create", at: "2026-12-23T17:00:00.000Z", file: true };
  const update = { ...create, action: "contract_template.update", file: false };
  const filter = { from: "2026-12-24", to: "2026-12-24", kind: "" };
  assert.equal(activityKind(create), "Tạo mới");
  assert.equal(activityKind(update), "Chỉnh sửa");
  assert.equal(activityKind({ ...update, file: true }), "Upload file mới");
  assert.equal(matchesActivity(create, filter), true);
  assert.equal(matchesActivity({ ...create, at: "2026-12-23T16:59:59.999Z" }, filter), false);
  assert.equal(matchesActivity({ ...update, at: "2026-12-24T17:00:00.000Z" }, filter), false);
  assert.equal(matchesActivity(update, { ...filter, kind: "Tạo mới" }), false);
  assert.equal(matchesActivity(update, { from: "", to: "", kind: "Chỉnh sửa" }), true);
});
