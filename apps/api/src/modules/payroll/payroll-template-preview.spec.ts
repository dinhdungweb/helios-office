import { compilePayrollExpression } from "./payroll-expression";
import type { PayrollPreviewColumnDto, PayrollPreviewSegmentDto } from "./payroll-template-preview.dto";
import { previewPayrollTemplate, validatePayrollTemplateColumns } from "./payroll-template-preview";

const column = (key: string, source: PayrollPreviewColumnDto["source"], aggregate: PayrollPreviewColumnDto["aggregate"], value?: string) => ({
  key, label: key, source, aggregate, value
});
const segment = (systemValues: Record<string, string> = {}, importedValues: Record<string, string> = {}): PayrollPreviewSegmentDto => ({
  systemValues, importedValues
});

it("calculates four column sources in dependency order and aggregates two salary segments", () => {
  const columns = [
    column("THUC_NHAN", "formula", "sum", "=ROUND(LUONG_CONG + PHU_CAP - KHAU_TRU; 0)"),
    column("LUONG_CONG", "formula", "sum", "LUONG_CO_BAN / CONG_CHUAN * CONG_LAM"),
    column("LUONG_CO_BAN", "system", "last", "SALARY_TYPE_CB"),
    column("CONG_CHUAN", "system", "min", "NUMBER_WORKDAY"),
    column("CONG_LAM", "system", "sum", "CAL_WORKDAY"),
    column("PHU_CAP", "constant", "max", "100000"),
    { ...column("KHAU_TRU", "import", "sum"), showOnPayslip: false }
  ];
  const first = segment({ SALARY_TYPE_CB: "10000000", NUMBER_WORKDAY: "20", CAL_WORKDAY: "8.5" }, { KHAU_TRU: "25000" });
  const second = segment({ SALARY_TYPE_CB: "12000000", NUMBER_WORKDAY: "20", CAL_WORKDAY: "10" }, { KHAU_TRU: "45000" });
  const preview = previewPayrollTemplate({ columns, segments: [first, second] });
  expect(preview.segments.map(({ THUC_NHAN }) => THUC_NHAN)).toEqual(["4325000", "6055000"]);
  expect(preview.totals).toEqual({
    THUC_NHAN: "10380000", LUONG_CONG: "10250000", LUONG_CO_BAN: "12000000",
    CONG_CHUAN: "20", CONG_LAM: "18.5", PHU_CAP: "100000", KHAU_TRU: "70000"
  });
  expect(preview.columns.at(-1)?.showOnPayslip).toBe(false);
});

it("preserves decimal precision, precedence and rounded negative values", () => {
  const evaluate = (formula: string) => compilePayrollExpression(formula).evaluate(new Map()).toFixed();
  expect(evaluate("0.1+0.2")).toBe("0.3");
  expect(evaluate("2 * (3 + 4) - 9 / 3")).toBe("11");
  expect(evaluate("ROUND(-1.25, 1)")).toBe("-1.3");
  expect(evaluate("SUM(MIN(9,2), MAX(3,4))")).toBe("6");
});

it.each([
  [[column("A", "formula", "sum", "B+1"), column("B", "formula", "sum", "A")], "vòng lặp"],
  [[column("A", "formula", "sum", "B+1")], "từ khóa không có"],
  [[column("A", "constant", "sum", "1"), column("a", "constant", "sum", "2")], "Trùng từ khóa"],
  [[column("A", "formula", "sum", "1/0")], "Dòng 1, cột A: Không thể chia cho 0"],
  [[column("A", "import", "sum")], "Dòng 1, cột A: Thiếu dữ liệu"],
  [[column("A", "formula", "sum", "INDIRECT(1)")], "Hàm INDIRECT chưa được hỗ trợ"],
  [[column("A", "formula", "sum", "1+2 3")], "ký tự sau biểu thức"],
  [[column("A", "system", "sum", "RAW_PRIVATE_VALUE")], "nguồn hệ thống hợp lệ"]
] as const)("rejects an invalid template or inputs %#", (columns, message) => {
  expect(() => previewPayrollTemplate({ columns: [...columns], segments: [segment()] })).toThrow(message);
});

it("normalizes a saved configuration without requiring per-employee values", () => {
  expect(validatePayrollTemplateColumns([
    { ...column("a", "import", "sum"), label: " Đơn giá " },
    column("b", "formula", "sum", " A * 2 ")
  ])).toEqual([
    { key: "A", label: "Đơn giá", source: "import", aggregate: "sum", showOnPayslip: true },
    { key: "B", label: "b", source: "formula", aggregate: "sum", value: "A * 2", showOnPayslip: true }
  ]);
});

it("rejects a constant formula chain that divides by zero before saving", () => {
  expect(() => validatePayrollTemplateColumns([
    column("A", "constant", "last", "0"),
    column("B", "formula", "sum", "100 / A")
  ])).toThrow("Cột B: Không thể chia cho 0.");
});
