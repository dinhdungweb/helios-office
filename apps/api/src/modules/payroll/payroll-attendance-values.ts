import { PayrollDecimal } from "./payroll-expression";

type Day = { workedMinutes?: number; overtimeMinutes: number; status?: string; holidayType?: string | null };

export function payrollAttendanceValues(days: Day[], requested: Set<string>): Record<string, string> {
  const values: Record<string, string> = {};
  if (requested.has("WORKDAY_ON")) values.WORKDAY_ON = String(days.filter(day => (day.workedMinutes ?? 0) > 0).length);
  const buckets: Record<string, number> = { CAL_HOUR_OVERTIME_SHIFTDAY: 0, CAL_HOUR_OVERTIME_LEAVEDAY: 0, CAL_HOUR_OVERTIME_HOLIDAY: 0 };
  for (const day of days) {
    const key = day.status === "holiday" || (day.holidayType && day.holidayType !== "compensatory_workday")
      ? "CAL_HOUR_OVERTIME_HOLIDAY" : day.status === "day_off" ? "CAL_HOUR_OVERTIME_LEAVEDAY" : "CAL_HOUR_OVERTIME_SHIFTDAY";
    buckets[key] += day.overtimeMinutes;
  }
  for (const [key, minutes] of Object.entries(buckets)) if (requested.has(key)) values[key] = new PayrollDecimal(minutes).dividedBy(60).toFixed();
  return values;
}
