import { Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import type { AuthenticatedUser } from "../../modules/auth/auth.types";
import { resolveCustomPermissionKeys } from "../../modules/account-access/account-access.utils";
import { PrismaService } from "../prisma/prisma.service";
import {
  COMPANY_SCOPE,
  isScopeLevel,
  parseScopeMap,
  type ResolvedScope,
  type ScopeLevel,
  widerScope
} from "./data-scope.types";

export type EffectiveGrant = {
  key: string;
  scopable: boolean;
  scope: ScopeLevel;
  sources: Array<"group" | "custom" | "system_admin">;
};

type GrantSource = {
  customPermissionsEnabled: boolean;
  customPermissions: Prisma.JsonValue;
  customRevokedPermissions: Prisma.JsonValue;
  customPermissionScopes: Prisma.JsonValue;
  permissionGroup: { status: string; permissions: string[]; permissionScopes: Prisma.JsonValue } | null;
};
type PermissionScopeDefinition = { key: string; scopable: boolean; defaultScope: string | null };

type DepartmentNode = { id: string; parentId: string | null; permissionStructure: string };
type EmployeeNode = { id: string; managerId: string | null };

const BRANCH_BOUNDARIES = new Set(["branch", "company"]);

// Answers "which records may this account see for these permissions" (docs/design/data-scope.md).
// The department tree and reporting lines are read per call: ~200 employees and a few dozen
// departments make that cheap, and it means a transfer is reflected on the very next request.
@Injectable()
export class DataScopeService {
  constructor(private readonly prisma: PrismaService) {}

  async resolve(user: AuthenticatedUser | undefined, permissionKeys: readonly string[]): Promise<ResolvedScope> {
    const account = user?.account;

    if (!account) {
      return { level: "self", departmentIds: [], employeeIds: [] };
    }

    if (account.adminRole === "system_admin") {
      return COMPANY_SCOPE;
    }

    const level = await this.resolveLevel(account.id, permissionKeys);

    if (level === "company") {
      return COMPANY_SCOPE;
    }

    const [departments, employees, self] = await Promise.all([
      this.prisma.department.findMany({ select: { id: true, parentId: true, permissionStructure: true } }),
      this.prisma.employee.findMany({ select: { id: true, managerId: true } }),
      account.employeeId
        ? this.prisma.employee.findUnique({ where: { id: account.employeeId }, select: { id: true, departmentId: true } })
        : null
    ]);

    if (!self) {
      return { level, departmentIds: [], employeeIds: [] };
    }

    return {
      level,
      departmentIds: visibleDepartments(level, self.departmentId, departments),
      employeeIds: [self.id, ...subordinatesOf(self.id, employees)]
    };
  }

  // Widest scope among the requested permissions the account actually holds.
  async resolveLevel(accountId: string, permissionKeys: readonly string[]): Promise<ScopeLevel> {
    const grants = await this.grantsFor(accountId, permissionKeys);
    let widest: ScopeLevel | null = null;

    for (const grant of grants) {
      widest = widest ? widerScope(widest, grant.scope) : grant.scope;
    }

    // PermissionGuard has already ensured at least one grant; fall back to the narrowest scope.
    return widest ?? "self";
  }

  // Every permission an account holds with its effective scope and where it comes from (AU-12).
  // Pass `onlyKeys` to restrict the lookup. Non-scopable permissions report "company".
  async grantsFor(accountId: string, onlyKeys?: readonly string[]): Promise<EffectiveGrant[]> {
    const account = await this.prisma.userAccount.findUnique({
      where: { id: accountId },
      select: {
        adminRole: true,
        accountStatus: true,
        customPermissionsEnabled: true,
        customPermissions: true,
        customRevokedPermissions: true,
        customPermissionScopes: true,
        permissionGroup: { select: { status: true, permissions: true, permissionScopes: true } }
      }
    });

    if (!account || account.accountStatus !== "active") {
      return [];
    }

    const definitions = await this.prisma.permissionDefinition.findMany({
      where: onlyKeys ? { key: { in: [...onlyKeys] } } : undefined,
      select: { key: true, scopable: true, defaultScope: true },
      orderBy: { sortOrder: "asc" }
    });

    if (account.adminRole === "system_admin") {
      return definitions.map((definition) => ({
        key: definition.key,
        scopable: definition.scopable,
        scope: "company",
        sources: ["system_admin"]
      }));
    }

    return groupAndCustomGrants(account, definitions);
  }

  employeeWhere(scope: ResolvedScope): Prisma.EmployeeWhereInput {
    if (scope.level === "company") {
      return {};
    }

    const conditions: Prisma.EmployeeWhereInput[] = [];
    if (scope.departmentIds.length > 0) conditions.push({ departmentId: { in: scope.departmentIds } });
    if (scope.employeeIds.length > 0) conditions.push({ id: { in: scope.employeeIds } });

    return conditions.length > 0 ? { OR: conditions } : { id: { in: [] } };
  }

  // For models related to Employee (AttendanceDay, LeaveRequest, Contract, PayrollItem...).
  viaEmployee(scope: ResolvedScope): { employee?: Prisma.EmployeeWhereInput } {
    return scope.level === "company" ? {} : { employee: this.employeeWhere(scope) };
  }

  departmentInScope(scope: ResolvedScope, departmentId: string) {
    return scope.level === "company" || scope.departmentIds.includes(departmentId);
  }

  // Records outside the scope are reported as missing so their existence is not revealed (decision 3).
  async assertEmployeeInScope(scope: ResolvedScope, employeeId: string) {
    if (scope.level === "company") {
      return;
    }

    const visible = await this.prisma.employee.count({
      where: { AND: [{ id: employeeId }, this.employeeWhere(scope)] }
    });

    if (visible === 0) {
      throw new NotFoundException(`Employee ${employeeId} was not found`);
    }
  }
}

export function visibleDepartments(level: ScopeLevel, ownDepartmentId: string, departments: DepartmentNode[]): string[] {
  switch (level) {
    case "self":
      return [];
    case "department":
      return [ownDepartmentId];
    case "department_tree":
      return descendantsOf(ownDepartmentId, departments);
    case "branch":
      return descendantsOf(branchRootOf(ownDepartmentId, departments), departments);
    case "company":
      return departments.map((department) => department.id);
  }
}

// Nearest ancestor (or the department itself) marked as a branch/company boundary; the top of the
// tree when nothing is marked.
function branchRootOf(departmentId: string, departments: DepartmentNode[]) {
  const byId = new Map(departments.map((department) => [department.id, department]));
  const visited = new Set<string>();
  let current = byId.get(departmentId);
  let top = departmentId;

  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    if (BRANCH_BOUNDARIES.has(current.permissionStructure)) return current.id;
    top = current.id;
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }

  return top;
}

