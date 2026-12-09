import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { PayrollViewerRuleDto } from "./payroll-template-configuration";

export function payrollViewerRules(configuration: Prisma.JsonValue | null | undefined): PayrollViewerRuleDto[] {
  if (!configuration || typeof configuration !== "object" || Array.isArray(configuration) || !Array.isArray(configuration.viewerRules)) return [];
  return configuration.viewerRules as unknown as PayrollViewerRuleDto[];
}

// These row restrictions intersect the account's live payroll permission scope. They never create a global grant.
export async function payrollViewerPolicy(prisma: PrismaService, user: AuthenticatedUser, configurations: (Prisma.JsonValue | null | undefined)[]) {
  if (user.account?.adminRole === "system_admin" || user.account?.effectivePermissionKeys.includes("permission.payroll.manage") || !configurations.some(row => payrollViewerRules(row).length)) {
    return (): Prisma.EmployeeWhereInput | null => null;
  }
  const [account, departments] = await Promise.all([
    prisma.userAccount.findUnique({ where: { id: user.account?.id ?? "" }, select: { permissionGroupId: true,
      employee: { select: { id: true, departmentId: true, positionId: true, jobTitleId: true } } } }),
    prisma.department.findMany({ select: { id: true, parentId: true, permissionStructure: true } })
  ]);
  const self = account?.employee;
  const byId = new Map(departments.map(row => [row.id, row]));
  const lineage: typeof departments = [];
  const visited = new Set<string>();
  let node = self ? byId.get(self.departmentId) : undefined;
  while (node && !visited.has(node.id)) { lineage.push(node); visited.add(node.id); node = node.parentId ? byId.get(node.parentId) : undefined; }
  const descendants = (root: string) => {
    const result = new Set([root]);
    for (let changed = true; changed;) {
      changed = false;
      for (const department of departments) if (department.parentId && result.has(department.parentId) && !result.has(department.id)) {
        result.add(department.id); changed = true;
      }
    }
    return [...result];
  };
  return (configuration: Prisma.JsonValue | null | undefined): Prisma.EmployeeWhereInput | null => {
    const rules = payrollViewerRules(configuration);
    if (!rules.length) return null;
    const matching = rules.filter(rule => Array.isArray(rule.subjects) && rule.subjects.some(subject => subject && (
      subject.type === "employee" ? subject.id === self?.id : subject.type === "department" ? lineage.some(row => row.id === subject.id)
        : subject.type === "position" ? subject.id === self?.positionId : subject.type === "jobTitle" ? subject.id === self?.jobTitleId
          : subject.type === "permissionGroup" && subject.id === account?.permissionGroupId)));
    if (matching.some(rule => rule.scope === "all")) return {};
    const ids = new Set<string>();
    for (const rule of matching) {
      if (rule.scope === "department" && self) ids.add(self.departmentId);
      else {
        const boundary = lineage.find(row => row.permissionStructure === rule.scope);
        if (boundary && (rule.scope === "company" || rule.scope === "branch")) for (const id of descendants(boundary.id)) ids.add(id);
      }
    }
    return { departmentId: { in: [...ids] } };
  };
}
