import assert from "node:assert/strict";
import test from "node:test";
import { formatFormula, formulaCall, formulaFunctions, formulaOperators, formulaWord, insertFormulaItem, searchFormula } from "./payroll-formula-editor.ts";

const keywords = [{ value: "SALARY_TYPE_CB", label: "Lương cơ bản" }, { value: "WORKDAY_ON", label: "Số ngày đi làm" }];
const fn = (name) => ({ kind: "function", fn: formulaFunctions.find((row) => row.name === name) });
const op = (symbol) => ({ kind: "operator", operator: formulaOperators.flatMap(({ items }) => items).find((row) => row.symbol === symbol) });

test("PY-06 finds the typed word and leaves quoted text alone", () => {
  assert.deepEqual(formulaWord("= ROUND(work", 12), { word: "work", start: 8 });
  assert.equal(formulaWord('= "work', 7).word, "");
  assert.equal(formulaWord("= 12", 4).word, "");
});

test("PY-06 inserts a function with the caret in its first parameter and replaces the typed word", () => {
  assert.deepEqual(insertFormulaItem("= rou", 5, fn("ROUND")), { text: "= ROUND(, )", caret: 8 });
  assert.deepEqual(insertFormulaItem("= get", 5, fn("GET_DATA_VALUE")), { text: '= GET_DATA_VALUE("", "")', caret: 18 });
  assert.deepEqual(insertFormulaItem("= MI(A)", 4, fn("MIN")), { text: "= MIN(A)", caret: 6 });
  assert.deepEqual(insertFormulaItem("= ROUND(work, 2)", 12, { kind: "keyword", keyword: keywords[1] }), { text: "= ROUND(WORKDAY_ON, 2)", caret: 18 });
});

test("PY-06 inserts operators with spaces and puts the caret inside an array", () => {
  assert.deepEqual(insertFormulaItem("A", 1, op("+")), { text: "A + ", caret: 4 });
  assert.deepEqual(insertFormulaItem("A con", 5, op("contain")), { text: "A contain ", caret: 10 });
  assert.deepEqual(insertFormulaItem("A ", 2, op("in")), { text: "A in []", caret: 6 });
});

test("PY-06 shows the parameter being typed, nested calls included", () => {
  assert.deepEqual([formulaCall("= ROUND(A, ", 11).fn.name, formulaCall("= ROUND(A, ", 11).index], ["ROUND", 1]);
  assert.equal(formulaCall("= IF(MAX(1, 2), ", 16).fn.name, "IF");
  assert.equal(formulaCall("= IF(MAX(1, 2), ", 16).index, 1);
  assert.equal(formulaCall('= IF(A = ",(", ', 15).index, 1);
  assert.equal(formulaCall("= ROUND(A, 2)", 13), null);
});

test("PY-06 searches keywords by code or Vietnamese name and functions by name", () => {
  assert.deepEqual(searchFormula("luong", keywords).map((row) => row.keyword?.value), ["SALARY_TYPE_CB"]);
  assert.deepEqual(searchFormula("round", keywords).map((row) => row.fn?.name), ["ROUND"]);
  assert.equal(searchFormula("", keywords, "functions").length, formulaFunctions.length);
});

test("PY-06 tidies the formula when the field loses focus", () => {
  assert.equal(formatFormula("=round( workday_on ,2 )"), "= ROUND(WORKDAY_ON, 2)");
  assert.equal(formatFormula("ROUND(A,)"), "= ROUND(A, )");
  assert.equal(formatFormula('if(a = "nv  a", 1,0)'), '= IF(A = "nv  a", 1, 0)');
  assert.equal(formatFormula(" 5000 "), "5000");
  assert.equal(formatFormula("="), "");
});
