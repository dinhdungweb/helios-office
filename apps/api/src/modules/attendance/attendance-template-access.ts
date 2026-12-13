import {membershipKeys,viewerMembershipSelect} from "./attendance-template-viewer-groups";
import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { parseTemplateViewerRules, templateViewerDepartmentIds } from "./attendance-template-columns";

export function visibleAttendanceTemplates(user: AuthenticatedUser,hrAccess=false,customAccess=false,salaryAccess=false,groups:string[]=[]): Prisma.AttendanceTemplateWhereInput {
  if (user.account?.adminRole === "system_admin") return {};
  const visible={ OR: [{ createdById: user.account?.id ?? "" }, { viewerIds: { has: user.account?.employeeId ?? "" } }, ...(groups.length ? [{viewerIds:{hasSome:groups}}] : [])] };
  return {AND:[visible,...(hrAccess?[]:[{hrFilters:false}]),...(customAccess?[]:[{customFilters:false}]),...(!salaryAccess?[{accessRestrictions:{none:{kind:"salary"}}}]:[])]};
}

export async function attendanceTemplateViewerWhere(
  prisma: Pick<PrismaService, "employee">,
  user: AuthenticatedUser,
  template: { createdById: string; viewerRules: Prisma.JsonValue },
  departments: Parameters<typeof templateViewerDepartmentIds>[2]
): Promise<Prisma.EmployeeWhereInput> {
  if (user.account?.adminRole === "system_admin" || user.account?.id === template.createdById) return {};
  const rules = parseTemplateViewerRules(template.viewerRules);
  const rule = rules.find(({ employeeId }) => employeeId === user.account?.employeeId);
  // A direct rule takes precedence. Resolve group membership again for live
  // and locked rows. A transfer between the two reads must never grant all.
  if (!rule && rules.some(r => r.employeeId.startsWith("@"))) {
    const account = user.account;
    if (!account?.employeeId) return {id:{in:[]}};
    const person = await prisma.employee.findUnique({where:{id:account.employeeId}, select:viewerMembershipSelect});
    const memberships = membershipKeys(person,account.id);
    const matches = rules.filter(r => memberships.includes(r.employeeId));
    if (!person || !matches.length) return {id:{in:[]}};
    if (matches.some(r => r.mode === "all")) return {};
    const allowed = matches.flatMap(r => templateViewerDepartmentIds(person.departmentId,r.mode,departments) ?? []);
    return {departmentId:{in:[...new Set(allowed)]}};
  }
  if (!rule || rule.mode === "all") return {};
  const self = await prisma.employee.findUnique({ where: { id: rule.employeeId }, select: { departmentId: true } });
  return { departmentId: { in: self ? templateViewerDepartmentIds(self.departmentId, rule.mode, departments) ?? [] : [] } };
}
