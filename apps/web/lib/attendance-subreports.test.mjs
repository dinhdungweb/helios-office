import test from "node:test";
import { isLeaveEmployeeId } from "./leave-report-format.ts";
import ExcelJS from "exceljs";
import { formatOvertimeTotals } from "./attendance-sheet-format.ts";
import assert from "node:assert/strict";
import { automaticDateCriteria, mealColumnWidths, mealPreview, automaticScheduleRows, mealBoardCell, mealReportValue, mealCalendarCells, addMealExportPage } from "./attendance-subreports.ts";
import { mainShiftHours, overtimeUnits, shiftHours } from "./shift-duration.ts";
import { punctualityCell, punctualityWidths, canExpandReport, checkReportPage, reportGrid, reportPeriod, remainingReportRows } from "./attendance-report-display.ts";
test("AT-39 Trial 553 displays zero fines differently in the summary and daily reports", () => {
  for (const key of ["late", "early", "summary"]) {
    assert.equal(punctualityWidths[key].length, 9);
    assert.equal(punctualityCell(key, "department", null), "");
    assert.equal(punctualityCell(key, "position", ""), "");
    assert.equal(punctualityCell(key, "fine", 0), undefined);
    assert.equal(punctualityCell(key, "lateFine", 0), key === "summary" ? "--" : undefined);
    assert.equal(punctualityCell(key, "earlyFine", 2500), undefined);
  }
  assert.equal(punctualityCell("leave", "department", null), undefined);
});
test("AT-38 automatic date links retain other conditions in each branch and use date equality", () => {
  const day = "2026-12-31", cond = {field:"startDate",op:"eq",value:day};
  const keep = {field:"endDate",op:"after",value:"2026-12-01"};
  const byDate = raw => JSON.parse(automaticDateCriteria(JSON.stringify(raw), "startDate", day+"T00:00:00.000Z"));
  assert.deepEqual(byDate([]), [[cond]]);
  assert.deepEqual(byDate([[keep, {...cond, op:"before"}], [keep]]), [[keep,cond],[keep,cond]]);
  assert.deepEqual(byDate([{code:"QA"}]), [{code:"QA", startDate:day}]);
  assert.equal(byDate([Array(12).fill(keep)]), null);
  assert.equal(automaticDateCriteria(undefined,"endDate",null), null);
  assert.deepEqual(JSON.parse(automaticDateCriteria(undefined,"endDate",day)), [[{field:"endDate",op:"eq",value:day}]]);
});

test("AT-38 keeps Trial duration and overtime precision for fixed and overnight shifts", () => {
  assert.equal(mainShiftHours(375, 705, null, null), 5.5);
  assert.equal(mainShiftHours(1305, 310, null, null), 7.42);
  assert.equal(mainShiftHours(1305, 310, 15, 40), 7);
  assert.equal(mainShiftHours(480, 1020, 450, 600), null);
  assert.equal(shiftHours(65), 1.08);
  assert.equal(shiftHours(65, 5), 1.08333);
  assert.equal(overtimeUnits(65), 0.135);
  assert.equal(overtimeUnits(75), 0.15625);
});

test("AT-39 Hiện tất cả loads remaining pages without partial results on a data change", async () => {
  const rows = Array.from({length: 405}, (_, i) => ({id: String(i), cells: {}}));
  const first = {total: 405, limit: 200, columns: []};
  const loaded = rows.slice(0, 200);
  const get = async page => ({...first, page, rows: rows.slice(200 * (page - 1), 200 * page)});
  assert.deepEqual(await remainingReportRows(first, loaded, get), rows.slice(200));
  await assert.rejects(remainingReportRows(first, loaded, async p => p === 2 ? get(p) : {...await get(p), total: 404}), /thay đổi/);
  await assert.rejects(remainingReportRows(first, loaded, async p => ({...await get(p), limit: 0})), /tải lại/);
  assert.equal(loaded.length, 200);
});

