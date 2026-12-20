import assert from "node:assert/strict";
import { test } from "node:test";
import {
  gradeScale, updateGradeScale, validatedLevels, gradeDifference, gradeStepDifference, editGradeRow, removeGradeRow,
  duplicateGradeCode, pastedGradeAmount
} from "./salary-grade-generator.ts";

test("HR-04 Trial starts with an empty calculation and a placeholder first row", () => {
  const draft = gradeScale();
  assert.equal(draft.count, "");
  assert.equal(draft.method, "even");
  assert.equal(draft.kind, "fixed");
  assert.deepEqual(draft.rows, [{ level: 1, min: "", max: "", months: "12" }]);
  assert.ok("error" in validatedLevels(draft));
});

test("HR-04 Trial fixed scale is linear and compares the displayed amounts to the prior step", () => {
  const scale = updateGradeScale(gradeScale(), { min: "1820164", count: "3", percent: "10" });
  assert.equal(scale.increment, "182016");
  assert.deepEqual(validatedLevels(scale), { levels: [
    { level: 1, months: 12, amount: 1820164 },
    { level: 2, months: 12, amount: 2002000 },
    { level: 3, months: 0, amount: 2184000 }
  ] });
  assert.deepEqual(scale.rows.map((row, i) => gradeDifference(row.min, scale.rows[i-1]?.min)),
    ["—", "+181.836đ (+10%)", "+182.000đ (+9.1%)"]);
  assert.equal(gradeDifference("5000", "0"), "+5.000đ");
});

test("HR-04 fixed steps and percentages recalculate from the most recently entered basis", () => {
  const base = updateGradeScale(gradeScale(), { min: "4000000", count: "3", increment: "100000" });
  assert.equal(base.percent, "2.5");
  const doubled = updateGradeScale(base, { min: "8000000" });
  assert.equal(doubled.increment, "100000");
  assert.deepEqual(doubled.rows.map(r => r.min), ["8000000", "8100000", "8200000"]);
  const byPercent = updateGradeScale(doubled, { percent: "12.5" });
  assert.equal(byPercent.increment, "1000000");
  assert.equal(updateGradeScale(byPercent, { min: "4000000" }).increment, "500000");
});

test("HR-04 manual edits preserve exact values, last blank duration, and custom periods", () => {
  const source = { kind: "range", levels: [
    { level: 1, min: 1820164, max: 2345678, months: 6 },
    { level: 2, min: 3900012, max: 5400234, months: 0 }
  ] };
  const draft = gradeScale(source);
  assert.equal(draft.method, "custom");
  assert.equal(draft.rows[1].months, "");
  assert.deepEqual(validatedLevels(draft), { levels: source.levels });
  const extended = updateGradeScale(draft, { count: "3" });
  assert.deepEqual(extended.rows.map(row => row.months), ["6", "12", ""]);
  assert.ok("error" in validatedLevels(extended));
  const changed = editGradeRow(editGradeRow(extended, 2, "min", "6000012"), 2, "max", "7000023");
  assert.deepEqual(validatedLevels(removeGradeRow(changed, 1)), { levels: [
    source.levels[0], { level: 2, min: 6000012, max: 7000023, months: 0 }
  ] });
  const first = editGradeRow(changed, 0, "min", "1234001");
  assert.equal(first.min, "1820164");
  assert.equal(first.rows[0].min, "1234001");
  assert.equal(first.rows[1].min, "3900012");
  assert.equal(first.rows[2].max, "7000023");
});

test("HR-04 rejects empty values, out-of-range periods, invalid ranges and overflows", () => {
  const valid = updateGradeScale(gradeScale(), { count: "2", min: "5000000", increment: "1000000" });
  for (const patch of [
    { count: "1000" }, { count: "0" }, { min: "" }, { min: "999999999999" }, { increment: "" },
    { kind: "range", max: "" }, { kind: "range", max: "4000000" }
  ]) assert.ok("error" in validatedLevels(updateGradeScale(valid, patch)));
  for (const value of ["", "-1", "1.5", "1201"]) {
    assert.ok("error" in validatedLevels(editGradeRow(valid, 0, "months", value)));
  }
});

