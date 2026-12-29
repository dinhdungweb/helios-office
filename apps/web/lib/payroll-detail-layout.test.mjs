import assert from "node:assert/strict";
import test from "node:test";
import { changeDetailLayout, detailLayout, mobileWidgets, moveDetailWidget, normalizeActionGroups, normalizeDetailTabs, payrollDetailLayouts,
  payrollDetailTabDefaults, payrollRowActionDefaults } from "./payroll-detail-layout.ts";

const [base] = payrollDetailTabDefaults.products;

test("PY-22 every detail layout keeps all widgets when it is applied and undone", () => {
  for (const { id } of payrollDetailLayouts) {
    const changed = changeDetailLayout(base, id);
    assert.equal(changed.zones.length, detailLayout(id).count);
    assert.deepEqual(changed.zones.flat().sort(), base.zones.flat().sort());
    assert.deepEqual(changeDetailLayout(changed, "1").zones.flat().sort(), base.zones.flat().sort());
  }
});

test("PY-22 widgets move between slots and keep the chosen mobile order", () => {
  const moved = moveDetailWidget(base, { zone: 1, index: 0 }, { zone: 0, index: 0 });
  assert.deepEqual(moved.zones, [["history", "info", "rates"], []]);
  assert.equal(moveDetailWidget(base, { zone: 1, index: 5 }, { zone: 0 }), base);
  assert.deepEqual(mobileWidgets({ ...base, mobile: ["history", "gone"] }), ["history", "info", "rates"]);
});

test("PY-22 saved layouts and action groups drop what is unknown", () => {
  const widgets = ["info", "rates", "history"];
  assert.equal(normalizeDetailTabs(null, widgets, [base])[0], base);
  assert.equal(normalizeDetailTabs([{ name: " ", layout: "1", zones: [] }, { name: "x", layout: "no", zones: [] }], widgets, [base])[0], base);
  assert.deepEqual(normalizeDetailTabs([{ name: "A", layout: "2", zones: [["info", "hack"]] }], widgets, [base]),
    [{ name: "A", layout: "2", zones: [["info"], []], mobile: [] }]);
  assert.deepEqual(normalizeActionGroups([["edit", "edit", "hack"], "x", ["status"]], payrollRowActionDefaults.products), [["edit"], [], ["status"]]);
  assert.deepEqual(normalizeActionGroups(undefined, payrollRowActionDefaults.products), payrollRowActionDefaults.products);
});
