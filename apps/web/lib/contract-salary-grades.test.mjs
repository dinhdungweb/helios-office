import assert from "node:assert/strict";
import { test } from "node:test";
import { contractGradeAmount, contractGradeOptions, contractSalaryDateError } from "./contract-salary-grades.ts";

test("CT-03/05 manual gross is available only with an empty scale and a real component", () => {
  const empty = { componentId: "gross", items: [] };
  const pending = { componentId: null, items: [] };
  const active = { componentId: "gross", items: [{ id: "g" }] };
  const locked = { id: "g", level: 2, editable: false };
  const editable = { ...locked, editable: true };
  assert.deepEqual(contractGradeAmount(empty), { manualGross: "gross", readOnly: false });
  for (const [catalog, step] of [[pending], [pending, editable], [empty, locked], [empty, editable], [active], [active, locked]]) {
    assert.deepEqual(contractGradeAmount(catalog, step), { manualGross: null, readOnly: true });
  }
  assert.deepEqual(contractGradeAmount(active, editable), { manualGross: null, readOnly: false });
});

test("CT-03/05 rejects duplicate effective days in any order and impossible dates", () => {
  const check = (...dates) => contractSalaryDateError(dates.map(effectiveFrom => ({ effectiveFrom })));
  assert.equal(check(), null);
  assert.equal(check("2028-03-01", "2028-02-29"), null);
  assert.equal(check("2026-12-01", "2026-12-10", "2026-12-01"), "Các nhóm lương không được trùng ngày áp dụng.");
  assert.equal(check("2026-02-29", "2026-03-01"), "Ngày áp dụng lương không hợp lệ.");
});

test("CT-03 salary picker shows Trial coefficient labels and keeps amount and edit rights", () => {
  const grade = { id: "g", code: "QA_HR04_2012_DUP", name: "QA", kind: "coefficient", editable: false,
    levels: [{ level: 2, months: 12, coefficient: 1.85, amount: 3700000 }] };
  const [choice] = contractGradeOptions({ componentId: "gross", items: [grade] });
  assert.equal(choice.label, "QA_HR04_2012_DUP · Bậc 2 · HS 1,85 — 3.700.000");
  assert.equal(choice.value, "g/2");
  assert.equal(choice.amount, 3700000);
  assert.equal(choice.grade.editable, false);
  assert.ok(choice.searchTerms.includes("3700000"));
});

test("CT-03 empty positions have no choice and range steps start at the lower bound", () => {
  assert.deepEqual(contractGradeOptions({ items: [], componentId: null }), []);
  const [choice] = contractGradeOptions({ componentId: "gross", items: [{
    id: "r", code: "R", name: "Range", kind: "range", editable: true,
    levels: [{ level: 1, months: 12, min: 1500000, max: 2500000 }]
  }] });
  assert.equal(choice.label, "R · Bậc 1 — 1.500.000 – 2.500.000");
  assert.equal(choice.amount, 1500000);
  assert.deepEqual(choice.grade, { id: "r", level: 1, min: 1500000, max: 2500000, editable: true });
});
