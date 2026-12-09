import type { AuthenticatedUser } from "../auth/auth.types";
import { payrollViewerPolicy } from "./payroll-viewer-policy";

const user: AuthenticatedUser = { sub: "reader", roles: [], claims: {}, account: { id: "reader", email: "", displayName: "QA", accountStatus: "active",
  employeeId: "self", adminRole: "user", effectivePermissionKeys: ["permission.payroll.view"] } };
const departments = [{ id: "company", parentId: null, permissionStructure: "company" }, { id: "branch", parentId: "company", permissionStructure: "branch" },
  { id: "sales", parentId: "branch", permissionStructure: "department" }, { id: "team", parentId: "sales", permissionStructure: "department" },
  { id: "other", parentId: "company", permissionStructure: "branch" }];
function setup() {
  const prisma = { userAccount: { findUnique: jest.fn().mockResolvedValue({ permissionGroupId: "role", employee: {
    id: "self", departmentId: "sales", positionId: "position", jobTitleId: "title"
  } }) }, department: { findMany: jest.fn().mockResolvedValue(departments) } };
  return { prisma };
}
it("filters departments/branches/companies according to the reader's current profile", async () => {
  const { prisma } = setup();
  const rule = { viewerRules: [{ subjects: [{ type: "employee", id: "self" }], scope: "department" }] };
  const policy = await payrollViewerPolicy(prisma as never, user, [rule]);
  expect(policy(rule)).toEqual({ departmentId: { in: ["sales"] } });
  expect(policy({ viewerRules: [{ ...rule.viewerRules[0], scope: "branch" }] })).toEqual({ departmentId: { in: ["branch", "sales", "team"] } });
  expect(policy({ viewerRules: [{ ...rule.viewerRules[0], scope: "company" }] })).toEqual({ departmentId: { in: ["company", "branch", "sales", "team", "other"] } });
  prisma.userAccount.findUnique.mockResolvedValue({ permissionGroupId: "role", employee: { id: "self", departmentId: "other", positionId: "position", jobTitleId: "title" } });
  expect((await payrollViewerPolicy(prisma as never, user, [rule]))(rule)).toEqual({ departmentId: { in: ["other"] } });
});
it("matches each selected subject category, unions rules, and denies unlisted readers", async () => {
  const { prisma } = setup();
  const configuration = { viewerRules: [{ subjects: [{ type: "employee", id: "someone-else" }], scope: "all" }] };
  const policy = await payrollViewerPolicy(prisma as never, user, [configuration]);
  expect(policy(configuration)).toEqual({ departmentId: { in: [] } });
  for (const [type, id] of [["department", "branch"], ["position", "position"], ["jobTitle", "title"], ["permissionGroup", "role"]]) {
    expect(policy({ viewerRules: [{ subjects: [{ type, id }], scope: "all" }] })).toEqual({});
  }
  expect(policy({ viewerRules: [{ subjects: [{ type: "employee", id: "self" }], scope: "unknown" }] })).toEqual({ departmentId: { in: [] } });
});
it("preserves legacy permission scope and keeps managers on their ordinary managed scope", async () => {
  const { prisma } = setup();
  const config = { viewerRules: [{ subjects: [{ type: "employee", id: "other" }], scope: "all" }] };
  const admin = { ...user, account: { ...user.account!, adminRole: "system_admin" as const } };
  expect((await payrollViewerPolicy(prisma as never, admin, [config]))(config)).toBeNull();
  expect((await payrollViewerPolicy(prisma as never, user, [null]))(null)).toBeNull();
  expect(prisma.department.findMany).not.toHaveBeenCalled();
});
