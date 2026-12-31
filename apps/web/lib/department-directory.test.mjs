import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogOptions, catalogRows, directoryRows, rootLetter } from "./department-directory.ts";

const department = (id, name, parentId = null, more = {}) => ({ id, name, parentId, businessUnit: null, departmentType: null, ...more });

test("top-level departments get letters, the ones below get digits", () => {
  const rows = directoryRows([department("a", "Công ty"), department("b", "Kho", "a"), department("c", "Xưởng", "b"), department("d", "Chi nhánh"), department("e", "2. Đã đánh số", "a")]);
  assert.deepEqual(rows.map((row) => [row.displayTitle, row.depth, row.isRoot, row.hasChildren]), [
    ["A. Công ty", 0, true, true], ["1. Kho", 1, false, true], ["1.1. Xưởng", 2, false, false], ["2. Đã đánh số", 1, false, false], ["B. Chi nhánh", 0, true, false]
  ]);
  assert.deepEqual([0, 25, 26, 52].map(rootLetter), ["A", "Z", "AA", "BA"]);
});

test("a department whose parent is filtered out is still listed", () => {
  assert.deepEqual(directoryRows([department("b", "Kho", "a")]).map(({ displayTitle }) => displayTitle), ["A. Kho"]);
});

test("imported units and types join the built-in choices", () => {
  const list = [department("a", "Kho", null, { businessUnit: "Khối lạ" }), department("b", "Sổ sách", null, { businessUnit: "accounting" })];
  assert.equal(catalogOptions(list, "businessUnit").at(-1).label, "Khối lạ");
  assert.equal(catalogOptions(list, "departmentType").length, 4);
  assert.deepEqual(catalogRows(list, "businessUnit").find(({ value }) => value === "accounting").departments, ["Sổ sách"]);
});
