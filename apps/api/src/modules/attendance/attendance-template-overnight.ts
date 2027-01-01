import type { CalculationTrace } from "./calculation-data";
import type { TemplateValues } from "./attendance-template-formulas";
import { addDays } from "./engine/zoned-time";

// Trial 553, CA_C. Keep credited time, corrections and penalties on the
// original shift. REAL_* instead describes the physical calendar day.
export function applyOvernightSources(
  tables: CalculationTrace["tables"],
  unsplit: Set<TemplateValues>,
  custom: ReadonlyMap<string, unknown>
) {
  if (!unsplit.size) return;
  const dates = new Map(tables.DATES.map(row => [row.date, row.values]));
  const carried = new Map<string, number>();
  const hours = new Map<string, number>();
  const affected = new Set<string>();
  for (const { date, values: shift, extension } of tables.SHIFTS) {
    if (extension) continue;
    const day = dates.get(date);
    if (!day) continue;
    if (unsplit.has(shift)) {
      const edges = [shift.CHECKIN, shift.CHECKOUT].filter((s): s is string => typeof s === "string" && !!s);
      if (edges.length) {
        // A single punch marks presence even when the other edge is missing.
        // Keep first/last on both the shift date and the physical log date.
        if (Object.hasOwn(day, "CHECK_FIRST")) {
          const times = [...edges, day.CHECK_FIRST, day.CHECK_END].filter(Boolean).sort();
          day.CHECK_FIRST = times[0];
          day.CHECK_END = times[times.length - 1];
        }
        if (shift.NO_CHECKINOUT === 1) day.WORKDAY_ON = 1;
      }
      const beforeMidnight = shift.WORKHOUR_DAY;
      const total = shift.REAL_WORKHOUR;
      // The stored, gap-aware span stops at 23:59:59. Avoid inferring
      // intervals from first and last clocks, or changing manual credits.
      if (typeof beforeMidnight === "number" && typeof total === "number" && total > beforeMidnight
          && edges.length === 2 && String(shift.CHECKOUT).slice(0, 10) > date) {
        const next = addDays(date, 1);
        // Trial subtracts the four-decimal inputs (7.6667 − 1.8497 = 5.8170).
        const same = Number(beforeMidnight.toFixed(4));
        shift.REAL_WORKHOUR = same;
        shift.REAL_WORKMINUTE = Math.round(beforeMidnight * 60);
        affected.add(date);
        affected.add(next);
        carried.set(next, (carried.get(next) ?? 0) + Number(total.toFixed(4)) - same);
        if (typeof day.WORKDAY_ON_REAL === "number" && Number(shift.TOTAL_HOUR) > 0) {
          const share = beforeMidnight * Number(shift.TOTAL_WORKDAY) / Number(shift.TOTAL_HOUR);
          day.WORKDAY_ON_REAL = Math.max(0, day.WORKDAY_ON_REAL - Number(shift.WORK_UNITS) + share);
        }
      }
    }
    if (typeof shift.REAL_WORKHOUR === "number") hours.set(date, (hours.get(date) ?? 0) + shift.REAL_WORKHOUR);
  }
  // Keep the existing SUMIFS path for user-defined shift formulas. Never
  // create a day outside the report range or put the carry in a second shift.
  if (custom.has("SHIFTS!REAL_WORKHOUR")) return;
  for (const date of affected) {
    const day = dates.get(date);
    if (day) day.REAL_WORKHOUR = (hours.get(date) ?? 0) + (carried.get(date) ?? 0);
  }
}
