import { compileTemplateFormulas, evaluateTemplateFormulas, type TemplateFormulaRow } from "./attendance-template-formulas";
const row = (scope: TemplateFormulaRow["scope"], key: string, expression: string, kind: TemplateFormulaRow["kind"] = "column"): TemplateFormulaRow => ({ scope, key, expression, kind, label: key, result: "number", personal: true, company: true, description: "" });
const dates = ["2026-12-01", "2026-12-02"];
const source = { shiftId: "s", workedMinutes: 480, workUnits: 1, paidLeaveUnits: 0, lateMinutes: 0, earlyMinutes: 0, status: "on_time", overtimeMinutes: 0, flags: [], policySnapshot: null };
describe("AT-26/27 observed Trial formula chains", () => {
  it("evaluates Trial ID550's cross-table holiday matching and month totals regardless of declaration order", () => {
    const rows = compileTemplateFormulas([
      row("MONTH", "CONGLAM_LE", "=SUM(SHIFTS!CONGLAMLE)", "constant"),
      row("SHIFTS", "CONGLAMLE", "IF(CATRONGLE=1,CAL_WORKDAY,0)"),
      row("SHIFTS", "CATRONGLE", "SUMIFS(DATES!HOLIDAY,DATES!DATE,DATE)"),
      row("MONTH", "GIOLE", "SUM(SHIFTS!GIOLAMLE)"),
      row("SHIFTS", "GIOLAMLE", "IF(CATRONGLE=1,CAL_WORKHOUR,0)"),
    ]);
    const result = evaluateTemplateFormulas(rows, [{ date: dates[0], source, values: { HOLIDAY: 1 } }, { date: dates[1], source: { ...source, workedMinutes: 240, workUnits: 0.5 }, values: { HOLIDAY: 0 } }], dates);
    expect(result.days[0].columns?.["SHIFTS!CATRONGLE"]).toBe(1);
    expect(result.days[1].columns?.["SHIFTS!CATRONGLE"]).toBe(0);
    expect(result.month).toMatchObject({ CONGLAM_LE: 1, GIOLE: 8, CAL_WORKDAY: 1.5, CAL_WORKHOUR: 12 });
    expect(result.issues).toEqual([]);
  });
  it("supports month constants consumed by shifts, conditional daily counts and custom month overrides", () => {
    const result = evaluateTemplateFormulas(compileTemplateFormulas([
      row("MONTH", "UNIT", "0.5", "constant"), row("SHIFTS", "CAL_WORKDAY", "WORKDAY*MONTH!UNIT", "formula"),
      row("DATES", "CA_MUON", 'COUNTIFS(SHIFTS!LATE_MINUTE,">0",SHIFTS!DATE,DATE)'),
      row("MONTH", "TONG_CA_MUON", "SUM(DATES!CA_MUON)"), row("MONTH", "CAL_WORKDAY", "NUMBER_WORKDAY-LEAVE_NOWORKDAY-LEAVE_P", "formula"),
    ]), [{ date: dates[0], source: { ...source, lateMinutes: 3, policySnapshot: { shiftParts: [{ ...source, lateMinutes: 3 }, { ...source, lateMinutes: 7 }] } } }], dates, undefined, { STANDARD_WORKDAY: 26 }, new Map());
    // The month override needs real leave source values rather than invented data.
    expect(result.days[0].values?.CAL_WORKDAY).toBe(1);
    expect(result.month.TONG_CA_MUON).toBe(2);
    expect(result.month.CAL_WORKDAY).toBeNull();
    expect(result.issues.join(" ")).toContain("LEAVE_NOWORKDAY");
  });
  it("rejects dependencies that loop through system defaults or another table", () => {
    expect(() => compileTemplateFormulas([row("SHIFTS", "CAL_WORKDAY", "SUM(DATES!CAL_WORKDAY)", "formula")])).toThrow("phụ thuộc vòng");
    expect(() => compileTemplateFormulas([row("MONTH", "RATE", "SUM(SHIFTS!A)"), row("SHIFTS", "A", "MONTH!RATE")])).toThrow("phụ thuộc vòng");
  });
  it("short-circuits unused missing values and preserves failed selected dependencies as null", () => {
    const result = evaluateTemplateFormulas(compileTemplateFormulas([row("SHIFTS", "MISSING_NIGHT", "IF(1,WORKHOUR,WORKHOUR_NIGHT)"), row("SHIFTS", "NEEDS_NIGHT", "WORKHOUR_NIGHT")]), [{ date: dates[0], source }], dates);
    expect(result.days[0].columns).toMatchObject({ "SHIFTS!MISSING_NIGHT": 8, "SHIFTS!NEEDS_NIGHT": null });
    expect(result.issues.join(" ")).toContain("WORKHOUR_NIGHT");
  });
});
