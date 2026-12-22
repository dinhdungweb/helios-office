import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { readRows } from "./compensatory-import.ts";

async function workbook(note) {
  const book = new ExcelJS.Workbook();
  book.addWorksheet().addRows([
    ["Mã nhân sự", "Ngày", "Số giờ", "Ghi chú"],
    ["QA", "20/12/2026", "1,25", note],
  ]);
  const form = new FormData();
  form.set("file", new File([await book.xlsx.writeBuffer()], "qa.xlsx"));
  for (const [key, value] of Object.entries({ from: "2", code: "A", date: "B", hours: "C" }))
    form.set(key, value);
  return form;
}

test("LV-41 only imports a note when the optional column is mapped", async () => {
  const form = await workbook("  Bù ca đêm  ");
  const row = { code: "QA", date: "2026-12-20", hours: 1.25 };
  assert.deepEqual((await readRows(form, 2026)).rows, [row]);
  form.set("note", "d");
  assert.deepEqual((await readRows(form, 2026)).rows, [{ ...row, note: "Bù ca đêm" }]);
});

test("LV-41 rejects duplicate mappings and identifies the line with an oversized note", async () => {
  const form = await workbook("x".repeat(501));
  form.set("note", "a");
  await assert.rejects(readRows(form, 2026), /cột riêng/);
  form.set("note", "D");
  await assert.rejects(readRows(form, 2026), /dòng 2 vượt quá 500/);
});
