import assert from "node:assert/strict";
import test from "node:test";
import { attendanceCredit, presentAttendanceDay } from "./personal-attendance-presentation.ts";
const schedule = { employed: true, shift: { name: "HC", requiredMinutes: 480, workUnits: 1 }, holiday: null };
const result = (attrs = {}) => ({ status: "on_time", workUnits: 1, workedMinutes: 480, lateMinutes: 0, earlyMinutes: 0, paidLeaveUnits: 0, flags: [], holidayType: null, ...attrs });
const leave = (symbol, paid, units = 1) => ({ symbol, code: symbol, name: symbol, paid, units });
const display = (attrs, temporal = "past", day = schedule) => presentAttendanceDay(result(attrs), day, temporal);
test("personal day markers follow approved requests, without inferring requests from punches or overtime", () => {
  for (const [type, marker] of Object.entries({
    checkin_out: "IO", absence: "V", overtime: "+", business_trip: "CT",
    shift_change: "ĐC", shift_extension: "T", work_regime: "CĐ"
  })) {
    assert.deepEqual(display({ approvedRequestTypes: [type, type] }).symbols, [marker]);
  }
  assert.deepEqual(display({ overtimeMinutes: 120 }).symbols, []);
  assert.deepEqual(display({ status: "missing_checkin", workedMinutes: 0, approvedRequestTypes: ["checkin_out"] }).symbols, ["IO"]);
  assert.deepEqual(display({ flags: ["absence"], approvedRequestTypes: ["absence"] }).symbols, ["V"]);
  const extra = display({ status: "day_off", workedMinutes: 0, outsideShiftMinutes: 120, overtimeMinutes: 120, approvedRequestTypes: ["shift_extension"] });
  assert.deepEqual([extra.score, extra.symbols], ["2", ["T"]]);
  const regime = display({ status: "day_off", workedMinutes: 0, approvedRequestTypes: ["work_regime"] });
  assert.deepEqual([regime.score, regime.symbols], ["0", ["CĐ"]]);
});
test("approved extra hours show separately when no regular hours were earned", () => {
  for (const [type, label] of [["overtime", "+"], ["shift_extension", "T"]]) {
    const extra = { approvedRequestTypes: [type], overtimeMinutes: 120 };
    const noPunches = result({ ...extra, status: "absent", workedMinutes: 0, workUnits: 0 });
    const day = presentAttendanceDay(noPunches, schedule, "past");
    assert.deepEqual([day.score, day.symbols, day.tone], ["2", [label], "warning"]);
    assert.equal(attendanceCredit(noPunches, schedule).minutes, 0);
    assert.equal(display(extra).score, "8");
    assert.equal(display({ ...extra, status: "absent", workedMinutes: 0, overtimeMinutes: 0 }).score, "0");
  }
});
test("shift change without punches, partial absence, and leave with no shift", () => {
  const changed = display({ approvedRequestTypes: ["shift_change"], status: "absent", workedMinutes: 0 });
  assert.deepEqual([changed.score, changed.symbols], ["×", ["ĐC"]]);
  const short = { approvedRequestTypes: ["absence"], status: "early_leave", workedMinutes: 60, earlyMinutes: 420, punchCount: 0 };
  const covered = display(short);
  assert.deepEqual([covered.score, covered.tone, covered.symbols, covered.timeTone], ["1", "warning", ["V"], undefined]);
  assert.equal(display({ ...short, punchCount: 2 }).tone, "danger");
  const off = display({ status: "day_off", workedMinutes: 0, workUnits: 0, leave: [leave("XN", true, 0)] });
  assert.deepEqual([off.score, off.symbols, off.leaveLabel], ["0", ["XN"], "Xin nghỉ"]);
});
test("paid leave and online use actual credited hours and approved metadata", () => {
  for (const symbol of ["P", "ONL"]) {
    const d = display({ status: "leave", workedMinutes: 0, workUnits: 0, paidLeaveUnits: 1, leave: [leave(symbol, true)] });
    assert.deepEqual([d.score, d.tone, d.symbols], ["8", "success", [symbol]]);
  }
  assert.equal(display({ status: "leave", workedMinutes: 0, paidLeaveUnits: 1, leave: [leave("P", true)] }, "past", { ...schedule, shift: { requiredMinutes: 360, workUnits: 1 } }).score, "6");
});
test("unpaid leave: 0 KL, no credit", () => {
  const d = display({ status: "leave", workedMinutes: 0, workUnits: 0, leave: [leave("KL", false)] });
  assert.deepEqual([d.score, d.tone, d.symbols], ["0", "warning", ["KL"]]);
});
test("late or early: red hours and time, no V just for lateness", () => {
  const d = display({ status: "late", lateMinutes: 9 });
  assert.deepEqual([d.score, d.tone, d.timeTone, d.symbols], ["8", "danger", "danger", []]);
  assert.equal(display({ status: "early_leave", earlyMinutes: 2 }).tone, "danger");
});
test("absence and incomplete attendance distinguish actual absence and today", () => {
  for (const when of ["today", "past"]) {
    const open = display({ status: "pending", workedMinutes: 0, workUnits: 0 }, when);
    assert.deepEqual([open.score, open.tone, open.symbols], ["0", "info", []]);
    assert.deepEqual(display({ status: "absent" }, when).symbols, ["V"]);
  }
  const d = display({ status: "absent", workedMinutes: 0, workUnits: 0 });
  assert.deepEqual([d.score, d.tone, d.symbols], ["0", "warning", ["V"]]);
  assert.equal(display({ status: "missing_checkout", workedMinutes: 0 }, "today").tone, "info");
  for (const [workedMinutes, score] of [[240, "4"], [390, "6.5"], [480, "8"]]) {
    const absence = display({ flags: ["absence"], workedMinutes });
    assert.deepEqual([absence.score, absence.symbols, absence.tone], [score, ["V"], workedMinutes < 480 ? "warning" : "success"]);
  }
  assert.equal(display({ flags: ["absence"], workedMinutes: 390 }).tone, "warning");
  assert.deepEqual(display({ flags: ["absence", "business_trip"] }).symbols, ["CT"]);
  assert.equal(display({ flags: ["absence"] }).tone, "success");
});
test("past rest green, future grey, no false absence on uncalculated day", () => {
  assert.equal(display({ status: "day_off", outsideShiftMinutes: 0 }).tone, "success");
  assert.equal(presentAttendanceDay(undefined, { ...schedule, shift: null }, "future").tone, "muted");
  assert.deepEqual(presentAttendanceDay(undefined, schedule, "past").symbols, []);
  assert.equal(presentAttendanceDay(undefined, schedule, "today").tone, "info");
});
test("holiday uses red L and separate paid holiday totals", () => {
  const r = result({ status: "holiday", holidayType: "holiday", workedMinutes: 0, workUnits: 0, paidLeaveUnits: 1 });
  const d = presentAttendanceDay(r, schedule, "past");
  assert.deepEqual([d.score, d.tone, d.symbols], ["8", "danger", ["L"]]);
  assert.deepEqual([attendanceCredit(r, schedule).holidayPaid, attendanceCredit(r, schedule).leavePaid], [1, 0]);
});
test("partial paid leave contributes credit without counting same hours twice", () => {
  const r = result({ workedMinutes: 240, workUnits: 0.5, paidLeaveUnits: 0.5, leave: [leave("P", true, 0.5)] });
  assert.equal(attendanceCredit(r, schedule).minutes, 480);
  assert.equal(attendanceCredit({ ...r, workedMinutes: 480 }, schedule).minutes, 480);
  assert.equal(attendanceCredit(r, schedule).leavePaid, 0.5);
});

test("online paid credit is not counted as annual or ordinary leave", () => {
  const r = result({ status: "leave", workUnits: 0, workedMinutes: 0, paidLeaveUnits: 1, leave: [leave("ONL", true, 0.5), leave("P", true, 0.5)] });
  const c = attendanceCredit(r, schedule);
  assert.deepEqual([c.onlinePaid, c.leavePaid, c.holidayPaid, c.minutes], [0.5, 0.5, 0, 480]);
  const online = attendanceCredit({ ...r, leave: [leave("ONL", true)] }, schedule);
  assert.deepEqual([online.onlinePaid, online.leavePaid, online.minutes], [1, 0, 480]);
});
