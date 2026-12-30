import assert from "node:assert/strict";
import test from "node:test";
import { payrollFormulaErrors } from "./payroll-formula-errors.ts";

test("PY-08 formula errors are counted per column and message with a sample code", () => {
  const item = (code, problems) => ({ code, calculation: problems && { totals: {}, segments: [], problems } });
  const empty = { key: "NET", message: "Chưa nhập dữ liệu LUONG." };
  assert.deepEqual(payrollFormulaErrors([item("A1", [empty]), item("A2"), item("A3", [empty, { key: "TAX", message: "x" }])]), [
    { ...empty, count: 2, code: "A1" }, { key: "TAX", message: "x", count: 1, code: "A3" }
  ]);
});