test("AT-34 allows legacy employee keys and UUIDs without admitting invalid path segments", () => {
  for (const id of ["emp-007", "QA_AT35_1512_TN", "226cc285-bd79-4ca3-af03-f2d14d1a221e"]) {
    assert.equal(isLeaveEmployeeId(id), true);
  }
  for (const id of ["", ".", "..", "a/b", "a%2Fb", "../options", "a?x=1", "a#b", "a".repeat(161)]) {
    assert.equal(isLeaveEmployeeId(id), false);
  }
});

test("AT-39 yearly workbook retains numeric zeros and sizes merged captions like Trial", async () => {
  const book = new ExcelJS.Workbook();
  const sheet = book.addWorksheet("Sheet1");
  sheet.addRow(["STT", "Tháng 1", null]);
  sheet.addRow([null, "Tổng số \n giờ làm \n theo quy định \n(theo tháng)", "Số giờ làm thêm \n ngày nghỉ tuần"]);
  sheet.mergeCells("A1:A2");
  sheet.mergeCells("B1:C1");
  sheet.addRow(["A", 0, 126]);
  formatOvertimeTotals(sheet, 2);
  const file = new ExcelJS.Workbook();
  await file.xlsx.load(await book.xlsx.writeBuffer());
  const saved = file.worksheets[0];
  assert.deepEqual(saved.columns.map(c => c.width), [5, 50, 38.4]);
  assert.equal(saved.getCell("C1").master.address, "B1");
  assert.equal(saved.getCell("B3").value, 0);
  assert.equal(saved.getCell("C3").value, 126);
  assert.equal(saved.getCell("C3").font.name, "Arial");
  assert.equal(saved.getCell("C3").border.left.style, "thin");
  assert.equal(saved.getCell("C2").alignment.wrapText, true);
});

test("AT-39 uses the same reporting period in the page title and spreadsheet", () => {
  const args = ["2026-10", "2026-10-02", "2026-10-31"];
  assert.equal(reportPeriod(...args), "02/10/2026 - 31/10/2026");
  assert.equal(reportPeriod(...args, "month"), "10/2026");
  assert.equal(reportPeriod(...args, "quarter"), "4/2026");
  assert.equal(reportPeriod(...args, "year"), "2026");
});

test("AT-37 Trial 586 sizes the workbook from dates, totals and all exported employees", () => {
  assert.deepEqual(mealColumnWidths(["Mã","Họ tên","Vị trí","Phòng ban","10/12","Tổng công ăn","Công chuẩn"],
    [["QA","A",null,null,0,"0|0",0],
     ["QA_AT27_DEPT_560","QA Đối Chiếu Phòng 560","QA AT26 salary source 1212","QA AT26 parity department 1212","0|2","0|12",2]]),
    [19.2,26.4,31.2,36,6,14.4,12]);
});

