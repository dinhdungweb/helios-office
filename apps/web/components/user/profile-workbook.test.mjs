import assert from "node:assert/strict";
import test from "node:test";
import ExcelJS from "exceljs";
import { profileWorkbook } from "./profile-workbook.ts";
const target = {
  code: "001",
  fullName: "=QA(1)",
  workEmail: "qa@test.invalid",
  workPhone: "0901",
  department: "HCNS",
  accountId: "never-export",
  profileData: { bank: "private-field" },
  startDate: "2026-12-23T00:00:00Z",
};
for (const workOnly of [false, true])
  test("HR-47 single profile workbook " + (workOnly ? "work" : "basic"), async () => {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(await profileWorkbook(target, workOnly));
    assert.equal(book.worksheets.length, 1);
    const sheet = book.worksheets[0];
    assert.equal(sheet.getCell("B2").value, "001");
    assert.equal(sheet.getCell("B3").value, target.fullName);
    assert.equal(sheet.getCell("B3").formula, undefined);
    assert.equal(sheet.getCell("B8").value, "23/12/2026");
    const values = JSON.stringify(sheet.getSheetValues());
    assert.equal(values.includes("never-export"), false);
    assert.equal(values.includes("private-field"), false);
    assert.equal(values.includes("0901"), !workOnly);
  });
