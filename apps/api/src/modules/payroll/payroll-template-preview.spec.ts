import { compilePayrollExpression, payrollNumeric } from "./payroll-expression";
import type { PayrollPreviewColumnDto, PayrollPreviewSegmentDto } from "./payroll-template-preview.dto";
import { previewPayrollTemplate, validatePayrollTemplateColumns } from "./payroll-template-preview";
import { payrollSystemKeys } from "./payroll-system-keys";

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
  const evaluate = (formula: string) => payrollNumeric(compilePayrollExpression(formula).evaluate(new Map())).toFixed();
  expect(evaluate("0.1+0.2")).toBe("0.3");
  expect(evaluate("2 * (3 + 4) - 9 / 3")).toBe("11");
  expect(evaluate("ROUND(-1.25, 1)")).toBe("-1.3");
  expect(evaluate("ROUND(-12500, -3)")).toBe("-13000");
  expect(evaluate("IF(0, 1/0, 6)")).toBe("6");
  expect(evaluate("SUM(MIN(9,2), MAX(3,4))")).toBe("6");
});

it("reads text grades, uses a separate formula after aggregating and rounds to the nearest thousand", () => {
  const columns: PayrollPreviewColumnDto[] = [
    { ...column("XEPLOAI", "import", "last"), inputType: "text" },
    column("HESO_XEPLOAI", "formula", "last", 'IF(XEPLOAI="A", 1, IF(XEPLOAI="A+", 1.1, 0.75))'),
    column("WORKDAY_ON", "system", "sum", "WORKDAY_ON"),
    column("NUMBER_WORKDAY", "system", "last", "NUMBER_WORKDAY"),
    { ...column("HESO_CONG", "formula", "last", "WORKDAY_ON/NUMBER_WORKDAY"), aggregateFormula: "WORKDAY_ON/NUMBER_WORKDAY" },
    { ...column("AN_TRUA", "formula", "last", "ROUND(800000*HESO_CONG,-3)"), aggregateFormula: "ROUND(800000*HESO_CONG,-3)" }
  ];
  const result = previewPayrollTemplate({ columns, segments: [
    segment({ WORKDAY_ON: "10", NUMBER_WORKDAY: "27" }, { XEPLOAI: "A+" }),
    segment({ WORKDAY_ON: "9", NUMBER_WORKDAY: "27" }, { XEPLOAI: "b" })
  ] });
  expect(result.segments.map(({ HESO_XEPLOAI, AN_TRUA }) => [HESO_XEPLOAI, AN_TRUA])).toEqual([["1.1", "296000"], ["0.75", "267000"]]);
  expect(result.totals).toMatchObject({ WORKDAY_ON: "19", NUMBER_WORKDAY: "27", AN_TRUA: "563000" });
});

it("uses a manual formula result in dependent calculations and restores the original formula when cleared", () => {
  const columns = [
    column("BASE", "import", "sum"),
    { ...column("GROSS", "formula", "sum", "BASE*2"), aggregateFormula: "BASE*2" },
    column("NET", "formula", "sum", "GROSS-5")
  ];
  const input = { columns, segments: [segment({}, { BASE: "20" })] };
  expect(previewPayrollTemplate(input, [{ GROSS: "0" }]).totals).toEqual({ BASE: "20", GROSS: "0", NET: "-5" });
  expect(previewPayrollTemplate(input, [{}]).totals).toEqual({ BASE: "20", GROSS: "40", NET: "35" });
});

it("applies a manual result to the selected payroll segment and rolls up the changed dependencies", () => {
  const columns = [
    column("BASE", "import", "sum"),
    column("GROSS", "formula", "sum", "BASE*2"),
    { ...column("NET", "formula", "sum", "GROSS-5"), aggregateFormula: "GROSS-10" }
  ];
  const input = { columns, segments: [segment({}, { BASE: "20" }), segment({}, { BASE: "30" })] };
  const changed = previewPayrollTemplate(input, [{}, { GROSS: "45" }]);
  expect(changed.segments.map(({ GROSS, NET }) => [GROSS, NET])).toEqual([["40", "35"], ["45", "40"]]);
  expect(changed.totals).toEqual({ BASE: "50", GROSS: "85", NET: "75" });
  expect(() => previewPayrollTemplate(input, [{}, { GROSS: "invalid" }])).toThrow("Dòng 2, cột GROSS");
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

it.each([
  ["7 % 4 + 2 ^ 3 * 2", "19"], ["-2^2", "-4"], ["2^-1", "0.5"], ["CEIL(2.1)", "3"], ["CEIL(-2.1)", "-2"],
  ["1 != 2 && !(1 <> 2)", "0"], ["!FALSE && TRUE", "1"], ["3 in [1, 2, 1+2]", "1"], ['"b" not in ["A"; "B"]', "0"],
  ['"Trưởng phòng" contain "PHÒNG"', "1"], ['"Trưởng phòng" start with "phòng"', "0"], ['"Trưởng phòng" end with "phòng"', "1"],
  ['IF("NV01" start "NV", 5, 6) + 1', "6"]
])("PY-06 evaluates the 1Office operators in %s", (formula, expected) => {
  expect(payrollNumeric(compilePayrollExpression(formula).evaluate(new Map())).toFixed()).toBe(expected);
});

it.each([
  ["1 in 2", "cần một mảng"], ["1 in [1", "thiếu dấu đóng ]"], ["[1, 2]", "sai cú pháp"], ["5 % 0", "Không thể chia cho 0"],
  ["0 ^ -1", "Phép mũ"], ["2 ^ 101", "Số mũ"], ["10 ^ 50", "Phép mũ"], ["1 not 2", "còn ký tự"], ["1 !", "còn ký tự"]
])("PY-06 rejects %s", (formula, message) => {
  expect(() => compilePayrollExpression(formula).evaluate(new Map())).toThrow(message);
});

it("PY-06 keeps columns named like a word operator", () => {
  const compiled = compilePayrollExpression("END + IN");
  expect([...compiled.references]).toEqual(["END", "IN"]);
});

it("PY-06 reads system keywords in formulas without a column of their own", () => {
  const columns: PayrollPreviewColumnDto[] = [
    { ...column("LUONG", "formula", "last", 'SALARY_TYPE_CB / NUMBER_WORKDAY * cal_workday + IF("WORKDAY_ON" = "", 1, 0)'), aggregateFormula: "SALARY_TYPE_CB / NUMBER_WORKDAY * CAL_WORKDAY" },
    column("CONG_PCXANG", "constant", "last", "5"), column("XANG", "formula", "last", "CONG_PCXANG * 2")
  ];
  expect([...payrollSystemKeys(columns)]).toEqual(["SALARY_TYPE_CB", "NUMBER_WORKDAY", "CAL_WORKDAY"]);
  expect(validatePayrollTemplateColumns(columns).map(({ key }) => key)).toEqual(["LUONG", "CONG_PCXANG", "XANG"]);
  const result = previewPayrollTemplate({ columns, segments: [
    segment({ SALARY_TYPE_CB: "200", NUMBER_WORKDAY: "20", CAL_WORKDAY: "4" }), segment({ SALARY_TYPE_CB: "400", NUMBER_WORKDAY: "20", CAL_WORKDAY: "6" })
  ] });
  expect(result.segments.map(({ LUONG }) => LUONG)).toEqual(["40", "120"]);
  expect(result.totals).toEqual({ LUONG: "200", CONG_PCXANG: "5", XANG: "10" });
  expect(result.columns).toHaveLength(3);
});