test("HR-04 Trial percentage range increases both bounds by the same step and compares midpoints", () => {
  const scale = updateGradeScale(gradeScale(),
    { kind: "range", min: "2000000", max: "2750000", count: "3", percent: "10" });
  assert.deepEqual(validatedLevels(scale), { levels: [
    { level: 1, months: 12, min: 2000000, max: 2750000 },
    { level: 2, months: 12, min: 2200000, max: 2950000 },
    { level: 3, months: 0, min: 2400000, max: 3150000 }
  ] });
  assert.deepEqual(scale.rows.map((_, i) => gradeStepDifference(scale, i)),
    ["—", "+200.000đ (+8.4%)", "+200.000đ (+7.8%)"]);
});

test("HR-04 Trial coefficient scales multiply the unrounded base and restore editable factors", () => {
  const initial = updateGradeScale(gradeScale(), { kind: "coefficient" });
  assert.equal(initial.coefficient, "1");
  const scale = updateGradeScale(initial, { min: "1820164", coefficient: "1.5", count: "3", increment: "0.25" });
  assert.equal(scale.percent, "16.7");
  const levels = [
    { level: 1, months: 12, amount: 2730246, coefficient: 1.5 },
    { level: 2, months: 12, amount: 3185287, coefficient: 1.75 },
    { level: 3, months: 0, amount: 3640328, coefficient: 2 }
  ];
  assert.deepEqual(validatedLevels(scale), { levels });
  assert.deepEqual(scale.rows.map((_, i) => gradeStepDifference(scale, i)),
    ["—", "+0,25 (+455.041đ)", "+0,25 (+455.041đ)"]);
  const reopened = gradeScale({ kind: "coefficient", baseAmount: 1820164, levels });
  assert.equal(reopened.method, "custom");
  assert.equal(reopened.min, "1820164");
  assert.deepEqual(validatedLevels(reopened), { levels });
  const changed = editGradeRow(reopened, 1, "coefficient", "1.750001");
  assert.equal(changed.rows[1].min, "3185289");
  assert.equal(changed.rows[0].min, "2730246");
  assert.equal(removeGradeRow(changed, 0).min, "1820164");
  assert.deepEqual(updateGradeScale(changed, { min: "1000000" }).rows.map(r => r.min),
    ["1500000", "1750001", "2000000"]);
});

test("HR-04 applies coefficient precision, validates limits and clears factors on switching units", () => {
  const base = updateGradeScale(gradeScale(), { kind: "coefficient", min: "100", count: "3", percent: "25" });
  assert.equal(base.increment, "0.25");
  const switched = updateGradeScale(base, { kind: "fixed", increment: "100000" });
  assert.equal(switched.rows[0].coefficient, undefined);
  assert.deepEqual(validatedLevels(switched).levels[0], { level: 1, amount: 100, months: 12 });
  for (const value of ["", "0", "-1", "0.0000001", "1000000"]) {
    assert.ok("error" in validatedLevels(updateGradeScale(base, { coefficient: value })));
  }
  for (const min of ["", "0", "999999999999"]) {
    assert.ok("error" in validatedLevels(updateGradeScale(base, { min })));
  }
});

test("HR-04 rounds exact half đồng up for fractional coefficients", () => {
  const scale = updateGradeScale(gradeScale(), { kind: "coefficient", min: "2000100", coefficient: "1.005", count: "1" });
  assert.equal(scale.rows[0].min, "2010101");
});

