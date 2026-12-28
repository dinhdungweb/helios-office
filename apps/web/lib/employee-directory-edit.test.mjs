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

import { profileEditorChanges, readProfileChanges } from "./employee-directory-edit.ts";

test("HR-04 only sends edited fields, explicit clears and changed repeated groups", () => {
  const initial = form({ phone:"0999", note:"cũ", onboardingItem22:"on", partyHistory:'[{"type":"a"}]', relatedObjects:"[]" });
  const next = form({ phone:"0999", note:" ", onboardingItem2:"on", partyHistory:"[]", relatedObjects:'[{"kind":"task","targetId":"t1"}]' });
  const changes = profileEditorChanges(initial, next);
  assert.deepEqual(readProfileChanges(changes), {
    note:null, onboardingItem22:false, onboardingItem2:true, partyHistory:[], relatedObjects:[{kind:"task",targetId:"t1"}]
  });
  assert.deepEqual(Object.fromEntries(profileEditorChanges(initial,initial)),identity);
});

test("HR-04 identity, uploads and salary drafts stay out of the profile action", () => {
  const before = form({identityNumber:"a",taxCode:"x",bankAccount:"b",salary:"d",email:""});
  const after = form({identityNumber:"b",taxCode:"y",bankAccount:"c",salary:"e",email:" a@example.invalid ",customFieldsJson});
  before.set("picture", new File([], "a.png"));
  after.set("picture", new File(["a"], "b.png"));
  const changes = profileEditorChanges(before, after);
  assert.deepEqual([...changes.keys()].sort(),["currentAccountId","customFieldsJson","employeeId","profileChanges"]);
  assert.deepEqual(readDirectoryCustomValues(changes),customFields);
  assert.deepEqual(readProfileChanges(changes),{email:"a@example.invalid",personalEmail:"a@example.invalid"});
  for (const value of ["null", "[1]", '{"taxCode":"x"}', '{"managerId":"x"}', '{"onboardingItem2":"true"}']) {
    assert.throws(()=>readProfileChanges(form({profileChanges:value})),/không hợp lệ/);
  }
});

test("HR-46 keeps manual exceptions, active dates and explicit clears on the profile and quick form",()=>{
 const before=form({onboardingStatus:"incomplete",onboardingItem22:"false",onboardingItem101:"false"});
 const next=form({onboardingStatus:"complete",onboardingItem22:"false",onboardingItem101:"true",onboardingDate101:"2026-12-28"});
 assert.deepEqual(readProfileChanges(profileEditorChanges(before,next)),{onboardingStatus:"complete",onboardingItem22:false,onboardingItem101:true,onboardingDate101:"2026-12-28"});
 assert.deepEqual(readProfileChanges(profileEditorChanges(next,before)),{onboardingStatus:"incomplete",onboardingItem101:false,onboardingDate101:null});
});
