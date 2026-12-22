import { holidayApplies } from "../shifts/holiday-scope";
import { effectivePlanDay, planPersonSelect } from "../shifts/assignment-plan";
import { loadAssignmentPlans } from "../shifts/assignment-plan-loader";
import { Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { isoWeekday, localDate } from "../attendance/engine/zoned-time";
import { resolveDayShift } from "../shifts/shift-resolver";
import { requiredMinutesFor } from "../shifts/shift-rules";
import type { LeaveShiftLookup } from "./leave-rules";

type Client = Prisma.TransactionClient;

const dateKey = (date: Date) => date.toISOString().slice(0, 10);
const asDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

// The shift a person works on each date, as the attendance engine sees it (AT-07): their own
// assignment, else the department / company default on working days. Public holidays and company
// days off are free unless a shift was assigned on purpose.
@Injectable()
export class LeaveScheduleService {
  // AT-56: `holidayShifts` keeps the usual (administrative) shift on a holiday, so unpaid leave can
  // cover it when the policy says such leave replaces the holiday.
  async load(tx: Client, employeeId: string, from: string, to: string, options: { holidayShifts?: boolean } = {}): Promise<LeaveShiftLookup> {
    const [employee, assignments, holidays, policy, shifts] = await Promise.all([
      tx.employee.findUnique({ where: { id: employeeId }, select: { ...planPersonSelect, department: { select: { defaultShiftId: true } } } }),
      tx.shiftAssignment.findMany({ where: { employeeId, date: { gte: asDate(from), lte: asDate(to) } }, select: { date: true, shiftId: true, updatedAt: true } }),
      tx.holiday.findMany({ where: { date: { gte: asDate(from), lte: asDate(to) } } }),
      tx.attendancePolicy.findUnique({ where: { id: "default" } }),
      tx.shift.findMany()
    ]);
    if (!employee) return () => null;

    const plans = await loadAssignmentPlans(tx, from, to);
    const timeZone = policy?.timezone ?? "Asia/Ho_Chi_Minh";
    const startDate = localDate(employee.startDate.getTime(), timeZone);
    const endDate = employee.endDate ? localDate(employee.endDate.getTime(), timeZone) : null;
    const assignmentByDate = new Map(assignments.map((item) => [dateKey(item.date), item]));
    const holidayByDate = new Map(holidays.filter(item => holidayApplies(item, employee)).map((item) => [dateKey(item.date), item]));
    const shiftsById = new Map(shifts.map((shift) => [shift.id, shift]));

    // LV-40: why a date has no shift of its own. A holiday covered by unpaid leave is still a holiday.
    const freeReason = (date: string) => {
      if (date < startDate || (endDate && date > endDate)) return null;
      const assignment = assignmentByDate.get(date);
      const holiday = holidayByDate.get(date);
      const plan = effectivePlanDay(plans, employee, date, localDate(Date.now(), timeZone), assignment, timeZone);
      if (plan ? plan.shiftIds.length : assignment?.shiftId) return null;
      if (plan || assignment) return "day_off" as const;
      if (holiday && holiday.type !== "compensatory_workday") return "holiday" as const;
      const workingDay = (policy?.workWeekdays ?? [1, 2, 3, 4, 5]).includes(isoWeekday(date)) || Boolean(holiday);
      if (!workingDay) return "day_off" as const;
      return employee.department.defaultShiftId || policy?.defaultShiftId ? null : "unassigned" as const;
    };
    const shiftOn = (date: string) => {
      if (date < startDate || (endDate && date > endDate)) return null;
      const assignment = assignmentByDate.get(date);
      const holiday = holidayByDate.get(date);
      const plan = effectivePlanDay(plans, employee, date, localDate(Date.now(), timeZone), assignment, timeZone);
      if (!assignment && !plan && holiday && holiday.type !== "compensatory_workday" && !options.holidayShifts) return null;

      const resolved = resolveDayShift({
        date,
        assignment: plan ? { shiftId: plan.shiftIds[0] ?? null } : assignment ? { shiftId: assignment.shiftId } : undefined,
        departmentDefaultShiftId: employee.department.defaultShiftId,
        companyDefaultShiftId: policy?.defaultShiftId,
        workWeekdays: policy?.workWeekdays ?? [1, 2, 3, 4, 5],
        holiday
      });
      const shift = resolved.shiftId ? shiftsById.get(resolved.shiftId) : undefined;
      if (!shift) return null;
      const segments = (plan?.shiftIds ?? [shift.id]).flatMap(id => { const s = shiftsById.get(id); return s ? [{ startMinute: s.startMinute, endMinute: s.endMinute, breakStartMinute: s.breakStartMinute, breakEndMinute: s.breakEndMinute, requiredMinutes: requiredMinutesFor(s), workUnits: Number(s.workUnits), flexible: s.type === "flexible" }] : []; });
      if (segments.length > 1) return { ...segments[0], segments, requiredMinutes: segments.reduce((n,s) => n + s.requiredMinutes,0), workUnits: segments.reduce((n,s) => n + s.workUnits,0) };
      return {
        startMinute: shift.startMinute,
        endMinute: shift.endMinute,
        breakStartMinute: shift.breakStartMinute,
        breakEndMinute: shift.breakEndMinute,
        requiredMinutes: requiredMinutesFor(shift),
        workUnits: Number(shift.workUnits),
        flexible: shift.type === "flexible"
      };
    };
    return Object.assign(shiftOn, { freeReason });
  }
}
