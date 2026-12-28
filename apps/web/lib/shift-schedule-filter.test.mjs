import test from "node:test";
import assert from "node:assert/strict";
import { findPeople, matchesSchedule, parseScheduleFilter, scheduleTemplateIds } from "./shift-schedule-filter.ts";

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

test("AT-58 Loại bảng công filters by template membership", () => {
  const group = [{ field: "templateId", op: "in", value: ["t1", "bad id"] }];
  assert.deepEqual(scheduleTemplateIds(parseScheduleFilter(JSON.stringify([group]))), ["t1"]);
  assert.equal(matchesSchedule({ templateId: ["t1", "t2"] }, [group]), true);
  assert.equal(matchesSchedule({ templateId: [] }, [group]), false);
  assert.equal(matchesSchedule({ templateId: [] }, [[{ ...group[0], op: "not_in" }]]), true);
});

test("AT-58 Ngày hiện tại compares today for the whole roster", () => {
  const today = (op, value, to) => matchesSchedule(row, parseScheduleFilter(JSON.stringify([[{ field: "today", op, value, to }]])), "2026-12-28");
  assert.equal(today("eq", "2026-12-28"), true);
  assert.equal(today("eq", "2026-12-27"), false);
  assert.equal(today("before", "2026-12-29"), true);
  assert.equal(today("between", "2026-12-01", "2026-12-31"), true);
  assert.equal(today("this_month"), true);
  assert.equal(today("prev_month"), false);
  assert.equal(today("eq"), true);
});

test("AT-58 person picker finds by part of the name without accents or by code", () => {
  const people = [{ code: "SRG-035", fullName: "Đặng Đình Dũng" }, { code: "NV2", fullName: "Nguyễn Ân Trường" }];
  const found = (query) => findPeople(people, query).map(({ code }) => code);
  assert.deepEqual(found("dinh dung"), ["SRG-035"]);
  assert.deepEqual(found(" nguyen an "), ["NV2"]);
  assert.deepEqual(found("srg-0"), ["SRG-035"]);
  assert.deepEqual(found("zzqqxx"), []);
});
