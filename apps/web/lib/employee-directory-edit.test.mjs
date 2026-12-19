import assert from "node:assert/strict";
import { test } from "node:test";
import { employeeEditChanges, readDirectoryCustomValues } from "./employee-directory-edit.ts";

const identity = { employeeId: "emp-test", currentAccountId: "account-test" };
function form(fields = {}) {
  const data = new FormData();
  for (const [key, value] of Object.entries({
    ...identity, accountId: "account-test", positionId: "p1", jobTitleId: "none", managerId: "none",
    fullName: "QA", avatarUrl: "", attendanceMode: "app_and_device", payrollTemplate: "office-standard",
    standardWorkdays: "26", minimumWageRegionId: "r1", ...fields
  })) data.set(key, value);
  return data;
}

const customFields = { values: [
  { fieldId: "manager", fieldVersion: 2, version: 7, value: ["u2"] },
  { fieldId: "health", fieldVersion: 5, version: 3, value: [{ result: "QA A", doctor: "u1" }, { result: "QA B", doctor: "u2" }] },
  { fieldId: "hours", fieldVersion: 1, version: 0, value: "48" }
] };
const customFieldsJson = JSON.stringify(customFields);

test("HR-35 editing custom values omits unchanged payroll, attendance, account and individual radio inputs", () => {
  const changes = employeeEditChanges(form(), form({ customFieldsJson, "custom-radio": "48" }));
  assert.deepEqual(Object.fromEntries(changes), { ...identity, customFieldsJson });
  assert.deepEqual(readDirectoryCustomValues(changes), customFields);
});

test("HR-35 mixed edits preserve explicit clears and skip unavailable controls", () => {
  const before = form({ managerId: "m1", workEmail: "qa@example.invalid" });
  const current = form({ customFieldsJson, fullName: "QA B", workEmail: "", accountId: "none" });
  current.delete("minimumWageRegionId");
  assert.deepEqual(Object.fromEntries(employeeEditChanges(before, current)), {
    ...identity, customFieldsJson, fullName: "QA B", managerId: "none", workEmail: "", accountId: "none"
  });
});

test("HR-35 an unchanged or hidden custom group sends no replacement values", () => {
  const changes = employeeEditChanges(form(), form());
  assert.deepEqual(Object.fromEntries(changes), identity);
  assert.equal(readDirectoryCustomValues(changes), undefined);
});

test("HR-35 malformed custom data and missing version metadata stop the entire edit", () => {
  const row = customFields.values[0];
  for (const malformed of ["{", "null", "{}", '{"values":[]}', JSON.stringify({ values: [null] }),
    JSON.stringify({ values: [{ ...row, fieldVersion: undefined }] }),
    JSON.stringify({ values: [{ ...row, version: -1 }] }),
    JSON.stringify({ values: [{ ...row, value: undefined }] })]) {
    assert.throws(() => readDirectoryCustomValues(form({ customFieldsJson: malformed })), /trường tùy biến/);
  }
});
