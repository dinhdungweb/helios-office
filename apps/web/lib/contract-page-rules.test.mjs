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

import { applicableForms, templatePosition, templateSearchKey } from "./contract-template-options.ts";

test("CT-11 filter the active contract forms by type and search Vietnamese names", () => {
  const base = { id: "any", target: "both", status: "active" };
  const forms = [base, { ...base, id: "type", contractType: { id: "A" } },
    { ...base, target: "appendix" }, { ...base, status: "archived" }];
  assert.deepEqual(applicableForms(forms, "A").map(x=>x.id), ["any", "type"]);
  assert.deepEqual(applicableForms(forms, "B"), [base]);
  assert.deepEqual(applicableForms(forms, null), [base]);
  assert.equal(templateSearchKey(" Mẫu HĐLĐ đơn giản "), "mau hdld don gian");
});

test("CT-11 toolbar alignment, adjacent flyout and viewport bounds", () => {
  const r = { left: 172, right: 272, top: 69, bottom: 101 };
  assert.deepEqual(templatePosition(r,"left",468,132,1920,847), {left:172,top:101});
  assert.deepEqual(templatePosition({...r,right:1868},"right",468,132,1920,847), {left:1400,top:101});
  assert.deepEqual(templatePosition({...r,top:430,left:349,right:589},"side",240,132,1920,847),{left:589,top:430});
  assert.deepEqual(templatePosition({...r,top:430,left:349,right:589},"side",240,138,650,480),{left:109,top:338});
});

test("CT-11 keeps fractional Trial toolbar anchors when resizing and when the menu meets the edge", () => {
  const selection = { left: 171.71875, right: 269.984375, top: 68.5, bottom: 100.5 };
  for (const vw of [1920, 1600, 1440, 1366, 1280, 1024, 820, 768, 680, 640, 600]) {
    const detail = { left: vw - 150.265625, right: vw - 52, top: 69, bottom: 101 };
    assert.deepEqual(templatePosition(selection, "left", 468, 132, vw, 720), {
      left: Math.min(171.71875, vw - 468), top: 100.5,
    });
    assert.deepEqual(templatePosition(detail, "right", 468, 139, vw, 720), {
      left: vw - 520, top: 101,
    });
  }
  assert.deepEqual(templatePosition(selection, "left", 371, 132, 390, 844), { left: 4, top: 100.5 });
});
