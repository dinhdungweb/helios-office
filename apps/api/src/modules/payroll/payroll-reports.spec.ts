import { departmentRows, payrollReportFigures, payrollReportGrid, payrollReportHeading, type PayrollReportEntry } from "./payroll-reports";

const departments = [{ id: "co", name: "Công ty", parentId: null }, { id: "kho", name: "Kho", parentId: "co" }, { id: "ca", name: "Ca 1", parentId: "kho" }, { id: "kd", name: "Kinh doanh", parentId: "co" }];
const people = [{ id: "a", code: "01", name: "An" }, { id: "b", code: "02", name: "Bình" }];
const entry = (employeeId: string, departmentId: string, month: number, values: Record<string, string>, net: string, gross: string | null = null): PayrollReportEntry =>
  ({ employeeId, departmentId, month, ...payrollReportFigures(values, [{ key: "LNC", source: "system", value: "SALARY_6" }], { gross, net }) });
const entries = [
  entry("a", "ca", 1, { LNC: "600", SALARY_ALLOW: "100", DEDUCT_INSURANCE: "50", PIT: "10", SALARY_TYPE_CB: "500" }, "800", "1000"),
  entry("a", "ca", 3, { SALARY_6: "400" }, "400"),
  entry("b", "kd", 1, { SALARY_6: "300", SALARY_4: "700", SALARY_ALLOW: "loi" }, "2000", "3000")
];
const grid = (key: Parameters<typeof payrollReportGrid>[0], own = entries, level: number | null = null, roots: string[] = []) =>
  payrollReportGrid(key, { entries: own, people, departments, roots, level });
const cells = (rows: ReturnType<typeof grid>["rows"], id: string) => rows.find((row) => row.id === id)!.cells;

it("numbers the department tree like 1Office", () => {
  expect(departmentRows(departments, [], null).map(({ label, level }) => [label, level])).toEqual([["A. Công ty", 0], ["1. Kho", 1], ["1.1. Ca 1", 2], ["2. Kinh doanh", 1]]);
  // A chosen department becomes the top; one inside another chosen department is not repeated.
  expect(departmentRows(departments, ["kho", "ca"], null).map(({ label }) => label)).toEqual(["A. Kho", "1. Ca 1"]);
  expect(departmentRows(departments, [], 1).map(({ id }) => id)).toEqual(["co", "kho", "kd"]);
  const many = Array.from({ length: 28 }, (_, index) => ({ id: String(index), name: "P", parentId: null }));
  expect(departmentRows(many, [], null).slice(25).map(({ label }) => label)).toEqual(["Z. P", "AA. P", "AB. P"]);
});

it("does not loop on a broken department tree", () => {
  const loop = [{ id: "x", name: "X", parentId: "y" }, { id: "y", name: "Y", parentId: "x" }];
  expect(departmentRows(loop, ["x"], null).map(({ id }) => id)).toEqual(["x", "y"]);
});

it("lists the 13th month by person and divides the year by 12", () => {
  const { columns, rows } = grid("received");
  expect(columns.map(({ label }) => label).slice(-2)).toEqual(["Tổng lương cơ bản", "Trung bình"]);
  expect(cells(rows, "a")).toMatchObject({ m1: "800", m2: "0", m3: "400", total: "1200", average: "100" });
  expect(cells(grid("basic").rows, "a")).toMatchObject({ m1: "500", total: "500", average: "41.67" });
  // Only people with an insurance deduction.
  expect(grid("insurance").rows).toMatchObject([{ id: "a", cells: { total: "50", m1: "50" } }]);
});

it("computes averages and shares from the totals of the branch", () => {
  const january = entries.filter(({ month }) => month === 1);
  const { rows } = grid("real", january);
  expect(cells(rows, "co")).toMatchObject({ people: "2", average: "2000", dayWage: "22.5", salesWage: "17.5", gross: "4000", allowance: "100", insurance: "50", tax: "10", net: "2800", share: "70" });
  // The hidden level still counts in the row above it.
  expect(cells(grid("real", january, 1).rows, "kho")).toMatchObject({ people: "1", gross: "1000", share: "80" });
  const cost = grid("month", january).rows;
  expect(cells(cost, "kho")).toEqual({ department: "1. Kho", wage: "600", wageShare: "66.67", allowance: "100", insurance: "50", cost: "750", costShare: "71.43" });
});

it("averages the year over the months with a payroll and gives each month its share", () => {
  expect(cells(grid("year").rows, "co")).toMatchObject({ total: "4400", average: "2200", g1: "4000", p1: "2", a1: "2000", g2: "0", p2: "0", a2: "0", g3: "400" });
  const { rows } = grid("ratio");
  expect(rows).toHaveLength(12);
  expect(rows[2].cells).toMatchObject({ month: "Tháng 3", dayWage: "30.77", net: "12.5", tax: "0" });
  expect(grid("ratio", []).rows).toEqual([]);
});

it("names each report with its period", () => {
  expect(payrollReportHeading("real", "2023", 5)).toBe("Báo cáo thống kê lương thực trả tháng 05/2023");
  expect(payrollReportHeading("ratio", "2023", 5)).toBe("Tỉ lệ lương hàng tháng trong năm 2023");
});
