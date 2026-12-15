import { Workbook } from "exceljs";
import PizZip from "pizzip";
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
    formula: expect.stringMatching(/^IF\([A-Z]+2>=6,1,0\)$/),
    result: 1,
  });
  expect(values("DATES", 2)).toContainEqual({ formula: "SUMIFS(SHIFTS!QA_GIO,SHIFTS!DATE,A2)", result: 1 });
  const month = book.getWorksheet("MONTH")!.getColumn(2).values;
  expect(month).toContainEqual({ formula: "SUM(DATES!QA_NGAY)", result: 1 });
  expect(month).toContain("=2+2");
  expect(values("CHECKINOUTS", 2)).toContain("08:16:02");
});
it("transliterates names without allowing path or header controls", () => {
  expect(calculationFilename("QA_001", "Đỗ Ánh")).toBe("[QA_001]Do-Anh.xlsx");
  expect(calculationFilename("../", "\r\n")).toBe("[NV]Cham-cong.xlsx");
});