test("AT-37 Trial 585 keeps the shift, overtime and DATES values separate on a two-shift day", () => {
  const today = "2026-12-16";
  const cell = { date: "2026-12-10", meal: {shift:2,overtime:2,total:4,issue:null},
    mealCount: {planned:2,shift:2,overtime:2,absent:false} };
  const display = (input,mode,daily) => {
    const c=mealBoardCell(input,mode,today,daily,true);
    return c.shown ? mealReportValue(mode,c.count,c.value) : null;
  };
  assert.deepEqual(["shift","overtime","total"].map(m=>display(cell,m,false)),["1|2",2,"1|0"]);
  const off = { date:today, mealCount:null, meal:{shift:0,overtime:0,total:3,issue:null} };
  assert.equal(display(off,"total",true),"0|3");
  assert.equal(display(off,"shift",true),"0|0");
  assert.equal(mealBoardCell(off,"shift",today,true,true).blankShift,true);
  assert.equal(mealBoardCell(cell,"shift",today,true,true).blankShift,false);
  assert.equal(display({...off,date:"2026-12-17"},"total",true),null);
  assert.equal(display(off,"total",false),null);
});
test("AT-37 dates stay aligned across segments and pagination counts distinct people", () => {
  const dates=["2026-11-01","2026-11-02"];
  const part=mealBoardCell({ date:dates[1],meal:{shift:0,overtime:1,total:3,issue:null} },
    "total",dates[1],true,true);
  const cells=mealCalendarCells(dates,[part]);
  assert.equal(cells.length,2);
  assert.equal(cells[0].shown,false);
  assert.equal(cells[1].value,3);
  const seen=new Set();
  addMealExportPage(seen,["a","a","b"],3);
  addMealExportPage(seen,["c"],1);
  assert.equal(seen.size,3);
  assert.throws(()=>addMealExportPage(seen,["b"],1));
  assert.throws(()=>addMealExportPage(seen,["d"],2));
});
test("meal counts only calculated employed days at or above the selected threshold", () => {
  const cell = { id: "result", date: "2026-12-08", employed: true, workedMinutes: 240, paidLeaveUnits: 1 };
  assert.equal(mealPreview(cell, "2026-12-09", 240), 1);
  assert.equal(mealPreview(cell, "2026-12-09", 241), 0);
  assert.equal(mealPreview({...cell, workedMinutes: 0}, "2026-12-09", 240), 0);
  assert.equal(mealPreview({...cell, id: null}, "2026-12-09", 240), null);
  assert.equal(mealPreview({...cell, employed: false}, "2026-12-09", 240), null);
  assert.equal(mealPreview({...cell, date: "2026-12-10"}, "2026-12-09", 240), null);
  assert.equal(mealPreview(cell, "2026-12-09", 0), null);
});
test("automatic report includes only effective automatic shift plans and all selected shifts", () => {
  const plan = { planId: "p1", kind: "shifts", autoAttendance: true };
  const base = { shiftId: "a", shiftIds: ["a", "b"], plan };
  const grid = { shifts: [{ id: "a" }, { id: "b" }], employees: [{ id: "e", days: [
    {...base, date: "2026-12-01"}, {...base, date: "2026-12-02", plan: {...plan, autoAttendance: false}},
    {...base, date: "2026-12-03", plan: {...plan, kind: "off"}}, {...base, date: "2026-12-04", plan: null}
  ]}] };
  const rows = automaticScheduleRows(grid);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].day.date, "2026-12-01");
  assert.deepEqual(rows[0].shifts.map(s => s.id), ["a", "b"]);
});

test("AT-37 preserves Trial overtime zero as an Excel number and never hides missing values", () => {
  assert.equal(mealReportValue("overtime", 0, 0), 0);
  assert.equal(mealReportValue("overtime", 0, null), "0|—");
  assert.equal(mealReportValue("overtime", 1, 0.5), 0.5);
  assert.equal(mealReportValue("overtime", 1, 2), 2);
  assert.equal(mealReportValue("overtime", 11, 12), 12);
  assert.equal(mealReportValue("shift", 1, 0), "1|0");
  for (const mode of ["shift", "total"]) assert.equal(mealReportValue(mode, 0, 0), "0|0");
});

test("AT-39 monthly overtime numbers employees independently of their group headings", () => {
  const rows = Array.from({length: 28}, (_, i) => ({ id: String(i), group: "QA" + Math.max(0, i - 1), cells: { worked: i } }));
  const grid = reportGrid("overtime-total", [{key: "worked", label: "Giờ"}], rows);
  assert.equal(grid.columns[0].label, "STT");
  assert.deepEqual(grid.rows.slice(0, 5).map(row => row.cells.ordinal), ["A", 1, 2, "B", 3]);
  assert.equal(grid.rows.at(-2).cells.ordinal, "AA");
  assert.equal(grid.rows.at(-1).cells.worked, 27);
  assert.equal(grid.rows[1].cells.worked, 0);
  assert.deepEqual(reportGrid("work-time", [], rows).rows, rows);
});

test("AT-39 waits for complete departments and totals in whole minutes", () => {
  const rows = [0.17, 0.17, 0.17, 2].map((worked,i) => ({id:String(i), group:i<3?"A":"B", cells:{worked}}));
  const columns = [{key:"worked",label:"Giờ",group:"Tháng 12"}];
  assert.equal(reportGrid("overtime-total",columns,rows.slice(0,2),0,false).rows[0].cells.worked,undefined);
  const grid = reportGrid("overtime-total",columns,rows,0,false);
  assert.equal(grid.rows[0].cells.worked,0.5);
  assert.equal(grid.rows[4].cells.worked,undefined);
  assert.equal(reportGrid("overtime-total",columns,rows).rows[4].cells.worked,2);
});

