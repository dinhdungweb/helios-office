import { Workbook } from "exceljs";
import { payrollTaxFormPeriod, payrollTaxPeriod } from "./payroll-tax.controller";
import { payrollTaxFormLines, writePayrollTaxForm } from "./payroll-tax-form";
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

const values = (lines: ReturnType<typeof payrollTaxFormLines>["lines"]) => Object.fromEntries(lines.map(([, , code, , value]) => [code, value]));

it("fills form 05/KK-TNCN for a month or a quarter", () => {
  const rows = [entry("2026-12", { TAXABLE_INCOME: "40000000", PIT: "900000" }), entry("2026-12", { TAXABLE_INCOME: "10000000" })].map((row) => payrollTaxFigures("month", [row]));
  const { lines, settlement } = payrollTaxFormLines({ annual: false, rows });
  expect(values(lines)).toEqual({ "[16]": 2, "[17]": 2, "[18]": 1, "[19]": 1, "[20]": 0, "[21]": 50000000, "[22]": 50000000, "[23]": 0, "[24]": 0, "[25]": 0,
    "[26]": 40000000, "[27]": 40000000, "[28]": 0, "[29]": 900000, "[30]": 900000, "[31]": 0, "[32]": 0 });
  expect(lines.find(([number]) => number === "5")?.[1]).toBe("Tổng thu nhập chịu thuế trả cho cá nhân thuộc diện phải khấu trừ thuế [26]=[27]+[28]");
  expect(settlement).toEqual([]);
});

it("fills form 05/QTT-TNCN and waives balances up to 50,000", () => {
  const settle = (due: string, tax: string, dependents = "0") => ({ ...payrollTaxFigures("year", [entry("2026-12")]), taxable: "1000", tax, due, dependents,
    remaining: String(Math.max(0, Number(due) - Number(tax))), overpaid: String(Math.max(0, Number(tax) - Number(due))) });
  const { lines, settlement } = payrollTaxFormLines({ annual: true, rows: [settle("150000", "100000", "2"), settle("300000", "100000"), settle("0", "30000")] });
  expect(values(lines)).toMatchObject({ "[16]": 3, "[18]": 3, "[21]": 0, "[22]": 1, "[23]": 3000, "[28]": 3000, "[31]": 230000, "[34]": 0 });
  expect(values(settlement)).toEqual({ "[35]": 3, "[36]": 230000, "[37]": 0, "[38]": 450000, "[39]": 50000, "[40]": 170000, "[41]": 0 });
});

it("writes a form Excel can open, with or without people", async () => {
  for (const annual of [true, false]) {
    const book = new Workbook();
    await book.xlsx.load(await writePayrollTaxForm({ annual, rows: [], company: "Công ty QA", taxCode: "", signedOn: "30/12/2026", period: "Năm 2026" }) as never);
    const text = JSON.stringify(book.worksheets[0].getSheetValues());
    expect(text).toContain(annual ? "MẪU 05/QTT-TNCN" : "MẪU 05/KK-TNCN");
    expect(text).toContain("Công ty QA");
    expect(text.includes("II. NGHĨA VỤ QUYẾT TOÁN THAY CHO CÁ NHÂN")).toBe(annual);
  }
  expect(payrollTaxFormPeriod({ view: "quarter", year: "2026", quarter: 4, months: [10, 11, 12] })).toBe("Quý 4 năm 2026");
  expect(payrollTaxFormPeriod({ view: "month", year: "2026", quarter: 4, months: [12] })).toBe("Tháng 12 năm 2026");
});
