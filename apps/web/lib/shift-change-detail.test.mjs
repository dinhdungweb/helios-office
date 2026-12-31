import test from "node:test";
import assert from "node:assert/strict";
import { changeShiftLabel, changeShiftOption, shiftChangeDetail } from "./request-format.ts";

const date = "2026-12-29";
const fromShift = { id: "a", code: "[JGA]", name: "Hành chính", startMinute: 480, endMinute: 1020 };
const toShift = { id: "b", code: "BACKOFFICE", name: "BackOffice", startMinute: 540, endMinute: 1080 };

test("LV-19 shows the four Trial columns and each time range from the submitted shifts", () => {
  const table = shiftChangeDetail({ date, fromShift, toShift });
  assert.deepEqual(table.headers, ["Ngày cần đổi", "Người đổi", "Ngày đổi", "Ca muốn làm"]);
  assert.deepEqual(table.rows[0].cells, [
    "29/12/2026 - [JGA] (08:00 - 17:00)", "-", "29/12/2026", "BACKOFFICE (09:00 - 18:00)"
  ]);
});

test("LV-33 preserves the other person and their date, midnight and day-off exchanges", () => {
  const exchange = { employeeId: "other", employeeName: "QA", date: "2026-12-30" };
  const night = { id: "n", code: "N", startMinute: 1320, endMinute: 0 };
  const table = shiftChangeDetail({ date, fromShift, toShift: night, exchange });
  assert.deepEqual(table.rows[0].cells.slice(1), ["QA", "30/12/2026", "N (22:00 - 00:00)"]);
  assert.equal(changeShiftLabel({ id: "", name: "Ngày nghỉ", code: "Nghỉ" }), "Ngày nghỉ");
  assert.equal(changeShiftLabel({ id: "off", name: "Nghỉ tuần", code: "Nghỉ tuần" }), "Nghỉ tuần");
});

test("LV-19 keeps multiple dates and shifts and never fabricates missing historical times", () => {
  const rows = shiftChangeDetail({ entries: [
    { date, fromShift, toShift, toShifts: [toShift, { id: "c", code: "T", startMinute: 1080, endMinute: 1200 }] },
    { date: "2026-12-30", fromShift: null, toShift: { id: "old", code: "HC", name: "Hành chính" } }
  ] }).rows;
  assert.equal(rows[0].cells[3], "BACKOFFICE (09:00 - 18:00)\nT (18:00 - 20:00)");
  assert.deepEqual(rows[1].cells, ["30/12/2026 - Ngày nghỉ", "-", "30/12/2026", "HC · Hành chính"]);
});

test("AT-24 shows net working hours and the scheduled break in the destination picker", () => {
  const option = changeShiftOption({ ...fromShift, minutes: 480, breakStartMinute: 720, breakEndMinute: 780 });
  assert.equal(option.label, "Hành chính\n[JGA] 08:00 - 17:00 (8h)\nNghỉ giữa ca (12:00 - 13:00)");
  assert.equal(option.chipLabel, fromShift.name);
});
