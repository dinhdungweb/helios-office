import { Workbook } from "exceljs";
import PizZip from "pizzip";
import { ATTENDANCE_KEYWORDS } from "./attendance-template-keywords";
import { calculationFilename, calculationWorkbook } from "./calculation-workbook";
import {
  compileTemplateFormulas,
  evaluateTemplateFormulas,
  type TemplateFormulaRow,
} from "./attendance-template-formulas";

const column = (scope: TemplateFormulaRow["scope"], key: string, expression: string): TemplateFormulaRow => ({
  scope,
  key,
  label: key,
  expression,
  kind: "column",
  result: "number",
  company: true,
  personal: true,
  description: "",
});
it("exports Trial 590 local COUNTIFS ranges like explicit shift ranges, including the cached count", async () => {
  const dates = ["2026-12-01", "2026-12-02"];
  const formulas = compileTemplateFormulas([
    column("SHIFTS", "G_T_N", "=DATEVALUE(DATE)"),
    column("SHIFTS", "S_L_M", '=IF(LATE_MINUTE=0,0,COUNTIFS(LATE_MINUTE,">0",G_T_N,"<="&DATEVALUE(DATE)))'),
  ]);
  const source = { shiftId: "s", workedMinutes: 475, workUnits: 1, paidLeaveUnits: 0,
    lateMinutes: 5, earlyMinutes: 0, status: "late", overtimeMinutes: 0, flags: [], policySnapshot: null };
  let save!: ReturnType<typeof calculationWorkbook>;
  evaluateTemplateFormulas(formulas, dates.map(date => ({ date, source })), dates,
    undefined, {}, undefined, trace => { save = calculationWorkbook(trace); });
  const book = new Workbook();
  await book.xlsx.load(Uint8Array.from(await save()).buffer);
  const shifts = book.getWorksheet("SHIFTS")!;
  const col = (shifts.getRow(1).values as string[]).indexOf("S_L_M");
  expect(shifts.getCell(3, col).value).toEqual({
    formula: 'IF(SHIFTS!LATE_MINUTE=0,0,COUNTIFS(SHIFTS!LATE_MINUTE,">0",SHIFTS!G_T_N,"<="&DATEVALUE(SHIFTS!DATE)))',
    result: 2,
  });
});
it("annotates horizontal headers with the sheet-local Excel name and absolute range", async () => {
  const days = ["2026-12-01", "2026-12-02"];
  const source = {
    shiftId: "s", workedMinutes: 480, workUnits: 1, paidLeaveUnits: 0, lateMinutes: 0,
    earlyMinutes: 0, status: "ok", overtimeMinutes: 0, flags: [], policySnapshot: null,
  };
  const custom = { ...column("DATES", "QA_NGAY", "1"), label: "Công tùy chỉnh" };
  let save!: ReturnType<typeof calculationWorkbook>;
  evaluateTemplateFormulas(
    compileTemplateFormulas([custom]), days.map(date => ({ date, source })), days,
    undefined, {}, undefined, trace => { save = calculationWorkbook(trace); },
  );
  const bytes = await save();
  const xml = new PizZip(bytes).file("xl/workbook.xml")!.asText();
  const book = new Workbook();
  await book.xlsx.load(Uint8Array.from(bytes).buffer);
  const dates = book.getWorksheet("DATES")!;
  expect(dates.getCell("A1").note).toBe("DATE: $A$2:$A$3 ");
  expect(dates.getCell("A2").note).toBeUndefined();
  const customIndex = (dates.getRow(1).values as string[]).indexOf(custom.label);
  expect(dates.getCell(1, customIndex).note).toMatch(/^QA_NGAY: /);
  expect(book.getWorksheet("SHIFTMORES")!.getCell("A1").note).toBe("DATE: $A$2:$A$2 ");
  expect(book.getWorksheet("OVERTIMES")!.getCell("D1").note).toBe("WORKHOUR: $D$2:$D$2 ");
  expect(book.getWorksheet("OVERTIMES")!.getCell("E1").note).toBe("WORKMINUTE: $E$2:$E$2 ");
  book.worksheets.forEach((sheet, id) => {
    if (sheet.name === "MONTH") {
      sheet.eachRow(row => row.eachCell(cell => expect(cell.note).toBeUndefined()));
      return;
    }
    sheet.getRow(1).eachCell(cell => {
      const [name, range] = String(cell.note).trim().split(": ");
      expect(xml).toContain(`<definedName name="${name}" localSheetId="${id}">'${sheet.name}'!${range}</definedName>`);
    });
  });
});
it("exports editable shift, day and month formulas with their evaluated values and local names", async () => {
  const formulas = compileTemplateFormulas([
    column("SHIFTS", "QA_GIO", "IF(WORKHOUR>=6,1,0)"),
    column("DATES", "QA_NGAY", "SUMIFS(SHIFTS!QA_GIO,SHIFTS!DATE,DATE)"),
    column("MONTH", "QA_TONG", "SUM(DATES!QA_NGAY)"),
  ]);
  const date = "2026-12-01";
  const source = {
    shiftId: "s",
    workedMinutes: 480,
    workUnits: 1,
    paidLeaveUnits: 0,
    lateMinutes: 3,
    earlyMinutes: 0,
    status: "late",
    overtimeMinutes: 0,
    flags: [],
    policySnapshot: null,
  };
  const args = [
    formulas,
    [{ date, source }],
    [date],
    undefined,
    { PERSONNEL_LEVEL: "=2+2" },
    new Map([[date, { CHECKINOUTS: [{ TIME: "08:16:02", TYPE: "MACHINE", DATE: date }] }]]),
  ] satisfies Parameters<typeof evaluateTemplateFormulas>;
  let save!: ReturnType<typeof calculationWorkbook>;
  const result = evaluateTemplateFormulas(...args, (trace) => {
    save = calculationWorkbook(trace);
  });
  expect(result).toEqual({ ...evaluateTemplateFormulas(...args), figure: expect.any(Function) });
  expect(result.month.QA_TONG).toBe(1);
  const bytes = await save();
  const xml = new PizZip(bytes).file("xl/workbook.xml")!.asText();
  expect(xml).toContain('name="QA_NGAY" localSheetId="1"');
  expect(xml).toContain('name="QA_GIO" localSheetId="2"');
  const book = new Workbook();
  await book.xlsx.load(Uint8Array.from(bytes).buffer);
  expect(book.worksheets.map((s) => s.name)).toEqual([
    "MONTH",
    "DATES",
    "SHIFTS",
    "SHIFTMORES",
    "OVERTIMES",
    "MEETINGS",
    "MISSIONS",
    "CHECKINOUTS",
  ]);
  const values = (sheet: string, row: number) => book.getWorksheet(sheet)!.getRow(row).values;
  expect(values("SHIFTS", 2)).toContainEqual({
    formula: "IF(SHIFTS!WORKHOUR>=6,1,0)",
    result: 1,
  });
  expect(values("DATES", 2)).toContainEqual({ formula: "SUMIFS(SHIFTS!QA_GIO,SHIFTS!DATE,DATES!DATE)", result: 1 });
  const month = book.getWorksheet("MONTH")!.getColumn(2).values;
  expect(month).toContainEqual({ formula: "SUM(DATES!QA_NGAY)", result: 1 });
  expect(month).toContain("=2+2");
  expect(values("CHECKINOUTS", 2)).toContain("08:16:02");
});
it("names fields of the current row and keeps one cell where a function reads ranges", async () => {
  const cases: Record<string, [string, RegExp | string]> = {
    QA_CONG: ["CAL_WORKDAY-CAL_WORKDAY_LATE", "DATES!CAL_WORKDAY-DATES!CAL_WORKDAY_LATE"],
    QA_NEU: ["IF(WORKHOUR>2,WORKHOUR,0)", "IF(DATES!WORKHOUR>2,DATES!WORKHOUR,0)"],
    QA_VA: ["IF(AND(WORKHOUR>2,WEEKDAY=3),1,0)", "IF(AND(DATES!WORKHOUR>2,DATES!WEEKDAY=3),1,0)"],
    QA_LON: ["MAX(WORKHOUR,2)", /^MAX\([A-Z]+LINE,2\)$/],
    QA_LONG: ["SUM(IF(WORKHOUR>2,WORKHOUR,0),1)", /^SUM\(IF\(DATES!WORKHOUR>2,[A-Z]+LINE,0\),1\)$/],
    QA_DAU: ["MAX(+WORKHOUR,-WORKHOUR)", /^MAX\(\+[A-Z]+LINE,-DATES!WORKHOUR\)$/],
    QA_MOT: ['COUNTIF(WORKHOUR,">2")', /^COUNTIF\([A-Z]+LINE,">2"\)$/],
    QA_CA: ["SUMIFS(SHIFTS!WORKHOUR,SHIFTS!DATE,DATE)", "SUMIFS(SHIFTS!WORKHOUR,SHIFTS!DATE,DATES!DATE)"],
  };
  const formulas = compileTemplateFormulas([
    ...Object.entries(cases).map(([key, [expression]]) => column("DATES", key, expression)),
    column("MONTH", "QA_THANG", "SUM(DATES!QA_LON)"),
    column("MONTH", "QA_GAP", "MAX(QA_THANG,1)"),
  ]);
  const days = ["2026-12-01", "2026-12-02"];
  const entries = days.map((date, i) => ({
    date,
    source: {
      shiftId: "s" + i, workedMinutes: 240 * (i + 1), workUnits: 1, paidLeaveUnits: 0, lateMinutes: 0,
      earlyMinutes: 0, status: "ok", overtimeMinutes: 0, flags: [], policySnapshot: null,
    },
  }));
  let save!: ReturnType<typeof calculationWorkbook>;
  evaluateTemplateFormulas(formulas, entries, days, undefined, {}, undefined, (trace) => {
    save = calculationWorkbook(trace);
  });
  const book = new Workbook();
  await book.xlsx.load(Uint8Array.from(await save()).buffer);
  const sheet = book.getWorksheet("DATES")!;
  const headers = sheet.getRow(1).values as string[];
  for (const [key, [, expected]] of Object.entries(cases))
    for (const line of [2, 3]) {
      const { formula } = sheet.getRow(line).getCell(headers.indexOf(key));
      if (typeof expected === "string") expect(formula).toBe(expected);
      else expect(formula).toMatch(new RegExp(expected.source.replace("LINE", String(line))));
    }
  const month = book.getWorksheet("MONTH")!.getColumn(2).values;
  expect(month).toContainEqual(expect.objectContaining({ formula: "MAX(MONTH!QA_THANG,1)" }));
});
it("writes a leave column under the company sign, also for a formula saved under the former name", async () => {
  const date = "2026-12-01";
  const formulas = compileTemplateFormulas([column("MONTH", "QA_PHEP", 'IF(LEAVE_TYPE_ANNUAL>0,SUM(SHIFTS!LEAVE_TYPE_ANNUAL),0)')]);
  const templateValues = { LEAVE_TYPE_P: 0.5, LEAVE_TYPE_ANNUAL: 0.5 };
  const source = {
    shiftId: "s", workedMinutes: 240, workUnits: 0.5, paidLeaveUnits: 0.5, lateMinutes: 0, earlyMinutes: 0,
    status: "ok", overtimeMinutes: 0, flags: [], policySnapshot: null, templateValues,
  };
  const leave = { key: "LEAVE_TYPE_P", alias: "LEAVE_TYPE_ANNUAL" };
  let save!: ReturnType<typeof calculationWorkbook>;
  // The second day is leave without a shift, which the shift table cannot show.
  const free = { date: "2026-12-06", source: { ...source, shiftId: null, workedMinutes: 0, workUnits: 0 } };
  evaluateTemplateFormulas(formulas, [{ date, source }, free], [date, free.date], undefined, {}, undefined, (trace) => {
    save = calculationWorkbook(trace, [
      ...ATTENDANCE_KEYWORDS,
      { ...leave, label: "Phép năm", scopes: ["SHIFTS", "DATES"], defaults: { DATES: "SUMIFS(SHIFTS!LEAVE_TYPE_P,SHIFTS!DATE,DATE,SHIFTS!IS_MAIN,1)" } },
      { ...leave, label: "[P] Phép năm", scopes: ["MONTH"], defaults: { MONTH: "SUM(DATES!LEAVE_TYPE_P)" } },
    ]);
  });
  const bytes = await save();
  expect(new PizZip(bytes).file("xl/workbook.xml")!.asText()).not.toContain("LEAVE_TYPE_ANNUAL");
  const book = new Workbook();
  await book.xlsx.load(Uint8Array.from(bytes).buffer);
  const month = book.getWorksheet("MONTH")!.getColumn(2).values;
  expect(month).toContainEqual({ formula: "SUM(DATES!LEAVE_TYPE_P)", result: 1 });
  const dates = book.getWorksheet("DATES")!;
  const at = (dates.getRow(1).values as string[]).indexOf("Phép năm");
  expect(dates.getRow(2).getCell(at).value).toEqual({
    formula: "SUMIFS(SHIFTS!LEAVE_TYPE_P,SHIFTS!DATE,DATES!DATE,SHIFTS!IS_MAIN,1)",
    result: 0.5,
  });
  expect(dates.getRow(3).getCell(at).value).toBe(0.5);
  expect(month).toContainEqual({ formula: "IF(MONTH!LEAVE_TYPE_P>0,SUM(SHIFTS!LEAVE_TYPE_P),0)", result: 0.5 });
  const cells = book.worksheets.map((sheet) => JSON.stringify(sheet.getSheetValues()));
  expect(cells[0]).toContain("[P] Phép năm");
  expect(cells.join()).not.toContain("LEAVE_TYPE_ANNUAL");
});
it("writes the 1Office trip, department and minute formulas only where they give the board's number", async () => {
  const trip = { MISSIONDAY: 1, MISSION_HOUR: 8, MISSION_MINUTE: 8, MISSION_ATTENDANCE: 0 };
  const credit = (day: number, hour: number) =>
    ({ CAL_WORKDAY_MISSION: day, CAL_WORKHOUR_MISSION: hour, CAL_WORKMINUTE_MISSION: hour * 60 });
  const source = {
    shiftId: "s", workedMinutes: 450, workUnits: 0.94, paidLeaveUnits: 0, lateMinutes: 0, earlyMinutes: 0,
    status: "ok", overtimeMinutes: 0, flags: [], policySnapshot: null,
  };
  // Same as the formula, minutes counted inside the shift, unknown credit, and a trip not yet calculated.
  const cells = [
    { date: "2026-12-01", values: trip, source: { ...source, templateValues: { ...trip, ...credit(1, 8) } } },
    { date: "2026-12-02", values: trip, source: { ...source, templateValues: { ...trip, ...credit(0.94, 7.5) } } },
    { date: "2026-12-03", values: trip, source: { ...source, templateValues: { ...trip, CAL_WORKDAY_MISSION: null } } },
    { date: "2026-12-04", values: trip, source: null },
    { date: "2026-12-05", source: null },
  ];
  const inputs = { DEPARTMENT_DEEP0: "Công ty", DEPART_DEEP0: "Công ty", DEPARTMENT_DEEP1: "", DEPART_DEEP1: "" };
  let save!: ReturnType<typeof calculationWorkbook>;
  evaluateTemplateFormulas([], cells, cells.map((cell) => cell.date), undefined, inputs, undefined, (trace) => {
    save = calculationWorkbook(trace);
  });
  const book = new Workbook();
  await book.xlsx.load(Uint8Array.from(await save()).buffer);
  const read = (name: string, label: string, line: number) => {
    const sheet = book.getWorksheet(name)!;
    return sheet.getRow(line).getCell((sheet.getRow(1).values as string[]).indexOf(label)).value;
  };
  const days = [2, 3, 4, 5, 6].map((line) => read("DATES", "Công công tác trong ngày", line));
  const formula = "IF(DATES!MISSIONDAY>0,DATES!MISSIONDAY,0)";
  expect(days).toEqual([{ formula, result: 1 }, 0.94, null, 0, { formula }]);
  expect(read("DATES", "Phút làm việc của ngày công tác", 3)).not.toEqual(expect.objectContaining({ formula: expect.anything() }));
  expect(read("SHIFTS", "Số phút đã làm việc thực tế trong ngày", 2)).toEqual({ formula: "SHIFTS!WORKMINUTE", result: 450 });
  const month = book.getWorksheet("MONTH")!.getColumn(2).values;
  expect(month).toContainEqual({ formula: "MONTH!DEPART_DEEP0", result: "Công ty" });
  expect(month).toContainEqual({
    formula: 'IF(ISBLANK(MONTH!DEPART_DEEP1),"",MONTH!DEPART_DEEP1)',
  });
});
it("transliterates names without allowing path or header controls", () => {
  expect(calculationFilename("QA_001", "Đỗ Ánh")).toBe("[QA_001]Do-Anh.xlsx");
  expect(calculationFilename("../", "\r\n")).toBe("[NV]Cham-cong.xlsx");
});

