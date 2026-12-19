import assert from "node:assert/strict";
import { test } from "node:test";
import { personnelDetailHref, personnelEditHref, personnelListHref, readPersonnelListQuery } from "./personnel-list-query.ts";

test("HR-04 opens the selected employee and returns to exactly the filtered page", () => {
  const query = readPersonnelListQuery({
    q: "QA & nhân sự", page: "3", filter: "new", departmentId: "hr", positionId: "p", jobTitleId: "j",
    labelMode: "all", labelIds: "11111111-1111-4111-8111-111111111111,22222222-2222-4222-8222-222222222222"
  });
  const edit = new URL(personnelEditHref("qa-123", query), "https://example.test");
  assert.equal(edit.pathname, "/apps/personnel-profile-profile/edit");
  assert.equal(edit.searchParams.get("ID"), "qa-123");
  assert.equal(edit.searchParams.get("app_ctx"), "list");
  const fromEdit = readPersonnelListQuery(Object.fromEntries(edit.searchParams));
  assert.deepEqual(fromEdit, query);
  assert.equal(personnelListHref(fromEdit), personnelListHref(query));
  assert.equal(personnelDetailHref("qa-123"), "/user?customMenu=employee-profile&employeeId=qa-123");
});

test("HR-04 keeps the return destination internal and does not reflect unknown query parameters", () => {
  const query = readPersonnelListQuery({ ID: "wrong", returnHref: "//example.test", page: "-1", filter: "other" });
  assert.equal(personnelListHref(query), "/apps/personnel-profile-profile");
  assert.equal(personnelEditHref("qa-123", query), "/apps/personnel-profile-profile/edit?ID=qa-123&app_ctx=list");
  assert.equal(personnelDetailHref("qa&tab=audit"), "/user?customMenu=employee-profile&employeeId=qa%26tab%3Daudit");
});
