import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { ResolvedScope } from "../../common/data-scope/data-scope.types";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser, RequestWithUser } from "../auth/auth.types";
import { PermissionGuard } from "../auth/permission.guard";

// AT-41, 1Office "Cho phép quyền quản lý phòng ban có thể sửa chấm công": when the policy allows it,
// a department head (Department.headId) without the attendance edit permission still edits days
// (công, chốt vào/ra), undoes edits and recalculates, for the people of the departments they head
// and their sub-departments. People holding the permission keep their own data scope.
@Injectable()
export class AttendanceEditAccess {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataScope: DataScopeService
  ) {}

  // The departments the user heads (with sub-departments) as a scope, or null when not allowed.
  async headedScope(user: AuthenticatedUser): Promise<ResolvedScope | null> {
    const employeeId = user.account?.employeeId;
    if (!employeeId) return null;
    const policy = await this.prisma.attendancePolicy.findUnique({ where: { id: "default" }, select: { departmentHeadCanEditAttendance: true } });
    if (!policy?.departmentHeadCanEditAttendance) return null;
    const departments = await this.prisma.department.findMany({ select: { id: true, parentId: true, headId: true } });
    const departmentIds = headedTree(departments, employeeId);
    return departmentIds.length ? { level: "department_tree", departmentIds, employeeIds: [] } : null;
  }

  async holds(user: AuthenticatedUser, permissions: readonly string[]) {
    const account = user.account;
    if (!account) return false;
    if (account.adminRole === "system_admin") return true;
    return (await this.dataScope.grantsFor(account.id, permissions)).length > 0;
  }

  // Whose attendance the user may edit: their permission's scope, else the departments they head.
  async scope(user: AuthenticatedUser, permissions: readonly string[]): Promise<ResolvedScope> {
    if (await this.holds(user, permissions)) return this.dataScope.resolve(user, permissions);
    const headed = await this.headedScope(user);
    if (!headed) throw new ForbiddenException("Required permission is missing");
    return headed;
  }

  async canEdit(user: AuthenticatedUser, permissions: readonly string[]) {
    return (await this.holds(user, permissions)) || Boolean(await this.headedScope(user));
  }
}

// Departments headed by `employeeId`, each with all its descendants.
export function headedTree(departments: Array<{ id: string; parentId: string | null; headId: string | null }>, employeeId: string) {
  const children = new Map<string, string[]>();
  for (const department of departments) {
    if (!department.parentId) continue;
    children.set(department.parentId, [...(children.get(department.parentId) ?? []), department.id]);
  }
  const result = new Set<string>();
  const stack = departments.filter((department) => department.headId === employeeId).map((department) => department.id);
  while (stack.length) {
    const id = stack.pop()!;
    if (result.has(id)) continue;
    result.add(id);
    stack.push(...(children.get(id) ?? []));
  }
  return [...result];
}

// The route's @RequireAnyPermission as usual; on a missing permission, a department head allowed by
// the policy passes too (the service then limits them to their departments).
@Injectable()
export class AttendanceEditGuard implements CanActivate {
  private readonly permissions: PermissionGuard;

  constructor(reflector: Reflector, prisma: PrismaService, private readonly access: AttendanceEditAccess) {
    this.permissions = new PermissionGuard(reflector, prisma);
  }

  async canActivate(context: ExecutionContext) {
    try {
      return await this.permissions.canActivate(context);
    } catch (error) {
      if (!(error instanceof ForbiddenException)) throw error;
      const user = context.switchToHttp().getRequest<RequestWithUser>().user;
      if (user && (await this.access.headedScope(user))) return true;
      throw error;
    }
  }
}
