import assert from "node:assert/strict";
import { test } from "node:test";
import { contractGradeOptions } from "./contract-salary-grades.ts";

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
