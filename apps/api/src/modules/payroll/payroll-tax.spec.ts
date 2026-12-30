import { payrollTaxPeriod } from "./payroll-tax.controller";
import { companyOf, payrollTaxFigures } from "./payroll-tax";

const entry = (month: string, values: Record<string, string> = {}, dependents = 0) => ({ month, values, dependents });

// Figures read on 1Office Trial: "Thuế thu nhập cá nhân năm 2023", "quý 2/2025" and "năm 2022".
it("adds up personal relief, dependents and insurance like 1Office", () => {
  expect(payrollTaxFigures("year", [entry("2023-11", { DEDUCT_INSURANCE: "505000", NUMBER_RELATION: "1" }), entry("2023-12", { NUMBER_RELATION: "1" })]))
    .toMatchObject({ dependents: "2", perDependent: "4400000", self: "22000000", insurance: "505000", deduction: "31305000", due: "0" });
  expect(payrollTaxFigures("quarter", [entry("2025-06", { DEDUCT_INSURANCE: "1050000" })])).toMatchObject({ self: "11000000", deduction: "12050000", tax: "0" });
});

it("settles the year against the tax already withheld", () => {
  expect(payrollTaxFigures("year", [entry("2022-01", { PIT: "253905" }), entry("2022-02")])).toMatchObject({ tax: "253905", due: "0", remaining: "0", overpaid: "253905" });
  expect(payrollTaxFigures("year", [entry("2022-01", { PIT: "-1500" })])).toMatchObject({ tax: "-1500", remaining: "1500", overpaid: "0" });
  const year = Array.from({ length: 12 }, (_, index) => entry(`2026-${String(index + 1).padStart(2, "0")}`, { TAXABLE_INCOME: "35500000", PIT: "1000000" }));
  // 20 million a month after relief: 5% of 10 million and 10% of the next 10 million.
  expect(payrollTaxFigures("year", year)).toMatchObject({ assessable: "240000000", due: "18000000", tax: "12000000", remaining: "6000000", overpaid: "0" });
});

it("counts relief once a month for a person on several payrolls", () => {
  expect(payrollTaxFigures("month", [entry("2026-12", { TAXABLE_INCOME: "20000000", PIT: "100" }, 1), entry("2026-12", { TAXABLE_INCOME: "10000000", PIT: "50" }, 1)]))
    .toMatchObject({ self: "15500000", dependents: "1", taxable: "30000000", deduction: "21700000", assessable: "8300000", tax: "150", rate: null });
});

it("takes the columns of the payroll first and ignores values that are not numbers", () => {
  expect(payrollTaxFigures("month", [entry("2026-12", { TAXABLE_INCOME: "20000000", DEDUCT_TOTAL: "16000000", ASSESSABLE_INCOME: "4000000", RATE_TAX: "5", GROSS_INCOME: "loi" }, 3)]))
    .toMatchObject({ deduction: "16000000", assessable: "4000000", rate: "5", gross: "0", dependents: "3" });
});

it("reads the period in Vietnam time and labels it like 1Office", () => {
  const now = new Date("2026-11-30T18:00:00Z");
  expect(payrollTaxPeriod({}, now)).toMatchObject({ view: "month", keys: ["2026-12"], label: "tháng 12/2026" });
  expect(payrollTaxPeriod({ view: "quarter" }, now)).toMatchObject({ keys: ["2026-10", "2026-11", "2026-12"], label: "quý 4/2026" });
  expect(payrollTaxPeriod({ view: "month", months: "5,4,5", year: "2025" }, now).keys).toEqual(["2025-04", "2025-05"]);
  expect(payrollTaxPeriod({ view: "year", year: "2025" }, now)).toMatchObject({ label: "năm 2025", months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] });
});

it("finds the closest company and survives a loop in the tree", () => {
  const row = (id: string, parentId: string | null, permissionStructure = "department") => [id, { id, name: id, parentId, permissionStructure }] as const;
  const tree = new Map([row("root", null, "company"), row("child", "root", "company"), row("team", "child"), row("a", "b"), row("b", "a")]);
  expect(companyOf("team", tree)?.id).toBe("child");
  expect(companyOf("a", tree)).toBeNull();
});
