import assert from "node:assert/strict";
import test from "node:test";
import { payrollTaxAmount, payrollTaxColumns, payrollTaxFilterQuery, payrollTaxQuery } from "./payroll-tax.ts";

const labels = (view) => payrollTaxColumns(view).flatMap((entry) => "columns" in entry ? entry.columns.map(({ label }) => `${entry.label}/${label}`) : [entry.label]);

test("the columns follow 1Office for a month, a quarter and a year", () => {
  assert.deepEqual(labels("month").slice(6), ["Thuế suất", "Thu nhập/Tổng thu nhập", "Thu nhập/Thu nhập chịu thuế", "Thu nhập/Không chịu thuế", "Giảm trừ/Số người phụ thuộc",
    "Giảm trừ/Mức miễn giảm", "Giảm trừ/Bản thân", "Giảm trừ/Bảo hiểm", "Tổng giảm trừ", "Thu nhập tính thuế", "Thuế TNCN"]);
  assert.deepEqual(labels("quarter"), labels("month"));
  assert.deepEqual(labels("year").slice(-5), ["Tổng thu nhập tính thuế", "Thuế TNCN phải nộp", "Thuế TNCN đã khấu trừ", "Thuế TNCN còn phải nộp", "Thuế TNCN đã nộp thừa"]);
});

test("the query keeps the filters of the chosen view and an explicit choice of every company", () => {
  const filter = { view: "month", year: "2026", quarter: "4", months: ["11", "12"], company: "", q: " an " };
  assert.equal(payrollTaxFilterQuery(filter), "view=month&year=2026&months=11%2C12&company=&q=an");
  assert.equal(payrollTaxFilterQuery({ ...filter, view: "quarter", company: "c", q: "" }), "view=quarter&year=2026&quarter=4&company=c");
  assert.equal(payrollTaxQuery({ view: "year", other: "x", year: ["2025"] }), "view=year");
});

test("amounts show -- for zero and keep the sign", () => {
  assert.deepEqual(["0", null, "-1500", "31305000", "8.5"].map(payrollTaxAmount), ["--", "--", "-1,500", "31,305,000", "8.5"]);
});
