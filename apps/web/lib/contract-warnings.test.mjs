import test from "node:test";
import assert from "node:assert/strict";
import { warningAccess } from "./contract-warnings.ts";
import {
  groupPermissionFormSections,
  getGroupPermissionActionKeys,
  filterGroupPermissionSectionsByCatalog
} from "./user-group-permission-model.ts";

const key = (action) => "permission.automation-alerts." + action;
test("CT-13 does not derive warning access from a module or contract role", () => {
  for (const [grant, view, create, manage] of [
    ["permission.hrm-contracts.manage", false, false, false],
    ["module.automation.alerts", false, false, false],
    [key("view"), true, false, false],
    [key("create"), false, true, false],
    [key("manage"), true, true, true]
  ])
    assert.deepEqual(warningAccess({ adminRole: "user", effectivePermissionKeys: [grant] }), {
      admin: false,
      view,
      create,
      manage
    });
  assert.deepEqual(warningAccess({ adminRole: "system_admin", effectivePermissionKeys: [] }), {
    admin: true,
    view: true,
    create: true,
    manage: true
  });
});
test("CT-13 group and individual access matrix expose the three registered keys", () => {
  const actions = ["view", "create", "manage"];
  const sections = filterGroupPermissionSectionsByCatalog(
    groupPermissionFormSections,
    actions.map((a) => ({ key: key(a) }))
  );
  const row = sections.flatMap((s) => s.items).find((item) => item.id === "automation-alerts");
  for (const a of actions) assert.deepEqual(getGroupPermissionActionKeys(row, a), [key(a)]);
});
