import test from "node:test";
import assert from "node:assert/strict";
import { catalogMapping } from "./contract-catalog-import.ts";
import { gradeColumns } from "./salary-grade-mapping.ts";

const name = { field: "name", column: "A" };
const amount = { field: "amount", column: "CB" };
const code = { field: "code", column: "C" };

test("CT-17/18 reuse only the selected fields in original order and discard other input", () => {
  assert.deepEqual(catalogMapping("allowance", [amount, { ...name, key: 5, value: "hidden" }]),
    [{ key: 0, ...amount }, { key: 1, ...name }]);
  for (const { value: column } of gradeColumns) {
    const rows = catalogMapping("salary", [code, { ...name, column }]);
    assert.equal(rows.length, column === code.column ? 0 : 2);
  }
});

test("CT-17/18 ignore incomplete, cross-catalog and malformed preferences", () => {
  for (const value of [null, false, {}, [name], [name, amount], [code, name, name],
    [name, { ...code, column: "A" }], [name, { ...code, column: "CC" }], [name, null]]) {
    assert.deepEqual(catalogMapping("salary", value), []);
  }
  assert.deepEqual(catalogMapping("allowance", [name, code, amount]), []);
});
