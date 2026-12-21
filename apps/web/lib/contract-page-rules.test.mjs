import assert from "node:assert/strict";
import { test } from "node:test";
import { contractEnd, contractPageAllowed } from "./contract-page-rules.ts";
import { defaults, parseLayout, moveItem, readBoard, reshape, shapes } from "./contract-preferences.ts";

test("CT-01..04 basic, viewer, manager and admin route gates", () => {
  const role = (...effectivePermissionKeys) => ({ adminRole: "user", effectivePermissionKeys });
  for (const edit of [false, true]) {
    assert.equal(contractPageAllowed(null, edit), false);
    assert.equal(contractPageAllowed(role(), edit), false);
    assert.equal(contractPageAllowed(role("permission.hrm-contracts.view"), edit), !edit);
    assert.equal(contractPageAllowed(role("system.accounts.manage"), edit), !edit);
    assert.equal(contractPageAllowed(role("permission.hrm-contracts.manage"), edit), true);
    assert.equal(contractPageAllowed(role("employees.department.manage"), edit), true);
    assert.equal(contractPageAllowed({ adminRole: "system_admin" }, edit), true);
  }
});

test("CT-03/04 inclusive term, leap day and indefinite expiry", () => {
  assert.equal(contractEnd("2026-12-21", 12), "2027-12-20");
  assert.equal(contractEnd("2026-12-01", 1), "2026-12-31");
  assert.equal(contractEnd("2024-01-31", 1), "2024-02-29");
  assert.equal(contractEnd("2024-02-29", 12), "2025-02-28");
  assert.equal(contractEnd("2026-12-01", null), "");
  assert.equal(contractEnd("", 12), "");
});

test("CT-01/02 moving, hiding and rejecting invalid customizations", () => {
  const moved = moveItem(defaults.row, "detail", 0, 0);
  assert.equal(moved[0][0], "detail");
  assert.equal(moved.flat().filter((x) => x === "detail").length, 1);
  assert.equal(defaults.row[0][0], "quick");
  assert.deepEqual(parseLayout("row", JSON.stringify(moved)), moved);
  assert.deepEqual(parseLayout("row", '[["quick"]]'), [["quick"]]);
  for (const bad of ["{", "[]", '[["remove","remove"]]', '[["history"]]', '[["__proto__"]]', "[null]"])
    assert.deepEqual(parseLayout("row", bad), defaults.row);
  assert.deepEqual(parseLayout("widgets", '[[],["files"]]'), defaults.widgets);
});

test("CT-02 changing widths and columns keeps every widget exactly once", () => {
  for (const shape of shapes) {
    const rows = reshape(defaults.widgets, shape.ratios.length);
    assert.deepEqual(rows.flat(), defaults.widgets.flat());
    assert.deepEqual(readBoard(JSON.stringify({ shape: shape.name, rows })), { rows, shape });
  }
  assert.deepEqual(readBoard('{"shape":"1 cột","rows":[["unexpected"]]}'), readBoard(null));
});
