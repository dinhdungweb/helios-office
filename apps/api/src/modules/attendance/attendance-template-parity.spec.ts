import { compileTemplateFormulas, evaluateTemplateFormulas, type TemplateFormulaRow } from "./attendance-template-formulas";
const row = (scope: TemplateFormulaRow["scope"], key: string, expression: string, kind: TemplateFormulaRow["kind"] = "column"): TemplateFormulaRow => ({ scope, key, expression, kind, label: key, result: "number", personal: true, company: true, description: "" });
const dates = ["2026-12-01", "2026-12-02"];
const source = { shiftId: "s", workedMinutes: 480, workUnits: 1, paidLeaveUnits: 0, lateMinutes: 0, earlyMinutes: 0, status: "on_time", overtimeMinutes: 0, flags: [], policySnapshot: null };
describe("AT-26/27 observed Trial formula chains", () => {
  it("matches Trial 590: COUNTIFS reads full shift columns but the date criterion reads this shift", () => {
    const days = ["01", "02", "03", "10", "15", "16", "17"].map(d => "2026-12-" + d);
    const minutes = [5, 5, 0, 5, 0, 5, 5];
    const formulas = compileTemplateFormulas([
      row("SHIFTS", "G_T_N", "=DATEVALUE(DATE)"),
      row("SHIFTS", "S_L_M", '=IF(LATE_MINUTE=0,0,COUNTIFS(LATE_MINUTE,">0",G_T_N,"<="&DATEVALUE(DATE)))'),
      row("SHIFTS", "EXPLICIT_COUNT", '=IF(LATE_MINUTE=0,0,COUNTIFS(SHIFTS!LATE_MINUTE,">0",SHIFTS!G_T_N,"<="&DATEVALUE(DATE)))'),
      row("SHIFTS", "ALL_LATE", 'COUNTIFS(LATE_MINUTE,">0")'),
      row("SHIFTS", "ALL_SHIFTS", 'COUNTIFS(LATE_MINUTE,">=0")'),
      row("SHIFTS", "CAL_FINE_LATE", "IF(S_L_M>=5,LATE_MINUTE*6000,LATE_MINUTE*2000)", "formula"),
      row("DATES", "CAL_FINE_LATE", "SUMIFS(SHIFTS!CAL_FINE_LATE,SHIFTS!DATE,DATE)", "formula"),
    ]);
    const result = evaluateTemplateFormulas(formulas, days.map((date, i) => ({
      date, source: { ...source, lateMinutes: minutes[i] },
    })), days);
    const values = (key: string) => result.days.map(day => day.columns?.[key]);
    expect(result.issues).toEqual([]);
    expect(values("SHIFTS!S_L_M")).toEqual([1, 2, 0, 3, 0, 4, 5]);
    expect(values("SHIFTS!S_L_M")).toEqual(values("SHIFTS!EXPLICIT_COUNT"));
    expect(values("SHIFTS!ALL_LATE")).toEqual(days.map(() => 5));
    expect(values("SHIFTS!ALL_SHIFTS")).toEqual(days.map(() => 7));
    expect(values("DATES!CAL_FINE_LATE")).toEqual([10000, 10000, 0, 10000, 0, 10000, 30000]);
    expect(result.columnTotals["DATES!CAL_FINE_LATE"]).toBe(70000);
  });
  it("matches the seven QA shift probes and keeps scalar arguments local even with mixed references", () => {
    const days = ["01", "02", "03", "10", "15", "16", "17"].map(d => "2026-12-" + d);
    const formulas = compileTemplateFormulas([
      row("SHIFTS", "G_T_N", "=DATEVALUE(DATE)"),
      row("SHIFTS", "QA_MIN", "=IF(MOD(DAY(DATE),3)=0,0,5)"),
      row("SHIFTS", "QA_A", '=IF(QA_MIN=0,0,COUNTIFS(QA_MIN,">0",G_T_N,"<="&DATEVALUE(DATE)))'),
      row("SHIFTS", "QA_B", '=IF(QA_MIN=0,0,COUNTIFS(SHIFTS!QA_MIN,">0",SHIFTS!G_T_N,"<="&DATEVALUE(DATE)))'),
      row("SHIFTS", "QA_CHECK", '=QA_A*1000000+QA_B*10000+COUNTIFS(LATE_MINUTE,">=0")*100+COUNTIFS(QA_MIN,">0")'),
      row("SHIFTS", "MIXED", '=countifs((qa_min);">0";SHIFTS!G_T_N;"<="&G_T_N)'),
      row("SHIFTS", "SAME_DAY", "=COUNTIFS(DATE,DATE)"),
      row("SHIFTS", "LOCAL_MAX", "=MAX(QA_MIN,1)"),
    ]);
    const result = evaluateTemplateFormulas(formulas, days.map(date => ({ date, source })), days);
    expect(result.issues).toEqual([]);
    const shifts = (key: string) => result.days.map(day => day.columns?.["SHIFTS!" + key]);
    expect(shifts("QA_CHECK")).toEqual([1010705, 2020705, 705, 3030705, 705, 4040705, 5050705]);
    expect(shifts("MIXED")).toEqual([1, 2, 2, 3, 3, 4, 5]);
    expect(shifts("SAME_DAY")).toEqual(days.map(() => 1));
    expect(shifts("LOCAL_MAX")).toEqual([5, 5, 1, 5, 1, 5, 5]);
  });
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
  it("runs a 1Office running count of late shifts written with its own table name", () => {
    const rows = compileTemplateFormulas([
      row("SHIFTS", "NGAY_SO", "DATEVALUE(SHIFTS!DATE)"),
      row("SHIFTS", "LAN_MUON", 'IF(SHIFTS!LATE_MINUTE=0,0,COUNTIFS(SHIFTS!LATE_MINUTE,">0",SHIFTS!NGAY_SO,"<="&DATEVALUE(SHIFTS!DATE)))'),
      row("SHIFTS", "CAL_FINE_LATE", "IFERROR(IF(SHIFTS!LAN_MUON>1,SHIFTS!LATE_MINUTE*MONTH!MUC,0),0)", "formula"),
      row("MONTH", "MUC", "2000", "constant"),
    ]);
    const days = ["2026-12-01", "2026-12-02", "2026-12-03"];
    const result = evaluateTemplateFormulas(rows, days.map((date, i) => ({ date, source: { ...source, lateMinutes: [5, 0, 7][i] } })), days);
    expect(result.days.map(day => day.columns?.["SHIFTS!LAN_MUON"])).toEqual([1, 0, 2]);
    expect(result.days.map(day => day.columns?.["SHIFTS!CAL_FINE_LATE"])).toEqual([0, 0, 14000]);
    expect(result.issues).toEqual([]);
  });
  it("still rejects a whole column of another table where one value is needed", () => {
    const result = evaluateTemplateFormulas(compileTemplateFormulas([row("DATES", "SAI", "SHIFTS!LATE_MINUTE+1")]), [{ date: dates[0], source }], dates);
    expect(result.days[0].columns?.["DATES!SAI"]).toBeNull();
    expect(result.issues.join(" ")).toContain("hàm tổng hợp");
  });
  it("rejects dependencies that loop through system defaults or another table", () => {
    expect(() => compileTemplateFormulas([row("SHIFTS", "CAL_WORKDAY", "SUM(DATES!CAL_WORKDAY)", "formula")])).toThrow("phụ thuộc vòng");
    expect(() => compileTemplateFormulas([row("MONTH", "RATE", "SUM(SHIFTS!A)"), row("SHIFTS", "A", "MONTH!RATE")])).toThrow("phụ thuộc vòng");
    // AT-27: the default daily total closes this loop, so the message names both lines.
    expect(() => compileTemplateFormulas([row("DATES", "CAL_WORKDAY_HOLIDAY", "IF(HOLIDAY=1,CAL_WORKDAY,0)", "formula")]))
      .toThrow("Công thức phụ thuộc vòng: DATES!CAL_WORKDAY_HOLIDAY → DATES!CAL_WORKDAY → DATES!CAL_WORKDAY_HOLIDAY.");
  });
  it("short-circuits unused missing values and preserves failed selected dependencies as null", () => {
    const result = evaluateTemplateFormulas(compileTemplateFormulas([row("SHIFTS", "MISSING_NIGHT", "IF(1,WORKHOUR,WORKHOUR_NIGHT)"), row("SHIFTS", "NEEDS_NIGHT", "WORKHOUR_NIGHT")]), [{ date: dates[0], source }], dates);
    expect(result.days[0].columns).toMatchObject({ "SHIFTS!MISSING_NIGHT": 8, "SHIFTS!NEEDS_NIGHT": null });
    expect(result.issues.join(" ")).toContain("WORKHOUR_NIGHT");
  });
});

