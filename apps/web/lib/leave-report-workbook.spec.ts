import * as ExcelJS from "exceljs";
import { mapLeaveWorkbook } from "./leave-report-workbook";
const mapping = [
  { field: "code", column: "A" },
  { field: "annual", column: "E" },
  { field: "date", column: "F" },
];
async function bytes() {
  const b = new ExcelJS.Workbook();
  const s = b.addWorksheet("QA");
  s.addRow(["code", "name", "dept", "note", "annual", "date"]);
  s.addRow(["QA", "Fake", null, null, 2, new Date("2026-12-05Z")]);
  s.addRow([
    { richText: [{ text: "QA-" }, { text: "2" }] },
    null,
    null,
    null,
    { formula: "1+2", result: 3 },
    "05/12/2026",
  ]);
  return (await b.xlsx.writeBuffer()) as unknown as ArrayBuffer;
}
describe("AT-34 Excel mapping", () => {
  it("preserves original row numbers, cached values, rich text and dates", async () => {
    const b = new ExcelJS.Workbook();
    await b.xlsx.load(
      (await mapLeaveWorkbook(
        await bytes(),
        mapping,
        3,
        3,
      )) as unknown as ArrayBuffer,
    );
    const s = b.worksheets[0];
    expect(s.getCell("A2").value).toBeNull();
    expect(s.getRow(3).values).toEqual([undefined, "QA-2", 3, "05/12/2026"]);
  });
  it("copies Excel dates without evaluation", async () => {
    const b = new ExcelJS.Workbook();
    await b.xlsx.load(
      (await mapLeaveWorkbook(
        await bytes(),
        mapping,
        2,
        2,
      )) as unknown as ArrayBuffer,
    );
    expect(b.worksheets[0].getCell("C2").value).toEqual(
      new Date("2026-12-05Z"),
    );
  });
  it("rejects invalid mappings and row bounds", async () => {
    const b = await bytes();
    for (const m of [
      [...mapping, mapping[0]],
      [{ field: "__proto__", column: "A" }],
      mapping.slice(1),
    ])
      await expect(mapLeaveWorkbook(b, m, 2)).rejects.toThrow();
    await expect(mapLeaveWorkbook(b, mapping, 1)).rejects.toThrow();
    await expect(mapLeaveWorkbook(b, mapping, 3, 2)).rejects.toThrow();
  });
});
