import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { parseTemplateViewerRules, templateViewerDepartmentIds, type TemplateDepartment } from "./attendance-template-columns";
import { membershipKeys, viewerMembershipSelect } from "./attendance-template-viewer-groups";

// Trial 559: the same administrator sees two people on the management board
// and none through a department share. A share can only narrow the HR scope.
export async function sharedBoardScope(
  prisma: Pick<PrismaService, "employee">, user: AuthenticatedUser,
  template: { active: boolean; viewerIds: string[]; viewerRules: Prisma.JsonValue },
  departments: TemplateDepartment[]
): Promise<Prisma.EmployeeWhereInput> {
  const deny = { id: { in: [] as string[] } };
  const account = user.account;
  if (!template.active || !account?.employeeId || account.accountStatus !== "active") return deny;
  const person = await prisma.employee.findUnique({ where: { id: account.employeeId }, select: viewerMembershipSelect });
  const groups = membershipKeys(person, account.id);
  if (!person || !groups.length) return deny;
  const rules = parseTemplateViewerRules(template.viewerRules);
  const direct = template.viewerIds.includes(account.employeeId);
  // Historical direct shares predate the per-viewer scope column.
  if (direct && Array.isArray(template.viewerRules) && !template.viewerRules.length) return {};
  const matches = rules.filter(rule => direct
    ? rule.employeeId === account.employeeId
    : groups.includes(rule.employeeId) && template.viewerIds.includes(rule.employeeId));
  if (!matches.length) return deny;
  if (matches.some(rule => rule.mode === "all")) return {};
  const ids = matches.flatMap(rule => templateViewerDepartmentIds(person.departmentId, rule.mode, departments) ?? []);
  return { departmentId: { in: [...new Set(ids)] } };
}
