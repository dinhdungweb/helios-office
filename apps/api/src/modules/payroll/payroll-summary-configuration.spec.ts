import { Prisma } from "@prisma/client";
import { summarizePayrollRows } from "./payroll-cycle-summary";
import { linksPayrollSummary } from "./payroll-summary-link";
import { validatePayrollTemplateColumns } from "./payroll-template-preview";

const departments = [{ id: "company", name: "Company", parentId: null }, { id: "a", name: "A", parentId: "company" }, { id: "b", name: "B", parentId: "company" }];
function salary(departmentId: string, currency: string, value: string, other: string) {
  return { employee: { department: { ...departments.find(row => row.id === departmentId)!, businessUnit: null }, position: null, jobTitle: null },
    currency, grossAmount: null, netAmount: new Prisma.Decimal(value), calculation: { totals: { VALUE: value, OTHER: other } }, imported: {} };
}
it("applies min/max/average to original rows, with decimal precision and separate currencies", () => {
  const rows = [salary("a", "VND", "0.1", "100"), salary("a", "VND", "0.2", "500"), salary("b", "VND", "0.6", "200"), salary("b", "USD", "99", "999")];
  const keys = { calculation: ["VALUE", "OTHER"], excel: [], aggregates: { calc_VALUE: "average" as const, calc_OTHER: "min" as const } };
  const result = summarizePayrollRows(rows, keys, departments);
  expect(result.summaries.department.find(row => row.label === "Company" && row.currency === "VND")?.values).toEqual({ calc_VALUE: "0.3", calc_OTHER: "100" });
  expect(result.summaries.department.find(row => row.label === "A")?.values.calc_VALUE).toBe("0.15");
  expect(result.summaries.currency.find(row => row.currency === "USD")?.values.calc_VALUE).toBe("99");
  const max = summarizePayrollRows(rows, { ...keys, aggregates: { calc_OTHER: "max" } }, departments);
  expect(max.summaries.currency.find(row => row.currency === "VND")?.values.calc_OTHER).toBe("500");
});
it("keeps visibility and summary rules in the saved version and excludes hidden keys from aggregates", () => {
  const columns = validatePayrollTemplateColumns([{ key: "VALUE", label: "Salary", source: "constant", value: "1", aggregate: "sum", showOnPayslip: true,
    showInSummary: false, summaryAggregate: "average" }]);
  expect(columns[0]).toMatchObject({ showInSummary: false, summaryAggregate: "average" });
  const result = summarizePayrollRows([salary("a", "VND", "1", "2")], { calculation: [], excel: [] }, departments);
  expect(result.summaries.currency[0].values).toEqual({});
});
it("leaves legacy cycles linked and obeys an explicit opt-out", () => {
  expect(linksPayrollSummary(null)).toBe(true);
  expect(linksPayrollSummary({})).toBe(true);
  expect(linksPayrollSummary({ linkSummary: false })).toBe(false);
});