it("orders catalogue columns like 1Office and leaves Helios fields last", async () => {
  const keyword = (key: string, scopes: ("SHIFTS" | "DATES" | "MONTH")[], alias?: string) => ({ key, label: key, scopes, ...(alias ? { alias } : {}) });
  const old = "GPS_AD94F553_81B2_4F9F_93A1_AEFFBA54214D";
  const keywords = [
    keyword("SALARY_TYPE_HQ", ["MONTH"]), keyword("SALARY_TYPE_KD", ["MONTH"]),
    keyword("SALARY_ALLOW_AN", ["MONTH"]), keyword("ALLOW_CHANGE_AN", ["MONTH"]),
    keyword("STANDARD_WORKDAY", ["MONTH"]), keyword("STATUS", ["SHIFTS", "DATES"]),
    keyword("GPS_VPHN", ["DATES"], old), keyword("LEAVE_TYPE_P", ["SHIFTS", "DATES", "MONTH"]),
  ];
  const formulas = compileTemplateFormulas([column("SHIFTS", "QA_CA", "1+1"), column("DATES", "QA_NGAY", old + "*2"), column("MONTH", "QA_THANG", "1+1")]);
  const date = "2026-12-01";
  let save!: ReturnType<typeof calculationWorkbook>;
  const source = { shiftId: "s", workedMinutes: 480, workUnits: 1, paidLeaveUnits: 0, lateMinutes: 0, earlyMinutes: 0, status: "present", overtimeMinutes: 0, flags: [], policySnapshot: null };
  evaluateTemplateFormulas(formulas, [{ date, source, values: { [old]: 3, GPS_VPHN: 3 } }], [date], undefined, { MONTH: 12, YEAR: 2026, WORK_PLACE_ID: "" }, new Map(), (trace) => {
    save = calculationWorkbook(trace, keywords);
  });
  const bytes = await save();
  const xml = new PizZip(bytes).file("xl/workbook.xml")!.asText();
  const order = (sheet: number, after: string) => {
    const keys = [...xml.matchAll(/name="([^"]+)" localSheetId="(\d)"/g)].filter((match) => Number(match[2]) === sheet).map((match) => match[1]);
    return keys.slice(keys.indexOf(after) + 1).join(" ");
  };
  expect(order(0, "OVERTIME_MAX_YEAR")).toBe(
    "SALARY_TYPE_KD SALARY_TYPE_NET SALARY_TYPE_CB SALARY_TYPE_P1 SALARY_TYPE_HQ SALARY_ALLOW_AN ALLOW_CHANGE_AN LEAVE_TYPE_P PERSONNEL_LEVEL TOTAL_SATURDAY MONTH YEAR DEPART_DEEP0 DEPART_DEEP1 DEPART_DEEP2 DEPART_DEEP3 DEPART_DEEP4 DEPART_DEEP5 DEPART_DEEP6 WORK_PLACE_ID QA_THANG STANDARD_WORKDAY",
  );
  expect(order(1, "HOUR_OVERTIME_LIGHT")).toBe("LEAVE_TYPE_P GPS_VPHN QA_NGAY STATUS");
  expect(order(2, "DIFFTIME_NEXT")).toMatch(/^LEAVE_TYPE_P QA_CA STATUS/);
  const book = new Workbook();
  await book.xlsx.load(Uint8Array.from(bytes).buffer);
  const days = book.getWorksheet("DATES")!;
  const at = (key: string) => (days.getRow(1).values as string[]).indexOf(key);
  expect(days.getCell(2, at("GPS_VPHN")).value).toBe(3);
  expect(days.getCell(2, at("QA_NGAY")).value).toMatchObject({ formula: "DATES!GPS_VPHN*2" });
  const month = book.getWorksheet("MONTH")!;
  const values = new Map<string, unknown>();
  month.eachRow((row) => values.set(String(row.getCell(1).value), row.getCell(2).value));
  expect(values.get("MONTH")).toBe(12);
  expect(values.get("YEAR")).toBe(2026);
});

