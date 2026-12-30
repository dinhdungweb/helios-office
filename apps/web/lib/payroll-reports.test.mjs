import assert from "node:assert/strict";
import test from "node:test";
import { payrollReportFilterError, payrollReportFilterQuery, payrollReportGroups, payrollReportQuery } from "./payroll-reports.ts";

const filter = { year: "2026", month: "05/2025", level: "2", departments: ["a", "b"], status: "LEAVE", keyword: "THANG", q: " an " };

test("each report only sends its own filters", () => {
  assert.equal(payrollReportFilterQuery("received", filter), "year=2026&departments=a%2Cb&status=LEAVE&keyword=THANG&q=an");
  assert.equal(payrollReportFilterQuery("real", filter), "year=2025&month=5&level=2&departments=a%2Cb");
  assert.equal(payrollReportFilterQuery("ratio", { ...filter, departments: [] }), "year=2026");
  assert.equal(payrollReportQuery({ year: "2026", other: "x", q: ["a"], status: "" }), "year=2026");
});

test("a report asks for the period it needs", () => {
  assert.equal(payrollReportFilterError("month", { ...filter, year: "" }), "");
  assert.equal(payrollReportFilterError("month", { ...filter, month: "13/2026" }), "Tháng không hợp lệ");
  assert.equal(payrollReportFilterError("year", { ...filter, year: "26" }), "Năm không hợp lệ");
});

test("the list keeps the order of the groups", () => {
  const items = [{ key: "a", group: "1" }, { key: "b", group: "2" }, { key: "c", group: "1" }];
  assert.deepEqual(payrollReportGroups(items).map(({ label, rows }) => [label, rows.map(({ key }) => key)]), [["1", ["a", "c"]], ["2", ["b"]]]);
});
