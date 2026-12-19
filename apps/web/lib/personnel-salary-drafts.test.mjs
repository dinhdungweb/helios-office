import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canEditSalaryPeriod, makeSalaryDrafts, newSalaryLine, newSalaryPeriod, salaryEditPayload
} from "./personnel-salary-drafts.ts";

const employee = {
  today: "2026-12-19",
  permissions: { canManage: true },
  history: [
    {
      id: "manual", sourceType: "manual", effectiveFrom: "2026-12-15", effectiveTo: null, note: "Hồ sơ thử",
      lines: [{ id: "base", kind: "salary", componentId: "gross", amount: 1820164 }], insuranceSalary: 1200000
    },
    {
      id: "contract", sourceType: "contract", effectiveFrom: "2026-11-01", effectiveTo: "2026-12-14", note: null,
      lines: [{ id: "base-old", kind: "salary", componentId: "gross", amount: 1500000 }], insuranceSalary: null
    },
    { id: "retired", sourceType: "manual", replaced: true, effectiveFrom: "2026-12-15", effectiveTo: "2026-12-14", lines: [] }
  ]
};

test("HR-04 unchanged, unavailable, and read-only salary never submits revisions", () => {
  const drafts = makeSalaryDrafts(employee);
  assert.equal(drafts.length, 2);
  assert.equal(canEditSalaryPeriod(employee.history[1]), false);
  assert.deepEqual(salaryEditPayload(employee, drafts, "grade"), { ok: true });
  assert.deepEqual(salaryEditPayload(null, [], "fixed"), { ok: true });
  assert.deepEqual(salaryEditPayload({ ...employee, permissions: { canManage: false } }, [], "fixed"), { ok: true });
  const empty = { ...employee, history: [] };
  assert.deepEqual(salaryEditPayload(empty, makeSalaryDrafts(empty), "fixed"), { ok: true });
});

test("HR-04 existing manual salary in grade mode retains its actual item and insurance when edited", () => {
  const drafts = makeSalaryDrafts(employee);
  drafts[0].lines[0].amount = "0";
  drafts[1].lines[0].amount = "1";
  assert.deepEqual(salaryEditPayload(employee, drafts, "grade"), { ok: true, changes: {
    expectedVersions: [{ id: "manual", effectiveTo: null }, { id: "contract", effectiveTo: "2026-12-14" }],
    retireIds: ["manual"],
    groups: [{
      replacesId: "manual", effectiveFrom: "2026-12-15", note: "Hồ sơ thử", insuranceSalary: 1200000,
      lines: [{ componentId: "gross", amount: 0 }]
    }]
  } });
});

test("HR-04 deleting a whole group or its last line retires that group, cycling drafts does not", () => {
  const drafts = makeSalaryDrafts(employee);
  const expected = salaryEditPayload(employee, drafts.slice(1), "fixed");
  assert.deepEqual(expected.changes.retireIds, ["manual"]);
  assert.deepEqual(expected.changes.groups, []);
  drafts[0].lines.push(newSalaryLine("empty"));
  assert.deepEqual(salaryEditPayload(employee, drafts, "fixed"), { ok: true });
  drafts[0].lines = [];
  assert.deepEqual(salaryEditPayload(employee, drafts, "fixed"), expected);
});

test("HR-04 only an explicitly removed line requests previous-value carry, changing a selector does not", () => {
  const two = structuredClone(employee);
  two.history[0].lines.push({ id: "lunch", kind: "allowance", componentId: "food", amount: 50000 });
  const drafts = makeSalaryDrafts(two);
  drafts[0].lines[1].componentId = "commute";
  assert.equal(salaryEditPayload(two, drafts, "fixed").changes.groups[0].removedLineIds, undefined);
  drafts[0].lines.pop();
  assert.deepEqual(salaryEditPayload(two, drafts, "fixed").changes.groups[0].removedLineIds, ["lunch"]);
});

test("HR-04 invalid, duplicated, or unconfigured pay entries are not silently applied", () => {
  const drafts = makeSalaryDrafts(employee);
  const addition = newSalaryPeriod("next", "2026-12-15");
  drafts.push(addition);
  addition.lines[0].amount = "100";
  assert.match(salaryEditPayload(employee, drafts, "fixed").error, /trùng ngày/);
  addition.effectiveFrom = "2027-01-01";
  assert.match(salaryEditPayload(employee, drafts, "grade").error, /ngạch bậc/);
  addition.lines[0].componentId = "explicit";
  for (const amount of ["", "-1", "100.15", "0000000000000"]) {
    addition.lines[0].amount = amount;
    assert.match(salaryEditPayload(employee, drafts, "fixed").error, /Số tiền/);
  }
  addition.lines[0].amount = "150000";
  const result = salaryEditPayload(employee, drafts, "grade");
  assert.deepEqual(result.changes.groups[0].lines, [{ componentId: "explicit", amount: 150000 }]);
  assert.deepEqual(result.changes.retireIds, []);
});
