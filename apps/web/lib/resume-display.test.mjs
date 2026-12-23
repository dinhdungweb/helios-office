import assert from "node:assert/strict";
import { test } from "node:test";
import { resumeEmail, resumeExperience, resumeImages, studyDate, studyMonth } from "./resume-display.ts";
import { makePersonnelRecordDrafts, personnelRecordPlan, newRecordRow } from "./personnel-record-drafts.ts";

test("HR-44 resolves contact email before the account alias", () => {
  assert.equal(resumeEmail({ email: "a@example.test", personalEmail: "b@example.test" }), "a@example.test");
  assert.equal(
    resumeEmail({ email: " ", personalEmail: "b@example.test" }, "c@example.test"),
    "b@example.test",
  );
  assert.equal(resumeEmail(null, "c@example.test"), "c@example.test");
  assert.equal(resumeEmail(null), "--");
});

test("HR-44 matches completed months and Trial two-stage rounding", () => {
  for (const [prior, expected] of [
    [1.25, "2.1"],
    [1.26, "2.2"],
    ["1.35", "2.3"],
    [null, "0.9"],
  ])
    assert.equal(resumeExperience(prior, "2026-01-01", "2026-12-12"), expected);
  assert.equal(resumeExperience(0, "2026-01-31", "2026-02-28"), "0");
  assert.equal(resumeExperience(null, "2026-02-30", "2026-12-12"), "--");
});

test("HR-44 never exposes image links without both access flags, even if a record contains ids", () => {
  const identity = {
    documents: [
      { kind: "national_id", frontFileId: "a/b", backFileId: "b" },
      { kind: "passport", frontFileId: "c" },
      { kind: "visa", frontFileId: "ignore" },
    ],
  };
  for (const permissions of [{ canView: true }, { canViewSensitive: true }, {}])
    assert.deepEqual(resumeImages({ identity, permissions }), []);
  assert.deepEqual(
    resumeImages({ identity, permissions: { canView: true, canViewSensitive: true } }).map((x) => x.files),
    [["/api/files/a%2Fb"], ["/api/files/b"], ["/api/files/c"]],
  );
});

test("HR-44 study month round trips without changing the original day", () => {
  assert.equal(studyMonth("1996-09-20"), "09/1996");
  assert.equal(studyDate("09/1996", "1996-09-20"), "1996-09-20");
  assert.equal(studyDate("10/1996", "1996-09-20"), "1996-10-01");
  assert.equal(studyDate(""), "");
  assert.equal(studyDate("13/2021"), "13/2021");
});

test("HR-44 two-person edit keeps family metadata and does not rewrite masked IDs or other groups", () => {
  const records = {
    permissions: { canView: true, canManage: true, canManageSensitive: true },
    identity: { documents: [] },
    bankAccounts: [],
    experiences: [],
    qualifications: [{ id: "q1", kind: "certificate", name: "QA" }],
    relatives: [
      {
        id: "r1",
        fullName: "QA One",
        identityNumber: { value: null, masked: "•••• 6789" },
        note: "Ngày cấp CCCD: 2022-06-01; Nơi cấp CCCD: QA; extra",
      },
    ],
  };
  const drafts = makePersonnelRecordDrafts(records);
  assert.equal(drafts.family[0].values.note, "extra");
  assert.equal(drafts.family[0].values.identityIssuedPlace, "QA");
  drafts.family[0].values = { ...drafts.family[0].values, phone: "0123456789" };
  const added = newRecordRow("new");
  added.values = { fullName: "QA Two", relation: "other" };
  drafts.family.push(added);
  const plan = personnelRecordPlan(records, drafts);
  assert.deepEqual(
    plan.writes.map((w) => [w.resource, w.method, w.body]),
    [
      ["dependents", "PATCH", { phone: "0123456789" }],
      ["dependents", "POST", added.values],
    ],
  );
  assert.deepEqual(plan.deletes, []);
});
