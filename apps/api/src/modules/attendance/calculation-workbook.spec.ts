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
  expect(result).toEqual(evaluateTemplateFormulas(...args));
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
  evaluateTemplateFormulas(formulas, [{ date, source }], [date], undefined, {}, undefined, (trace) => {
    save = calculationWorkbook(trace, [
      ...ATTENDANCE_KEYWORDS,
      { ...leave, label: "Phép năm", scopes: ["SHIFTS", "DATES"], defaults: { DATES: "SUMIFS(SHIFTS!LEAVE_TYPE_P,SHIFTS!DATE,DATE)" } },
      { ...leave, label: "[P] Phép năm", scopes: ["MONTH"], defaults: { MONTH: "SUM(DATES!LEAVE_TYPE_P)" } },
    ]);
  });
  const bytes = await save();
  expect(new PizZip(bytes).file("xl/workbook.xml")!.asText()).not.toContain("LEAVE_TYPE_ANNUAL");
  const book = new Workbook();
  await book.xlsx.load(Uint8Array.from(bytes).buffer);
  const month = book.getWorksheet("MONTH")!.getColumn(2).values;
  expect(month).toContainEqual({ formula: "SUM(DATES!LEAVE_TYPE_P)", result: 0.5 });
  expect(month).toContainEqual({ formula: "IF(MONTH!LEAVE_TYPE_P>0,SUM(SHIFTS!LEAVE_TYPE_P),0)", result: 0.5 });
  const cells = book.worksheets.map((sheet) => JSON.stringify(sheet.getSheetValues()));
  expect(cells[0]).toContain("[P] Phép năm");
  expect(cells.join()).not.toContain("LEAVE_TYPE_ANNUAL");
});
it("transliterates names without allowing path or header controls", () => {
  expect(calculationFilename("QA_001", "Đỗ Ánh")).toBe("[QA_001]Do-Anh.xlsx");
  expect(calculationFilename("../", "\r\n")).toBe("[NV]Cham-cong.xlsx");
});
