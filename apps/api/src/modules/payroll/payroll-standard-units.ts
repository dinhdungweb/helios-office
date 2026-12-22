import { holidayApplies } from "../shifts/holiday-scope";
import { ConflictException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { monthChunks } from "../attendance/attendance-recalc.service";
import { pickRule, standardFor } from "../attendance/engine/standard-workdays";
import { localDate } from "../attendance/engine/zoned-time";
import { effectivePlanDay, planPersonSelect } from "../shifts/assignment-plan";
import { loadAssignmentPlans } from "../shifts/assignment-plan-loader";
import { datesBetween, resolveDayShift } from "../shifts/shift-resolver";
import { requiredMinutesFor } from "../shifts/shift-rules";
import { PayrollDecimal } from "./payroll-expression";

// The denominator is the full month's standard, including when employment or salary starts
// mid-month. Numerators are clipped to employment and salary segments by the source loader.
export async function payrollStandardUnits(tx: Prisma.TransactionClient, employeeId: string, from: string, to: string) {
  const [person, policy, rules, shifts] = await Promise.all([
    tx.employee.findUniqueOrThrow({ where: { id: employeeId }, select: { ...planPersonSelect, department: { select: { defaultShiftId: true } } } }),
    tx.attendancePolicy.findUniqueOrThrow({ where: { id: "default" }, include: { defaultShift: true } }),
    tx.standardWorkdayRule.findMany(), tx.shift.findMany()
  ]);
  const byId = new Map(shifts.map(shift => [shift.id, shift]));
  const hoursPerUnit = policy.defaultShift && Number(policy.defaultShift.workUnits) > 0
    ? requiredMinutesFor(policy.defaultShift) / 60 / Number(policy.defaultShift.workUnits) : 8;
  let total = new PayrollDecimal(0);
  for (const chunk of monthChunks(from, to)) {
    const month = chunk.from.slice(0, 7);
    const first = `${month}-01`;
    const end = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).toISOString().slice(0, 10);
    const range = { gte: new Date(first), lte: new Date(end) };
    const [plans, assignments, holidays] = await Promise.all([
      loadAssignmentPlans(tx, first, end),
      tx.shiftAssignment.findMany({ where: { employeeId, date: range } }),
      tx.holiday.findMany({ where: { date: range } })
    ]);
    const assigned = new Map(assignments.map(row => [row.date.toISOString().slice(0, 10), row]));
    const holiday = new Map(holidays.filter(row=>holidayApplies(row,person)).map(row => [row.date.toISOString().slice(0, 10), row]));
    let units = 0, minutes = 0;
    for (const date of datesBetween(first, end)) {
      const assignment = assigned.get(date);
      const plan = effectivePlanDay(plans, person, date, localDate(Date.now(), policy.timezone), assignment, policy.timezone);
      const dayHoliday = holiday.get(date);
      const resolved = resolveDayShift({ date, assignment: plan ? { shiftId: plan.shiftIds[0] ?? null } : assignment,
        departmentDefaultShiftId: person.department.defaultShiftId, companyDefaultShiftId: policy.defaultShiftId,
        workWeekdays: policy.workWeekdays, holiday: dayHoliday });
      if (!resolved.shiftId || (dayHoliday && dayHoliday.type !== "compensatory_workday")) continue;
      for (const shiftId of plan?.shiftIds ?? [resolved.shiftId]) {
        const shift = byId.get(shiftId);
        if (!shift) throw new ConflictException("Ca làm việc của nguồn tính lương không còn tồn tại.");
        units += Number(shift.workUnits); minutes += requiredMinutesFor(shift);
      }
    }
    const normalized = rules.map(rule => ({ ...rule, fixedUnits: rule.fixedUnits === null ? null : Number(rule.fixedUnits), adjustUnits: Number(rule.adjustUnits) }));
    total = total.plus(standardFor(pickRule(normalized, person, month), month, { units, minutes }, hoursPerUnit).units);
  }
  if (!total.isPositive()) throw new ConflictException("Công chuẩn phải lớn hơn 0 trước khi tính lương.");
  return total.toFixed();
}