test("HR-04 Trial duplicate recalculates differences on both sides of the edited factor and retains tenure", () => {
  const original = {
    kind: "coefficient", baseAmount: 2000000,
    levels: [
      { level: 1, months: 12, amount: 3000000, coefficient: 1.5 },
      { level: 2, months: 12, amount: 3500000, coefficient: 1.75 },
      { level: 3, months: 0, amount: 4000000, coefficient: 2 }
    ]
  };
  const draft = gradeScale(original);
  assert.equal(draft.method, "custom");
  assert.equal(draft.increment, "");
  assert.equal(draft.percent, "");
  assert.equal(gradeStepDifference(draft, 1), "+0,25 (+500.000đ)");
  const edited = editGradeRow(editGradeRow(draft, 1, "coefficient", "1.85"), 0, "months", "6");
  const saved = validatedLevels(edited);
  assert.deepEqual(saved, { levels: [
    { ...original.levels[0], months: 6 },
    { ...original.levels[1], coefficient: 1.85, amount: 3700000 },
    original.levels[2]
  ] });
  const reopened = gradeScale({ ...original, ...saved });
  assert.deepEqual(reopened.rows.map((_, i) => gradeStepDifference(reopened, i)),
    ["—", "+0,35 (+700.000đ)", "+0,15 (+300.000đ)"]);
  assert.deepEqual(reopened.rows.map(row => row.months), ["6", "12", ""]);
  assert.deepEqual(validatedLevels(draft), { levels: original.levels });
});

test("HR-04 Trial even amounts can be overridden without switching method or losing the other levels", () => {
  const scale = updateGradeScale(gradeScale(), { min: "2012000", count: "3", percent: "10" });
  assert.deepEqual(scale.rows.map(row => row.min), ["2012000", "2213000", "2414000"]);
  const edited = editGradeRow(scale, 1, "min", "2333333");
  assert.equal(edited.method, "even");
  assert.deepEqual(edited.rows.map((_, i) => gradeStepDifference(edited, i)),
    ["—", "+321.333đ (+16%)", "+80.667đ (+3.5%)"]);
  assert.equal(validatedLevels(edited).levels[1].amount, 2333333);
  const firstEdited = editGradeRow(edited, 0, "min", "2014000");
  assert.equal(firstEdited.min, "2012000");
  assert.deepEqual(firstEdited.rows.map(row => row.min), ["2014000", "2333333", "2414000"]);
  assert.deepEqual(validatedLevels(firstEdited).levels.map(row => row.amount), [2014000, 2333333, 2414000]);
  const cleared = updateGradeScale(edited, { count: "" });
  assert.deepEqual(cleared.rows, edited.rows);
  assert.deepEqual(updateGradeScale(cleared, { count: "3" }).rows, edited.rows);
});

test("HR-04 replacing a custom count keeps edited amounts and restores the former last row's tenure", () => {
  const custom = gradeScale({ kind: "fixed", levels: [
    { level: 1, months: 6, amount: 2012000 },
    { level: 2, months: 0, amount: 2333333 }
  ] });
  const bigger = updateGradeScale(updateGradeScale(custom, { count: "" }), { count: "3" });
  assert.deepEqual(bigger.rows.map(row => [row.min, row.months]),
    [["2012000", "6"], ["2333333", "12"], ["", ""]]);
  assert.deepEqual(updateGradeScale(bigger, { count: "2" }).rows, custom.rows);
});

test("HR-04 Trial custom range edits leave generator values intact and compare midpoints", () => {
  const source = gradeScale({ kind: "range", levels: [
    { level: 1, min: 2000000, max: 2650000, months: 6 },
    { level: 2, min: 2200000, max: 2850000, months: 0 }
  ] });
  assert.equal(gradeStepDifference(source, 1), "+200.000đ (+8.6%)");
  const edited = editGradeRow(source, 0, "min", "2050000");
  assert.equal(edited.min, "2000000");
  assert.equal(gradeStepDifference(edited, 1), "+175.000đ (+7.4%)");
  assert.equal(validatedLevels(edited).levels[0].min, 2050000);
});

