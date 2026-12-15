import test from "node:test";
import assert from "node:assert/strict";
import { mealPreview, automaticScheduleRows, mealReportValue } from "./attendance-subreports.ts";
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
  assert.equal(mealReportValue("overtime", 1, 0.5), "1|0.5");
  assert.equal(mealReportValue("shift", 1, 0), "1|0");
  for (const mode of ["shift", "total"]) assert.equal(mealReportValue(mode, 0, 0), "0|0");
});
