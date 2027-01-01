import assert from "node:assert/strict";
import { test } from "node:test";
import { catalogOptions, chartTree, childOfDepartment, codedName, copyOfDepartment, directoryRows, rootLetter } from "./department-directory.ts";

const department = (id, name, parentId = null, more = {}) => ({ id, name, parentId, ...more });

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

test("a form offers active choices, oldest first, and keeps the stopped one a department uses", () => {
  const item = (id, active = true, kind = "businessUnit") => ({ id, kind, name: `Tên ${id}`, active });
  const catalogs = [item("new"), item("stopped", false), item("type", true, "departmentType"), item("old")];
  assert.deepEqual(catalogOptions(catalogs, "businessUnit"), [{ value: "old", label: "Tên old" }, { value: "new", label: "Tên new" }]);
  assert.deepEqual(catalogOptions(catalogs, "businessUnit", "stopped").map(({ value }) => value), ["old", "stopped", "new"]);
});

test("a copy keeps a typed code, drops a numbered one and takes the head as supervisor", () => {
  const source = { ...department("a", "Kho"), code: "KHO", supervisorIds: [], supervisorsConfigured: false, headId: "e1" };
  assert.deepEqual([copyOfDepartment(source).code, copyOfDepartment({ ...source, code: "DEP-012" }).code], ["KHO", ""]);
  assert.deepEqual(copyOfDepartment(source).supervisorIds, ["e1"]);
  assert.deepEqual(copyOfDepartment({ ...source, supervisorsConfigured: true }).supervisorIds, []);
});

test("a list shows a typed code before the name and hides a numbered one", () => {
  assert.deepEqual([{ code: "KHO", name: "Kho" }, { code: "DEP-012", name: "Kho" }, { name: "Kho" }].map(codedName), ["[KHO] Kho", "Kho", "Kho"]);
  assert.equal(directoryRows([department("a", "Kho", null, { code: "K1" })])[0].displayTitle, "A. [K1] Kho");
});

test("the chart keeps the list order, leaves out closed departments and never loses a child", () => {
  const active = { status: "active" };
  const tree = chartTree([department("c", "Con 2", "a", active), department("a", "Công ty", null, active), department("b", "Con 1", "a", active),
    department("x", "Đã đóng", "a", { status: "archived" }), department("y", "Con của phòng đã đóng", "x", active)]);
  assert.deepEqual(tree.map(({ department: { id }, children }) => [id, children.map((child) => child.department.id)]), [["a", ["c", "b"]], ["y", []]]);
});

test("a child form is empty but names its parent", () => {
  const child = childOfDepartment({ ...department("a", "Kho"), code: "KHO", businessUnit: "sales", headId: "e1" });
  assert.deepEqual([child.parentId, child.name, child.code, child.businessUnit, child.headId, child.permissionStructure], ["a", "", "", null, null, "department"]);
});