test("AT-39 rejects partial, overlapping, shifted or changed report batches", () => {
  const first = { total: 3, columns: [{key: "code", label: "Mã"}] };
  const loaded = [{id: "1"}, {id: "2"}];
  const page = { ...first, rows: [{id: "3"}], page: 2, limit: 2 };
  assert.doesNotThrow(() => checkReportPage(first, loaded, page));
  for (const change of [{total: 4}, {columns: []}, {page: 3}, {rows: []}, {rows: [{id: "1"}]}]) {
    assert.throws(() => checkReportPage(first, loaded, {...page, ...change}), /vừa thay đổi/);
  }
});

test("AT-38 Trial 335 replaces just the prior date link in every group", () => {
  const start = {field:"startDate",op:"eq",value:"2026-11-23"};
  const earlier = {...start,op:"before"};
  const code = {field:"code",op:"eq",value:"QA_AT27_CTRL_1212"};
  const raw = JSON.stringify([[start,code],[start,earlier]]);
  const end = {field:"endDate",op:"eq",value:"2026-11-24"};
  assert.deepEqual(JSON.parse(automaticDateCriteria(raw,"endDate",end.value,"startDate:2026-11-23")),[[code,end],[earlier,end]]);
  assert.deepEqual(JSON.parse(automaticDateCriteria(raw,"endDate",end.value)),[[start,code,end],[start,earlier,end]]);
});

test("AT-39 bulk expansion is available for small reports while large lists keep scrolling", () => {
  for (const size of [21, 91, 184, 405, 1000]) assert.equal(canExpandReport(size), true);
  for (const size of [0, 8, 20, 1001, 1977, 3001]) assert.equal(canExpandReport(size), false);
});

import { reportWorkbookName } from "./attendance-report-display.ts";
import { leaveImportDecision } from "./leave-import-decision.ts";

test("AT-39 names the workbook for the selected report and period", () => {
  const data = { key: "late", month: "2026-12", heading: "Báo cáo đi muộn theo ngày", from: "2026-12-16", to: "2026-12-17" };
  assert.equal(reportWorkbookName(data), "Báo cáo đi muộn theo ngày 16_12_2026 - 17_12_2026.xlsx");
  for (const [key, prefix] of [["early", "ve-som"], ["work-time", "chi-tiet-thoi-gian-lam-viec"], ["department-hours", "gio-lam-viec-theo-phong-ban"]]) {
    assert.equal(reportWorkbookName({...data, key}), "Bao-cao-" + prefix + "[12-2026].xlsx");
  }
  const overtime = { ...data, key: "overtime-total", heading: "Báo cáo tổng số giờ làm thêm quý" };
  assert.equal(reportWorkbookName(overtime, "quarter", new Date("2026-12-16T17:15Z")),
    "Báo cáo tổng số giờ làm thêm quý 4_2026 01_12_2026 - 17_12_2026.xlsx");
});

test("AT-34 imports valid records once, without treating file errors as row errors", () => {
  const mixed = { status: "invalid", totalRows: 2, validRows: 1, invalidRows: 1, errors: [{row: 3, message: "Mã nhân sự"}] };
  assert.equal(leaveImportDecision(mixed), "commit-valid");
  assert.equal(leaveImportDecision({...mixed, validRows: 0, invalidRows: 2}), "detail");
  assert.equal(leaveImportDecision({...mixed, status: "validated", validRows: 2, invalidRows: 0, errors: []}), "commit");
  for (const update of [{status: "failed"}, {status: "committed"}, {errors: [{row: 1}]}, {totalRows: 3}, {totalRows: 0}]) {
    assert.equal(leaveImportDecision({...mixed, ...update}), "stop");
  }
});
