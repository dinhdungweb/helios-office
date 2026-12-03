import { Prisma } from "@prisma/client";
import { summarizePayrollRows } from "./payroll-cycle-summary";

const parent = { id: "root", parentId: null, name: "Công ty" };
const child = { id: "sales", parentId: parent.id, name: "Kinh doanh", businessUnit: "Thương mại" };
const keys = { calculation: ["ESTIMATE", "DAYS"], excel: ["COMMENT", "DAYS"] };

function row(currency: string, net: string, estimate: string, days: string) {
  return {
    employee: { department: child, position: { id: "sales", name: "Kinh doanh" }, jobTitle: null },
    currency, grossAmount: null, netAmount: new Prisma.Decimal(net),
    calculation: { totals: { ESTIMATE: estimate, DAYS: days } },
    imported: { DAYS: days, COMMENT: "Ghi chú" }
  };
}

it("sums saved numeric columns by visible department, including parent totals and distinct currencies", () => {
  const result = summarizePayrollRows([
    row("VND", "5000", "0.3703703703703703703703703703703703703704", "10"),
    row("VND", "-10", "0.3333333333333333333333333333333333333333", "9"),
    row("USD", "20", "0", "1")
  ], keys, [parent, child]);
  const company = result.summaries.department.find(({ label, currency }) => label === "Công ty" && currency === "VND");
  expect(company).toMatchObject({
    depth: 0, hasChildren: true, count: 2, gross: null, net: "4990",
    values: { calc_ESTIMATE: "0.7037037037037037037037037037037037037037", calc_DAYS: "19", excel_DAYS: "19" }
  });
  expect(company?.values).not.toHaveProperty("excel_COMMENT");
  expect(result.summaries.department.find(({ label, currency }) => label === "Kinh doanh" && currency === "VND")).toMatchObject({ depth: 1, count: 2 });
  expect(result.summaries.currency.find(({ currency }) => currency === "USD")).toMatchObject({ count: 1, net: "20", values: { calc_ESTIMATE: "0" } });
  expect(result.departments).toHaveLength(2);
});

it("keeps department data within the directory visible to the caller", () => {
  const result = summarizePayrollRows([row("VND", "5000", "1", "10")], keys, [child]);
  expect(result.summaries.department).toEqual([expect.objectContaining({ label: child.name, depth: 0, count: 1 })]);
});