it("names columns like 1Office, keeps the author's name on own columns", async () => {
  const formulas = compileTemplateFormulas([
    { ...column("DATES", "CAL_MEALDAY", "1+1"), kind: "formula", label: "Tên cũ" },
    { ...column("DATES", "QA_NGAY", "1+1"), label: "Cột của tôi" },
  ]);
  let save!: ReturnType<typeof calculationWorkbook>;
  evaluateTemplateFormulas(formulas, [{ date: "2026-12-01", source: null }], ["2026-12-01"], undefined, {}, new Map(), (trace) => {
    save = calculationWorkbook(trace, [...ATTENDANCE_KEYWORDS]);
  });
  const book = new Workbook();
  await book.xlsx.load(Uint8Array.from(await save()).buffer);
  const headers = (sheet: string) => book.getWorksheet(sheet)!.getRow(1).values as string[];
  const months: string[] = [];
  book.getWorksheet("MONTH")!.eachRow((row) => months.push(String(row.getCell(1).value)));
  expect(headers("DATES")).toEqual(expect.arrayContaining(["Phút đi muộn", "Công ăn", "Cột của tôi", "Số ngày nghỉ phép"]));
  expect(headers("DATES")).not.toContain("Tên cũ");
  expect(headers("SHIFTS")).toEqual(expect.arrayContaining(["Ca chính hay không", "Thời gian check in trong ca"]));
  expect(headers("SHIFTMORES").slice(1)).toEqual(["Ngày", "Ca tăng", "Lý do"]);
  expect(headers("CHECKINOUTS")).toEqual(expect.arrayContaining(["Ngày chốt", "Nguồn"]));
  expect(months.filter((label) => label === "Ngày bắt đầu hợp đồng")).toHaveLength(2);
  expect(months).toEqual(expect.arrayContaining(["Thâm niên", "TOTAL_SATURDAY"]));
});