it("AT-27 keeps fines separate from deducted units and exposes shift seconds in daily formulas", () => {
  const formulas = compileTemplateFormulas([
    row("SHIFTS","CAL_FINE_LATE","IF(LATE_SECOND>30,50000,0)","formula"),
    row("DATES","GIAY_MUON","LATE_SECOND"),
    row("DATES","GIAY_SOM","SOON_SECOND"),
    row("DATES","PHAT","CAL_FINE_LATE"),
    row("DATES","CONG","CAL_WORKDAY_SHIFT")
  ]);
  const shiftParts = [
    {...source,workUnits:0.5,lateMinutes:1,lateSeconds:12,earlyMinutes:1,earlySeconds:4},
    {...source,workUnits:0.5,lateMinutes:1,lateSeconds:33,earlyMinutes:0,earlySeconds:0}
  ];
  const result = evaluateTemplateFormulas(formulas, [
    {date:dates[0],source:{...source,lateMinutes:2,earlyMinutes:1,policySnapshot:{shiftParts}}},
    {date:dates[1],source:{...source,lateMinutes:2,earlyMinutes:1}}
  ],dates,undefined,{},new Map());
  expect(result.days[0].columns).toMatchObject({"DATES!GIAY_MUON":45,"DATES!GIAY_SOM":4,"DATES!PHAT":50000,"DATES!CONG":1});
  expect(result.days[1].columns).toMatchObject({"DATES!GIAY_MUON":120,"DATES!GIAY_SOM":60});
});
