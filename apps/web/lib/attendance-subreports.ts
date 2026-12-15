import type { TimesheetCell } from "./timesheet-api";
import type { ScheduleGrid } from "./shift-format";

// A preview, not a payroll entitlement. Only calculated, employed days contribute.
export function mealPreview(cell: TimesheetCell, today: string, minMinutes: number): number | null {
  if (!cell.id || cell.employed === false || cell.date > today) return null;
  if (!Number.isFinite(minMinutes) || minMinutes <= 0) return null;
  return cell.workedMinutes >= minMinutes ? 1 : 0;
}

export function automaticScheduleRows(grid: ScheduleGrid) {
  return grid.employees.flatMap(person => person.days.flatMap(day => {
    const plan = day.plan;
    if (!plan?.autoAttendance || plan.kind !== "shifts" || !(day.shiftId || day.shiftIds?.length)) return [];
    return [{ employee: person, day, plan, shifts: (day.shiftIds?.length ? day.shiftIds : [day.shiftId]).flatMap(id => grid.shifts.filter(shift => shift.id === id)) }];
  }));
}

// The overtime report uses a numeric zero for an empty total. Other tabs
// retain the shift count, including the 0|0 pair on an absent day.
export function mealReportValue(
  mode: "shift" | "overtime" | "total",
  count: number,
  value: number | null,
) {
  if (mode === "overtime" && count === 0 && value === 0) return 0;
  return `${count}|${value === null ? "—" : value}`;
}
