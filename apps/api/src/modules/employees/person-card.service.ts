import { Injectable, NotFoundException } from "@nestjs/common";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { companyDay } from "../approvals/engine/company-day";
import { EMPLOYMENT_FACT_RELATIONS, employmentSnapshot } from "./employee-employment-facts";
import { employmentDate } from "./employee-employment-timeline";
import { EMPLOYEE_DIRECTORY_KEYS, EMPLOYEE_MANAGE_KEYS } from "./employee-permissions";

// HR-09: the card shown when the pointer rests on somebody's picture.
@Injectable()
export class PersonCardService {
  constructor(private readonly prisma: PrismaService, private readonly dataScope: DataScopeService) {}

  async get(user: AuthenticatedUser, accountId: string) {
    const account = await this.prisma.userAccount.findUnique({
      where: { id: accountId },
      select: {
        id: true, displayName: true,
        employee: {
          select: {
            id: true, code: true, title: true, avatarUrl: true, workEmail: true, startDate: true, status: true, ...EMPLOYMENT_FACT_RELATIONS,
            position: { select: { name: true } }, department: { select: { id: true, name: true, parentId: true } }
          }
        }
      }
    });
    if (!account) throw new NotFoundException("Người dùng không còn tồn tại.");
    const { employee } = account;
    const own = user.account?.id === account.id;
    const base = { name: account.displayName, own, avatarUrl: employee?.avatarUrl ?? null };
    if (!employee) return { ...base, status: null, title: null, code: null, department: null, email: null, profileId: null };

    const [visible, editable, department] = await Promise.all([
      this.covers(user, EMPLOYEE_DIRECTORY_KEYS, employee.id), this.covers(user, EMPLOYEE_MANAGE_KEYS, employee.id), this.departmentPath(employee.department)
    ]);
    const { status, label } = employmentSnapshot(employee, employmentDate(companyDay()));
    return {
      ...base,
      status: { value: status, label },
      title: employee.position?.name ?? (employee.title || null),
      code: employee.code,
      department,
      email: own || visible ? employee.workEmail : null,
      profileId: editable ? employee.id : null
    };
  }

  /** Whether the viewer holds one of the permissions for this employee. */
  private async covers(user: AuthenticatedUser, keys: readonly string[], employeeId: string) {
    const { account } = user;
    if (account?.adminRole === "system_admin") return true;
    // Without this check resolve() falls back to "self" for somebody who holds none of the keys.
    const held = keys.filter((key) => account?.effectivePermissionKeys.includes(key));
    if (!held.length) return false;
    const scope = await this.dataScope.resolve(user, held);
    return (await this.prisma.employee.count({ where: { AND: [{ id: employeeId }, this.dataScope.employeeWhere(scope)] } })) > 0;
  }

  /** "Branch › Department", as on 1Office; only the name for a department directly under no branch. */
  private async departmentPath(own: { id: string; name: string; parentId: string | null }) {
    const seen = new Set([own.id]);
    let parentId = own.parentId;
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId);
      const parent: { name: string; parentId: string | null; permissionStructure: string } | null = await this.prisma.department.findUnique({
        where: { id: parentId }, select: { name: true, parentId: true, permissionStructure: true }
      });
      if (!parent) break;
      if (parent.permissionStructure !== "department") return `${parent.name} › ${own.name}`;
      parentId = parent.parentId;
    }
    return own.name;
  }
}
