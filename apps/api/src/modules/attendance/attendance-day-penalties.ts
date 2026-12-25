import { dailyFine, type DayPenaltyKey } from "./attendance-reports";
import { calculationLabels } from "./calculation-labels";

const keys: DayPenaltyKey[] = [
  "CAL_FINE_LATE", "CAL_FINE_SOON", "CAL_FINE_LEAVE_NOREASON", "CAL_FINE_NO_CHECKINOUT",
  "CAL_WORKDAY_LATE", "CAL_WORKDAY_SOON", "CAL_WORKDAY_LEAVE_NOREASON", "CAL_WORKDAY_NO_CHECKINOUT"
];

// Read only the penalty outputs of this employee/day, before filtering display
// columns. The same projection works on a frozen report without recalculating it.
export function dayPenalties(columns: Record<string, unknown> | null | undefined) {
  if (!columns) return undefined;
  const penalties = [];
  for (const key of keys) {
    if (!Object.hasOwn(columns, "DATES!" + key) && !Object.hasOwn(columns, "SHIFTS!" + key)) continue;
    const amount = dailyFine(columns, key);
    // No shift rows serialize to an empty string. A failed formula remains null.
    if (amount === null && !Object.hasOwn(columns, "DATES!" + key) && columns["SHIFTS!" + key] === "") continue;
    penalties.push({ key, label: calculationLabels.DATES[key], amount, unit: key.startsWith("CAL_FINE_") ? "₫" : "công" });
  }
  return penalties;
}
