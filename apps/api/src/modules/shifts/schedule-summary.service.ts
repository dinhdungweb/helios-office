import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../common/prisma/prisma.service";
import { StandardWorkdayService } from "../attendance/standard-workdays.service";
import { templateStandardFor, validateTemplateStandards } from "../attendance/attendance-template-standards";
import { datesBetween, type ScheduleSource } from "./shift-resolver";
import { loadScheduleBalances } from "./schedule-balances";

@Injectable()
export class ScheduleSummaryService {
  constructor(private readonly prisma: PrismaService, private readonly standards: StandardWorkdayService) {}

  async load(from: string, to: string, employees: Array<{
    id: string; startDate: string | null; endDate: string | null; position: { id: string } | null; department: { id: string };
    days: { date: string; shiftIds: string[]; source: ScheduleSource; holiday?: { name: string } }[];
  }>, shifts: Array<{ id: string; workUnits: number; requiredMinutes: number }>, workWeekdays: number[], templateRules?: unknown) {
    const balances = await loadScheduleBalances(this.prisma, employees.map(({ id }) => id), from, to);
    const cycle = datesBetween(from, to);
    const months = [...new Set(cycle.map((date) => date.slice(0, 7)))];
    const standards = new Map(await Promise.all(months.map(async (month) => [month, await this.standards.resolverFor(month)] as const)));
    const rules = validateTemplateStandards(templateRules);
    const byId = new Map(shifts.map((shift) => [shift.id, shift]));
    return new Map(employees.map((employee) => {
      const days = employee.days.filter(({ date }) => (!employee.startDate || date >= employee.startDate) && (!employee.endDate || date <= employee.endDate));
      const shiftsForPeriod = days.flatMap(({ shiftIds }) => shiftIds.flatMap((id) => byId.get(id) ?? []));
      // Like Trial, "Công tổng" leaves out holidays and company days off; the standard units below still include them.
      const plannedShifts = days.flatMap(({ shiftIds, holiday }) => holiday ? [] : shiftIds.flatMap((id) => byId.get(id) ?? []));
      const units = plannedShifts.reduce((sum, shift) => sum + shift.workUnits, 0);
      const minutes = plannedShifts.reduce((sum, shift) => sum + shift.requiredMinutes, 0);
      const target = { departmentId: employee.department.id, positionId: employee.position?.id ?? null };
      const template = templateStandardFor(rules, target, cycle, workWeekdays, shiftsForPeriod.length);
      let standardUnits: number | null;
      if (template) standardUnits = template.units;
      else if (rules.length) standardUnits = days.reduce((sum, day) => sum + (day.source === "assignment" ? day.shiftIds.length : 0), 0);
      else standardUnits = months.reduce((sum, month) => {
        const monthlyDays = days.filter(({ date }) => date.startsWith(month));
        const monthlyShifts = monthlyDays.flatMap(({ shiftIds }) => shiftIds.flatMap((id) => byId.get(id) ?? []));
        const standard = standards.get(month)!(target, {
          units: monthlyShifts.reduce((n, shift) => n + shift.workUnits, 0),
          minutes: monthlyShifts.reduce((n, shift) => n + shift.requiredMinutes, 0)
        });
        return sum + standard.units;
      }, 0);
      return [employee.id, {
        ...balances.get(employee.id)!,
        workUnits: Math.round(units * 100) / 100, totalHours: Math.round(minutes / 60 * 100) / 100,
        standardUnits: standardUnits === null ? null : Math.round(standardUnits * 100) / 100,
        standardIssue: template?.issue ?? null
      }] as const;
    }));
  }
}
