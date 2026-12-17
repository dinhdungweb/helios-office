import { Workbook } from "exceljs";
import { requiresProtectedReport } from "./attendance-template-protected";
import { compileTemplateFormulas, evaluateTemplateFormulas, type TemplateFormulaRow } from "./attendance-template-formulas";
import { ATTENDANCE_KEYWORDS, formulaTargetScopes } from "./attendance-template-keywords";
import { calculationWorkbook } from "./calculation-workbook";

const row = (scope: TemplateFormulaRow["scope"], key: string, expression: string, result: "number" | "text" = "number", kind: TemplateFormulaRow["kind"] = "formula"): TemplateFormulaRow =>
  ({ scope, key, expression, kind, label: key, result, personal: true, company: true, description: "" });
const source = { shiftId: "s", workedMinutes: 480, workUnits: 1, paidLeaveUnits: 0, lateMinutes: 0, earlyMinutes: 0, status: "on_time", overtimeMinutes: 0, flags: [], policySnapshot: null };
const trip = { MISSIONDAY: 1, MISSION_HOUR: 8, MISSION_MINUTE: 8, MISSION_ATTENDANCE: 0 };
const credit = { CAL_WORKDAY_MISSION: 0.94, CAL_WORKHOUR_MISSION: 7.5, CAL_WORKMINUTE_MISSION: 450 };
const cells = [
  { date: "2026-12-01", values: trip, source: { ...source, templateValues: { ...trip, ...credit } } },
  { date: "2026-12-02", values: trip, source: null },
];
const dates = cells.map(cell => cell.date);
const run = (rows: TemplateFormulaRow[], month = {}, days: Parameters<typeof evaluateTemplateFormulas>[1] = cells) =>
  evaluateTemplateFormulas(compileTemplateFormulas(rows), days, dates, undefined, month);

describe("AT-68 replacing source fields like 1Office", () => {
  it("offers each field only in the tables where 1Office does", () => {
    const at = (key: string) => formulaTargetScopes(ATTENDANCE_KEYWORDS.find(item => item.key === key)!);
    expect(at("MISSIONDAY")).toEqual(["DATES"]);
    expect(at("CHECKIN")).toEqual(["SHIFTS"]);
    expect(at("SALARY_ALLOW")).toEqual(["MONTH"]);
    expect(at("SALARY_REAL")).toEqual([]);
    expect(() => compileTemplateFormulas([row("SHIFTS", "MISSIONDAY", "0")])).toThrow("có sẵn");
    expect(() => compileTemplateFormulas([row("DATES", "CHECKIN", "0")])).toThrow("có sẵn");
    expect(() => compileTemplateFormulas([row("DATES", "LEAVE_TYPE_P", "0")])).toThrow("có sẵn");
  });
  it("derives trip credit from a replaced trip field, on recorded days only", () => {
    expect(run([row("MONTH", "X", "1", "number", "constant")]).month.CAL_WORKDAY_MISSION).toBe(0.94);
    const result = run([row("DATES", "MISSIONDAY", "IF(WEEKDAY=3,0.5,1)")]);
    expect(result.issues).toEqual([]);
    expect(result.days[0].values).toMatchObject({ MISSIONDAY: 0.5, CAL_WORKDAY_MISSION: 0.5, CAL_WORKHOUR_MISSION: 4, CAL_WORKMINUTE_MISSION: 240 });
    expect(result.month).toMatchObject({ CAL_WORKDAY_MISSION: 0.5, CAL_WORKHOUR_MISSION: 4 });
    // Replacing the hours leaves the credited days as calculated.
    expect(run([row("DATES", "MISSION_HOUR", "2")]).month).toMatchObject({ CAL_WORKDAY_MISSION: 0.94, CAL_WORKHOUR_MISSION: 8 });
    expect(() => compileTemplateFormulas([row("DATES", "MISSIONDAY", "CAL_WORKDAY_MISSION")])).toThrow("phụ thuộc vòng");
  });
  it("replaces punch times with text or a number and shift gaps with a number", () => {
    const result = run([row("SHIFTS", "TIMECHECKIN", 'IF(WORKDAY=1,"08:00:00",0)', "text"), row("SHIFTS", "DIFFTIME_PREV", "1.5"),
      row("DATES", "CO_CHOT", 'COUNTIFS(SHIFTS!TIMECHECKIN,"08:00:00",SHIFTS!DATE,DATE)', "number", "column")]);
    expect(result.days[0].columns).toMatchObject({ "SHIFTS!TIMECHECKIN": "08:00:00", "SHIFTS!DIFFTIME_PREV": 1.5, "DATES!CO_CHOT": 1 });
    expect(() => compileTemplateFormulas([row("SHIFTS", "CHECKIN", "0")])).toThrow("Kiểu kết quả");
  });
  it("replaces monthly department, pay, relief and leave fields for every formula that reads them", () => {
    const rows = [row("MONTH", "DEPARTMENT_DEEP0", "DEPART_DEEP0", "text"), row("MONTH", "SALARY_ALLOW", "500000"),
      row("MONTH", "TAX_PERSON", "1000"), row("MONTH", "LEAVE_TYPE_P", "2"),
      row("MONTH", "TONG", "SALARY_ALLOW", "number", "column"), row("MONTH", "KHAC", "TAX_PERSON*LEAVE_TYPE_P", "number", "column")];
    const result = run(rows, { DEPART_DEEP0: "Công ty", DEPARTMENT_DEEP0: "Công ty", SALARY_ALLOW: null, TAX_PERSON: 6200000 });
    expect(result.issues).toEqual([]);
    expect(result.month).toMatchObject({ DEPARTMENT_DEEP0: "Công ty", SALARY_ALLOW: 500000, TONG: 500000, KHAC: 2000 });
    expect(run([row("MONTH", "CAL_WORKDAY", "26", "text")]).month.CAL_WORKDAY).toBe(26);
  });
  it("protects a report that replaces a salary figure even with a fixed amount", () => {
    expect(requiresProtectedReport(compileTemplateFormulas([row("MONTH", "SALARY_PREMIUM", "5000000")]))).toBe(true);
    expect(requiresProtectedReport(compileTemplateFormulas([row("MONTH", "DEDUCT_PRIVATE", "5000000")]))).toBe(false);
  });
  it("writes the replaced trip field and the credit that follows it as live formulas", async () => {
    let save!: ReturnType<typeof calculationWorkbook>;
    evaluateTemplateFormulas(compileTemplateFormulas([row("DATES", "MISSIONDAY", "0.5")]), cells, dates, undefined, {}, undefined, trace => { save = calculationWorkbook(trace); });
    const book = new Workbook();
    await book.xlsx.load(Uint8Array.from(await save()).buffer);
    const sheet = book.getWorksheet("DATES")!;
    const at = (label: string, line: number) => sheet.getRow(line).getCell((sheet.getRow(1).values as string[]).indexOf(label)).value;
    expect(at("Ngày công tác", 2)).toEqual({ formula: "0.5", result: 0.5 });
    expect(at("Công công tác trong ngày", 2)).toEqual({ formula: "IF(DATES!MISSIONDAY>0,DATES!MISSIONDAY,0)", result: 0.5 });
    expect(at("Công công tác trong ngày", 3)).toBe(0);
  }, 30000);
});
