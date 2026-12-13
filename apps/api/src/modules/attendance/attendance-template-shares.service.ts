import { BadRequestException, Injectable } from "@nestjs/common";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PiiCipherService } from "../../common/pii/pii-cipher.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import { canReadEmployeeCustomFields } from "../employee-fields/employee-field-access";
import { readEmployeeFilterCriteria } from "../employee-fields/employee-filter-criteria";
import { canReadSalaryFieldFilters } from "../employee-fields/employee-salary-filter-access";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import { visibleAttendanceTemplates } from "./attendance-template-access";
import { validTemplateFilter } from "./attendance-template-filters";
import { canReadTemplateHrFilters, usesTemplateHrFilters } from "./attendance-template-hr-filters";
import { attendanceTemplateBounds } from "./attendance-template-rules";
import { membershipKeys, viewerMembershipSelect } from "./attendance-template-viewer-groups";
import { localDate } from "./engine/zoned-time";
import { personalMonthViewable } from "./personal-timesheet-access";

// Only explicit inclusion criteria describe applicable units. Negative filters
// must never be displayed as a grant to the excluded department or position.
function appliedIds(groups: unknown, field: "department" | "position", legacy: string[]): string[] {
  if (!Array.isArray(groups) || !groups.length) return legacy;
  const ids = new Set<string>();
  for (const group of groups) {
    if (!Array.isArray(group?.conditions)) continue;
    for (const condition of group.conditions) {
      if (condition?.field === field && condition.operator === "in" && validTemplateFilter(condition)) {
        for (const id of condition.ids) ids.add(id);
      }
    }
  }
  return [...ids];
}

@Injectable()
export class AttendanceTemplateSharesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopes: DataScopeService,
    private readonly calculation: AttendanceCalculationService,
    private readonly pii: PiiCipherService
  ) {}

  async list(user: AuthenticatedUser, month: string) {
    const account = user.account;
    if (!account?.employeeId || account.accountStatus !== "active") return { items: [] };
    const person = await this.prisma.employee.findUnique({
      where: { id: account.employeeId }, select: viewerMembershipSelect
    });
    const groups = membershipKeys(person, account.id);
    if (!groups.length) return { items: [] };
    const [hr, custom, salary, policy] = await Promise.all([
      canReadTemplateHrFilters(this.scopes, user), canReadEmployeeCustomFields(this.scopes, user),
      canReadSalaryFieldFilters(this.scopes, user), this.calculation.getPolicy()
    ]);
    const currentMonth = localDate(Date.now(), policy.timezone).slice(0, 7);
    const templates = await this.prisma.attendanceTemplate.findMany({
      where: { AND: [
        // Authorship and system administration alone do not constitute a share.
        { active: true, viewerIds: { hasSome: [account.employeeId, ...groups] } },
        visibleAttendanceTemplates(user, hr, custom, salary, groups)
      ] },
      select: {
        id: true, name: true, fromDay: true, toDay: true, endNextMonth: true,
        effectiveFrom: true, effectiveTo: true, subjectMode: true, criteriaGroups: true,
        departmentIds: true, positionIds: true, periods: { where: { month }, select: { lockedAt: true } }
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }]
    });
    const applicable = templates.flatMap(template => {
      const locked = Boolean(template.periods[0]?.lockedAt);
      if (!personalMonthViewable(month, currentMonth, policy.personalTimesheetMonths, locked)) return [];
      let bounds;
      try {
        bounds = attendanceTemplateBounds(month, template);
      } catch (error) {
        if (error instanceof BadRequestException) return [];
        throw error;
      }
      const criteria = template.subjectMode === "criteria";
      const filters = criteria ? readEmployeeFilterCriteria(template.criteriaGroups, this.pii) : [];
      if (!hr && usesTemplateHrFilters(filters)) return [];
      return [{
        id: template.id, name: template.name, ...bounds, locked,
        departmentIds: criteria ? appliedIds(filters, "department", template.departmentIds) : [],
        positionIds: criteria ? appliedIds(filters, "position", template.positionIds) : []
      }];
    });
    const select = { id: true, name: true };
    const [departments, positions] = await Promise.all([
      this.prisma.department.findMany({ where: { id: { in: applicable.flatMap(t => t.departmentIds) } }, select }),
      this.prisma.jobPosition.findMany({ where: { id: { in: applicable.flatMap(t => t.positionIds) } }, select })
    ]);
    return { items: applicable.map(({ departmentIds, positionIds, ...row }) => ({
      ...row,
      departments: departments.filter(d => departmentIds.includes(d.id)).map(d => d.name),
      positions: positions.filter(p => positionIds.includes(p.id)).map(p => p.name)
    })) };
  }
}