export function descendantsOf(rootId: string, departments: Pick<DepartmentNode, "id" | "parentId">[]) {
  return walkTree(rootId, departments.map((department) => ({ id: department.id, parentId: department.parentId })));
}

function subordinatesOf(employeeId: string, employees: EmployeeNode[]) {
  return walkTree(employeeId, employees.map((employee) => ({ id: employee.id, parentId: employee.managerId }))).filter(
    (id) => id !== employeeId
  );
}

// Breadth-first walk from rootId down parent links; the visited set guards against cycles in bad data.
function walkTree(rootId: string, nodes: Array<{ id: string; parentId: string | null }>) {
  const children = new Map<string, string[]>();
  for (const node of nodes) {
    if (!node.parentId) continue;
    children.set(node.parentId, [...(children.get(node.parentId) ?? []), node.id]);
  }

  const visited = new Set<string>([rootId]);
  const queue = [rootId];
  while (queue.length > 0) {
    for (const child of children.get(queue.shift()!) ?? []) {
      if (!visited.has(child)) {
        visited.add(child);
        queue.push(child);
      }
    }
  }

  return [...visited];
}

// What a non-admin account holds: its group's permissions plus or minus its own overrides. Also used
// to show what an account held at the time of an audit entry.
export function groupAndCustomGrants(account: GrantSource, definitions: PermissionScopeDefinition[]): EffectiveGrant[] {
  const group = account.permissionGroup && account.permissionGroup.status !== "archived" ? account.permissionGroup : null;
  const groupKeys = new Set(group?.permissions ?? []);
  const groupScopes = parseScopeMap(group?.permissionScopes);
  // AU-11 overrides apply only while enabled: a revoke removes the key whatever grants it, and a
  // scope set on the account replaces the group's scope for that key.
  const overridesOn = account.customPermissionsEnabled;
  const customKeys = new Set(overridesOn ? resolveCustomPermissionKeys(account.customPermissions) : []);
  const revokedKeys = new Set(overridesOn ? resolveCustomPermissionKeys(account.customRevokedPermissions) : []);
  const customScopes = overridesOn ? parseScopeMap(account.customPermissionScopes) : {};
  const grants: EffectiveGrant[] = [];

  for (const definition of definitions) {
    const inGroup = groupKeys.has(definition.key);
    const inCustom = customKeys.has(definition.key);
    if ((!inGroup && !inCustom) || revokedKeys.has(definition.key)) continue;

    const fallback: ScopeLevel = isScopeLevel(definition.defaultScope) ? definition.defaultScope : "company";
    const scope: ScopeLevel = !definition.scopable
      ? "company"
      : customScopes[definition.key] ?? (inGroup ? groupScopes[definition.key] : undefined) ?? fallback;
    const sources: EffectiveGrant["sources"] = [...(inGroup ? (["group"] as const) : []), ...(inCustom ? (["custom"] as const) : [])];

    grants.push({ key: definition.key, scopable: definition.scopable, scope, sources });
  }

  return grants;
}
