import assert from "node:assert/strict";
import test from "node:test";
import { formatFormula, formulaCall, formulaFunctions, formulaIncomplete, formulaOperators, formulaWord, insertFormulaItem, insertFormulaValue, parameterValues, searchFormula } from "./payroll-formula-editor.ts";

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
  assert.deepEqual(insertFormulaItem("= get", 5, fn("GET_DATA_VALUE")), { text: '= GET_DATA_VALUE("", "", )', caret: 18 });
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
  assert.equal(formatFormula("ROUND(A,)"), "ROUND(A, )");
  assert.equal(formatFormula("month(1)*10000+YEAR( -1 )-(-a)>=2&&!b"), "MONTH(1) * 10000 + YEAR(-1) - (-A) >= 2 && !B");
  assert.equal(formatFormula('a  in [1,2] || "x"  start with "y"'), 'A in [1, 2] || "x" start with "y"');
  assert.equal(formatFormula("-5"), "-5");
  assert.equal(formatFormula('if(a = "nv  a", 1,0)'), 'IF(A = "nv  a", 1, 0)');
  assert.equal(formatFormula(" 5000 "), "5000");
  assert.equal(formatFormula("="), "");
});

test("PY-06 offers payroll types and months inside SA_* and puts the choice in place of the parameter", () => {
  const payrolls = [{ keyword: "LUONG_VP", name: "Lương văn phòng" }, { keyword: "THUONG", name: "Thưởng" }];
  assert.deepEqual(insertFormulaItem("SA_V", 4, fn("SA_VALUE")), { text: "SA_VALUE(, , )", caret: 9 });
  assert.deepEqual(parameterValues("SA_VALUE(, , )", 9, payrolls).map(({ value }) => value), ['"LUONG_VP"', '"THUONG"']);
  assert.deepEqual(parameterValues('SA_VALUE("van', 13, payrolls).map(({ value }) => value), ['"LUONG_VP"']);
  const alias = insertFormulaValue("SA_VALUE(, , )", 9, parameterValues("SA_VALUE(, , )", 9, payrolls)[0]);
  assert.deepEqual(alias, { text: 'SA_VALUE("LUONG_VP", , )', caret: 19 });
  const time = parameterValues(alias.text, 21, payrolls);
  assert.equal(time[1].description, "Một tháng trước của bảng lương hiện tại");
  assert.equal(insertFormulaValue(alias.text, 21, time[1]).text, 'SA_VALUE("LUONG_VP", "-1", )');
  assert.deepEqual(parameterValues(alias.text, 23, payrolls), []);
  assert.deepEqual(parameterValues("SA_VALUE(IF(", 12, payrolls), []);
});

test("PY-06 marks a formula that cannot be finished as typed", () => {
  for (const text of ["", "100", "-A * 2", "DATE()", "DATE(, )", "ROUND(A, )", 'SA_SUM("X", "-1", A, )', "A in [1, 2]", "SUM(A, B, C)", 'A start with "x"', "= IF(!A, 1, 0)"]) assert.equal(formulaIncomplete(text), false, text);
  for (const text of ["ROUND(", "ROUND(, )", "IF(A, 1)", "A +", '"abc', "A)", "LA(A)", "()", "A, B"]) assert.equal(formulaIncomplete(text), true, text);
});
