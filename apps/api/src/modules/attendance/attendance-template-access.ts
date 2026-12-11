import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { parseTemplateViewerRules, templateViewerDepartmentIds } from "./attendance-template-columns";

export function visibleAttendanceTemplates(user: AuthenticatedUser,hrAccess=false,customAccess=false,salaryAccess=false): Prisma.AttendanceTemplateWhereInput {
  if (user.account?.adminRole === "system_admin") return {};
  const visible={ OR: [{ createdById: user.account?.id ?? "" }, { viewerIds: { has: user.account?.employeeId ?? "" } }] };
  return {AND:[visible,...(hrAccess?[]:[{hrFilters:false}]),...(customAccess?[]:[{customFilters:false}]),...(!salaryAccess&&customAccess?[{accessRestrictions:{none:{kind:"salary"}}}]:[])]};
}

export async function attendanceTemplateViewerWhere(
  prisma: Pick<PrismaService, "employee">,
  user: AuthenticatedUser,
  template: { createdById: string; viewerRules: Prisma.JsonValue },
  departments: Parameters<typeof templateViewerDepartmentIds>[2]
): Promise<Prisma.EmployeeWhereInput> {
  if (user.account?.adminRole === "system_admin" || user.account?.id === template.createdById) return {};
  const rule = parseTemplateViewerRules(template.viewerRules).find(({ employeeId }) => employeeId === user.account?.employeeId);
  if (!rule || rule.mode === "all") return {};
  const self = await prisma.employee.findUnique({ where: { id: rule.employeeId }, select: { departmentId: true } });
  return { departmentId: { in: self ? templateViewerDepartmentIds(self.departmentId, rule.mode, departments) ?? [] : [] } };
}
