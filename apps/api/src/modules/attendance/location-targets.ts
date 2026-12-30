import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { Prisma } from "@prisma/client";
import { BadRequestException } from "@nestjs/common";
import type { PrismaService } from "../../common/prisma/prisma.service";

export type TargetFilter = { people: Prisma.EmployeeWhereInput; units?: string[] };

export async function locationTargetFilter(scopes: DataScopeService, user: AuthenticatedUser): Promise<TargetFilter> {
  const scope = await scopes.resolve(user, ["attendance.device.manage"]);
  return { people: scopes.employeeWhere(scope), units: scope.level === "company" ? undefined : scope.departmentIds };
}

export async function validateLocationTargets(
  db: PrismaService,
  employeeIds: string[] = [],
  departmentIds: string[] = [],
  scope?: TargetFilter
) {
  const employees = [...new Set(employeeIds ?? [])];
  const departments = [...new Set(departmentIds ?? [])];
  const [people, units] = await Promise.all([
    employees.length ? db.employee.count({ where: { AND: [{ id: { in: employees } }, scope?.people ?? {}] } }) : 0,
    departments.length
      ? db.department.count({ where: { AND: [{ id: { in: departments } }, scope?.units ? { id: { in: scope.units } } : {}] } })
      : 0
  ]);
  if (people !== employees.length || units !== departments.length)
    throw new BadRequestException("Nhân sự hoặc phòng ban đã chọn không còn tồn tại hoặc nằm ngoài phạm vi.");
  return { employeeIds: employees, departmentIds: departments };
}
