import { PayrollDecimal } from "../payroll/payroll-expression";
import { compileAttendanceExpression } from "./attendance-template-expression";
const n = (value: number) => new PayrollDecimal(value);
const calc = (formula: string, input: Record<string, string | number | Array<string | number>> = {}) => compileAttendanceExpression(formula).evaluate(ref => {
  const key = ref.scope ? `${ref.scope}!${ref.key}` : ref.key;
  const value = input[key];
  if (value === undefined) throw new Error(`Thiếu ${key}`);
  const convert = (v: string | number) => typeof v === "number" ? n(v) : v;
  return Array.isArray(value) ? value.map(convert) : convert(value);
}).toString();
describe("AT-27 table expression interpreter", () => {
  it("matches Trial SUMIFS across dates, multiple conditions and mixed text/numeric criteria", () => {
    expect(calc('SUMIFS(SHIFTS!HOURS,SHIFTS!DATE,DATE,SHIFTS!MAIN,1)', { "SHIFTS!HOURS": [4, 8, 2], "SHIFTS!DATE": ["2026-12-01", "2026-12-02", "2026-12-01"], "SHIFTS!MAIN": [1, 1, 0], DATE: "2026-12-01" })).toBe("4");
    expect(calc('COUNTIFS(SHIFTS!LATE,">0",SHIFTS!CODE,"HC*")', { "SHIFTS!LATE": [0, 3, 5, 8], "SHIFTS!CODE": ["HC1", "HC2", "CA", "HC3"] })).toBe("2");
    expect(calc('SUMIF(SHIFTS!CODE,"HC~*",SHIFTS!HOURS)', { "SHIFTS!CODE": ["HC1", "HC*"], "SHIFTS!HOURS": [4, 8] })).toBe("8");
    expect(calc('COUNTIF(DATES!HOURS,">=8")', { "DATES!HOURS": [4, 8, 10] })).toBe("2");
  });
  it("treats empty ranges as zero counts/sums and checks range shape", () => {
    expect(calc('SUMIFS(DATES!HOURS,DATES!DATE,"2026-12-01")', { "DATES!HOURS": [], "DATES!DATE": [] })).toBe("0");
    expect(() => calc('SUMIFS(DATES!HOURS,DATES!DATE,"x")', { "DATES!HOURS": [1], "DATES!DATE": [] })).toThrow("cùng số dòng");
    expect(calc('COUNT(SHIFTS!CODE)', { "SHIFTS!CODE": ["HC", "CA"] })).toBe("0");
    expect(calc('COUNTA(SHIFTS!CODE)', { "SHIFTS!CODE": ["HC", "CA"] })).toBe("2");
  });
  it("uses decimal arithmetic, semicolons and lazy error/conditional branches", () => {
    expect(calc("0.1+0.2")).toBe("0.3");
    expect(calc('IF(1;ROUND(1.235;2);1/0)')).toBe("1.24");
    expect(calc('IFERROR(1/0,ROUNDUP(1.21,1))')).toBe("1.3");
    expect(calc('IFERROR(MISSING,7)')).toBe("7");
    expect(calc('IF(AND(1,NOT(0)),"đủ công","thiếu")')).toBe("đủ công");
    expect(calc('ROUNDDOWN(-1.29,1)')).toBe("-1.2");
  });
  it("supports dates and safe text without interpreting external code", () => {
    expect(calc('YEAR(DATE(2026,12,11))*100+MONTH("2026-12-11")')).toBe("202612");
    expect(calc('WEEKDAY("2026-12-13",2)')).toBe("7");
    // Serial numbers shown by the 1Office calculation file for these dates.
    expect(calc('DATEVALUE("2026-12-02")')).toBe("46358");
    expect(calc('DATEVALUE("2026-12-10")')).toBe("46366");
    expect(() => calc('DATEVALUE("")')).toThrow("YYYY-MM-DD");
    expect(calc('HOUR("2026-12-11 17:35:00")')).toBe("17");
    expect(calc('UPPER(TRIM(" hc "))&"1"')).toBe("HC1");
    expect(() => calc('FETCH("https://example.com")')).toThrow("chưa được hỗ trợ");
    expect(() => calc('SHIFTS!X+1', { "SHIFTS!X": [1, 2] })).toThrow("hàm tổng hợp");
    expect(() => calc('1/0')).toThrow("chia cho 0");
    expect(() => calc('2^9999')).toThrow("Số mũ");
  });
  it("accepts long nested rules up to 4,000 characters", () => {
    const tiers = (count: number): string => count ? `IF(AND(TITLE="Chức danh ${count}",LATE>${count}),${count},${tiers(count - 1)})` : "0";
    const rule = tiers(30);
    expect(rule.length).toBeGreaterThan(1161);
    expect(calc(rule, { TITLE: "Chức danh 7", LATE: 8 })).toBe("7");
    expect(() => calc("1+" + "0".repeat(3999))).toThrow("4.000");
  });
});
