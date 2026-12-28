import test from "node:test";
import assert from "node:assert/strict";
import { matchesSchedule, parseScheduleFilter } from "./shift-schedule-filter.ts";

const row = { code: "NV1", fullName: "Đỗ Thị An", departmentId: "hr", positionId: undefined, shiftId: ["HC", "CA1"] };
const matches = (...groups) => matchesSchedule(row, parseScheduleFilter(JSON.stringify(groups)));

test("AT-58 roster search joins conditions like Trial", () => {
  assert.equal(matches([{ field: "fullName", op: "contains", value: "do thi" }]), true);
  assert.equal(matches([{ field: "shiftId", op: "in", value: ["CA1"] }, { field: "departmentId", op: "in", value: ["it"] }]), false);
  assert.equal(matches([{ field: "departmentId", op: "in", value: ["it"] }], [{ field: "code", op: "eq", value: "nv1" }]), true);
  assert.equal(matches([{ field: "positionId", op: "empty" }]), true);
  assert.equal(matches([{ field: "shiftId", op: "not_in", value: ["HC"] }]), false);
});

test("AT-58 roster search ignores blank conditions and broken links", () => {
  assert.equal(matches([{ field: "departmentId", op: "in" }, { field: "positionId", op: "in", value: [] }]), true);
  assert.deepEqual(parseScheduleFilter("{"), []);
  assert.deepEqual(parseScheduleFilter(JSON.stringify([[{ field: "salary", op: "eq", value: "1" }]])), []);
  assert.deepEqual(parseScheduleFilter(null), []);
});
