import { test } from "node:test";
import assert from "node:assert/strict";
import { importAutomaticDate, parseAutomaticImport } from "./automatic-attendance-import.ts";
test("auto attendance imports optional and calendar-accurate dates", () => {
  assert.equal(importAutomaticDate("09/12/2026"), "2026-12-09");
  assert.equal(importAutomaticDate(new Date("2026-12-09T00:00:00Z")), "2026-12-09");
  assert.equal(importAutomaticDate(""), null);
  assert.throws(() => importAutomaticDate("31/02/2026"));
});
test("import maps only authorized employees, validates date order and supports export headings", () => {
  const header=["Mã NV","Nhân sự","Bắt đầu","Kết thúc"];
  const people=[{id:"abc",code:"E001"}];
  assert.deepEqual(parseAutomaticImport([header,["E001","Name","09/12/2026",""]],people),[{employeeId:"abc",startDate:"2026-12-09",endDate:null}]);
  assert.throws(()=>parseAutomaticImport([header,["X","Other","",""]],people));
  assert.throws(()=>parseAutomaticImport([header,["E001","Name","10/12/2026","09/12/2026"]],people));
});
