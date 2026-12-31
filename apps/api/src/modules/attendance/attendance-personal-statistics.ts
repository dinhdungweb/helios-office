import type { TemplateValues } from "./attendance-template-formulas";
import { calculationLabels } from "./calculation-labels";

// The fixed list of "Thống kê" on the personal timesheet, in the order of 1Office. Every template
// shows all of it, whatever its formulas; the "Bảng công cá nhân" setting only affects own columns.
export const PERSONAL_STATISTIC_KEYS = [
  "CAL_WORKDAY", "CAL_WORKHOUR", "NUMBER_WORKDAY", "LATE", "SOON", "LATE_MINUTE", "SOON_MINUTE", "LEAVE_NOREASON",
  "NO_CHECKINOUT", "CAL_WORKHOUR_NIGHT", "CAL_WORKHOUR_LIGHT", "CAL_WORKDAY_OVERTIME", "CAL_WORKHOUR_OVERTIME",
  "CAL_MEALDAY_OVERTIME", "CAL_MEALDAY_SHIFT", "CAL_MEALDAY",
  "CAL_FINE_LATE", "CAL_FINE_SOON", "CAL_FINE_LEAVE_NOREASON", "CAL_FINE_NO_CHECKINOUT", "CAL_FINE",
  "CAL_WORKDAY_LATE", "CAL_WORKDAY_SOON", "CAL_WORKDAY_LEAVE_NOREASON", "CAL_WORKDAY_NO_CHECKINOUT",
  "WORKDAY_SHIFT", "WORKDAY_HOLIDAY", "WORKDAY_MISSION", "CAL_WORKHOUR_OVERTIME_NIGHT",
  "CAL_HOUR_OVERTIME_HOLIDAY", "CAL_HOUR_OVERTIME_LEAVEDAY", "CAL_HOUR_OVERTIME_SHIFTDAY",
  "OVERTIME_NORMAL_LIGHT", "OVERTIME_NORMAL_NIGHT", "OVERTIME_DAYOFF_LIGHT", "OVERTIME_DAYOFF_NIGHT",
  "OVERTIME_HOLIDAY_LIGHT", "OVERTIME_HOLIDAY_NIGHT", "LEAVE_P"
] as const;
export type PersonalStatisticKey = typeof PERSONAL_STATISTIC_KEYS[number];
export type PersonalStatistics = Record<PersonalStatisticKey, number | null>;

const standard: ReadonlySet<string> = new Set(PERSONAL_STATISTIC_KEYS);
export const isPersonalStatistic = (scope: string, key: string) => scope === "MONTH" && standard.has(key);

export function personalStatistics(figure: (key: string) => number | null): PersonalStatistics {
  return Object.fromEntries(PERSONAL_STATISTIC_KEYS.map(key => [key, figure(key)])) as PersonalStatistics;
}

// Rows split within the month add up, except the standard of the whole cycle.
export function personalStatisticRows(rows: readonly { statistics?: TemplateValues | null }[]) {
  // Periods closed before this list existed keep only their own columns.
  if (!rows.length || rows.some(row => !row.statistics)) return [];
  return PERSONAL_STATISTIC_KEYS.map(key => {
    const values = rows.map(row => row.statistics![key]);
    const known = values.every((value): value is number => typeof value === "number");
    const value = !known ? null
      : key === "NUMBER_WORKDAY" ? new Set(values).size === 1 ? values[0] : null
      : Math.round(values.reduce((sum, item) => sum + item, 0) * 1e6) / 1e6;
    return { key, label: calculationLabels.MONTH[key], value, unit: key.startsWith("CAL_FINE") ? "₫" as const : null };
  });
}