test("HR-04 Trial method switches preserve edited amounts and the last increase settings", () => {
  const initial = updateGradeScale(gradeScale(), { min: "2012000", count: "3", percent: "10" });
  const edited = editGradeRow(editGradeRow(initial, 0, "min", "2014000"), 1, "min", "2333333");
  const manual = updateGradeScale(edited, { method: "custom" });
  assert.equal(manual.min, "2012000");
  assert.equal(manual.increment, "201200");
  assert.equal(manual.percent, "10");
  assert.deepEqual(manual.rows.map(row => row.min), ["2014000", "2333333", "2414000"]);
  assert.deepEqual(updateGradeScale(manual, { method: "even" }), edited);
  const reopened = gradeScale({ kind: "fixed", ...validatedLevels(manual) });
  const toggled = updateGradeScale(reopened, { method: "even" });
  assert.deepEqual(toggled.rows, reopened.rows);
  assert.deepEqual(updateGradeScale(toggled, { method: "custom" }), reopened);
});

test("HR-04 method switches retain edited factors and regenerate only after entering a new step", () => {
  const initial = updateGradeScale(gradeScale(), {
    kind: "coefficient", min: "2000000", coefficient: "1.5", increment: "0.25", count: "3"
  });
  const edited = editGradeRow(initial, 1, "coefficient", "1.85");
  const switched = updateGradeScale(updateGradeScale(edited, { method: "custom" }), { method: "even" });
  assert.deepEqual(switched.rows.map(row => row.min), ["3000000", "3700000", "4000000"]);
  assert.equal(switched.increment, "0.25");
  assert.equal(switched.percent, "16.7");
  assert.deepEqual(updateGradeScale(switched, { increment: "0.5" }).rows.map(row => row.min),
    ["3000000", "4000000", "5000000"]);
});

test("HR-04 pasting VND accepts thousands separators and zero decimals without multiplying salary", () => {
  for (const value of ["2000000", "2.000.000", "2,000,000", "2 000 000", "2000000.00",
    "2,000,000.00", "2.000.000,00", "2\u00a0000\u00a0000,0", " 2000000,00\n"]) {
    assert.equal(pastedGradeAmount(value), "2000000", value);
  }
  assert.equal(pastedGradeAmount("0.00"), "0");
  assert.equal(pastedGradeAmount("999,999,999,999.00"), "999999999999");
  for (const value of ["", "-1", "1e8", "1\t2", "0,123", "2000000.01", "2.000.000,50", "2,000,000.50",
    "2,000,000,00", "20,00,000", "1,000,000,000,000"]) {
    assert.equal(pastedGradeAmount(value), undefined, value);
  }
});

test("HR-04 duplicate codes reserve the Trial suffix within the field limit", () => {
  assert.equal(duplicateGradeCode("QA-01"), "QA-01-1");
  assert.equal(duplicateGradeCode("Q".repeat(100)), "Q".repeat(98) + "-1");
  assert.equal(duplicateGradeCode("Q".repeat(97) + "🟧Q"), "Q".repeat(97) + "-1");
});

test("HR-04 Trial coefficient to fixed conversion uses the displayed monthly pay instead of the base", () => {
  const source = gradeScale({ kind: "coefficient", baseAmount: 2000000, levels: [
    { level: 1, coefficient: 1.5, amount: 3000000, months: 6 },
    { level: 2, coefficient: 1.75, amount: 3500000, months: 0 }
  ] });
  const edited = editGradeRow(source, 1, "coefficient", "1.85");
  const fixed = updateGradeScale(edited, { kind: "fixed" });
  assert.equal(fixed.min, "2000000");
  assert.deepEqual(fixed.rows.map(row => row.coefficient), [undefined, undefined]);
  assert.deepEqual(validatedLevels(fixed), { levels: [
    { level: 1, amount: 3000000, months: 6 },
    { level: 2, amount: 3700000, months: 0 }
  ] });
  assert.equal(edited.rows[1].coefficient, "1.85");
});
