import assert from "node:assert/strict";
import { test } from "node:test";
import { contractTableLayout } from "./contract-table-layout.ts";

test("CT-17/18 keeps the Trial column edges for a 1000px viewport with a 6px gutter", () => {
  const allowance = contractTableLayout("allowance", 994);
  const salary = contractTableLayout("salary", 994);
  const wide = [50, 417.46875, 119.265625, 218.671875, 188.59375];
  assert.deepEqual(allowance(994), wide);
  assert.deepEqual(allowance(972), [50, 407.671875, 116.578125, 213.46875, 184.28125]);
  assert.deepEqual(allowance(962), [50, 401.859375, 115.984375, 209.875, 184.28125]);
  assert.deepEqual(allowance(122), [50, 400, 115.984375, 208.375, 184.28125]);
  assert.deepEqual(allowance(994), wide);
  assert.deepEqual(salary(994), [50, 226.703125, 360.71875, 131.46875, 225.109375]);
  assert.deepEqual(salary(122), salary(994));
});

test("CT-17/18 retains fractional minima when opening narrow and expanding", () => {
  const allowance = contractTableLayout("allowance", 122);
  const salary = contractTableLayout("salary", 122);
  assert.deepEqual(allowance(122), [50, 310.8125, 82.8125, 148.765625, 131.546875]);
  assert.deepEqual(allowance(994), [50, 427.40625, 109.328125, 208.734375, 198.53125]);
  assert.deepEqual(salary(122), [50, 132.5, 210.828125, 76.84375, 131.546875]);
  assert.deepEqual(salary(994), [50, 218.671875, 347.890625, 129.21875, 248.21875]);
  assert.deepEqual(contractTableLayout("history", 1000)(128), [224.78125, 224.78125, 156.0625, 139.359375, 116.953125, 138.0625]);
  assert.deepEqual(contractTableLayout("allowanceDetail", 984)(112), [53.828125, 87.375, 400, 298.703125]);
});

function check(actual, expected) {
  assert.equal(actual.length, expected.length);
  actual.forEach((width, i) => assert.ok(Math.abs(width - expected[i]) < .15, `column ${i}: ${width} vs ${expected[i]}`));
}

// Chrome measurements on Trial, allowance and salary imports 4011 and 4012.
const cases = [
  ["allowance", 994, 756, [50,400,116,208.4,184.3], [50,427.4,109.3,208.7,198.5]],
  ["salary", 994, 756, [50,226.7,360.7,131.5,225.1], [50,218.7,357.8,129.2,238.3]],
  ["history", 1000, 762, [224.8,224.8,156.1,139.4,117,138.1], [220,220,160,140,120,140]],
  ["allowanceDetail", 984, 746, [53.8,87.4,400,298.7], [68.9,118.1,511.7,285.4]],
  ["salaryDetail", 984, 746, [53.8,87.4,400,400], [68.9,118.1,393.6,403.5]]
];

for (const [kind, wide, narrow, shrunk, expanded] of cases) {
  test(`CT-17/18 ${kind} retains opening widths through repeated resize`, () => {
    const desktop = contractTableLayout(kind, wide);
    const laptop = contractTableLayout(kind, narrow);
    const original = desktop(wide);
    check(desktop(narrow), shrunk);
    check(laptop(wide), expanded);
    check(desktop(340), shrunk);
    assert.deepEqual(desktop(wide), original);
    for (const first of [340, 490, narrow, 922, wide]) {
      const size = contractTableLayout(kind, first);
      const floors = size(0);
      const minimum = floors.reduce((a,b) => a+b);
      for (let w = 300; w <= 1000; w += 7) {
        const cells = size(w);
        assert.ok(cells.every((n,i) => n >= floors[i]));
        assert.ok(Math.abs(cells.reduce((a,b) => a+b) - Math.max(w, minimum)) < .01);
      }
    }
  });
}
