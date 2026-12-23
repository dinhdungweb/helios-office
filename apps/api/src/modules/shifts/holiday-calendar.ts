import type { Holiday, Prisma } from "@prisma/client";
import { holidayApplies } from "./holiday-scope";
import { zonedInstant } from "../attendance/engine/zoned-time";
type Who = Parameters<typeof holidayApplies>[1];
const iso = (date: Date) => date.toISOString().slice(0, 10);

// Expand only the requested window. A leap day is never moved to March 1.
export function expandCalendar(rows: Holiday[], from: string, to: string) {
  return rows
    .flatMap((row) => {
      const date = iso(row.date);
      if (!row.annual) return date >= from && date <= to ? [row] : [];
      const result: Holiday[] = [];
      for (let year = Math.max(+from.slice(0, 4), +date.slice(0, 4)); year <= +to.slice(0, 4); year++) {
        const key = year + date.slice(4);
        const day = new Date(key);
        if (key >= from && key <= to && iso(day) === key) result.push({ ...row, date: day });
      }
      return result;
    })
    .sort(
      (a, b) =>
        a.date.getTime() - b.date.getTime() || priority(a) - priority(b) || String(a.id).localeCompare(String(b.id)),
    );
}
// For a matching employee, a targeted date overrides a company day. An explicit
// date overrides an annual occurrence with the same specificity.
function priority(row: Holiday) {
  return (
    [row.departmentIds, row.positionIds, row.jobTitleIds].filter((ids) => ids?.length).length * 2 +
    (row.annual ? 0 : 1)
  );
}
export async function calendarRows(
  db: Pick<Prisma.TransactionClient, "holiday">,
  start: Date | string,
  end: Date | string,
) {
  const from = typeof start === "string" ? start : iso(start),
    to = typeof end === "string" ? end : iso(end);
  const rows = await db.holiday.findMany({
    where: { date: { lte: new Date(to) }, OR: [{ date: { gte: new Date(from) } }, { annual: true }] },
  });
  return expandCalendar(rows, from, to);
}
export function fullDays(rows: Holiday[], person?: Who) {
  const matching = rows.filter(day => day.startMinute == null && holidayApplies(day, person));
  // Trial 132–134: for overlapping full-day events the earliest created
  // matching event sets the credit, regardless of scope specificity.
  // Preserve the normal calendar order for public holidays and make-up days.
  const earliest = new Map<number, Holiday>();
  for (const day of matching) {
    if (day.type !== "company_off" || day.annual || day.exceptional) continue;
    const key = day.date.getTime();
    const prior = earliest.get(key);
    if (!prior || day.createdAt < prior.createdAt ||
        (+day.createdAt === +prior.createdAt && day.id < prior.id)) earliest.set(key, day);
  }
  return matching.filter(day => day.type !== "company_off" || day.annual || day.exceptional ||
    earliest.get(day.date.getTime()) === day);
}
export function dayMap(rows: Holiday[], person?: Who) {
  return new Map(fullDays(rows, person).map((day) => [iso(day.date), day]));
}
export function partialWindows(rows: Holiday[], person: Who, zone: string) {
  return rows.flatMap((day) => {
    if (day.startMinute == null || day.endMinute == null || !holidayApplies(day, person)) return [];
    const date = iso(day.date);
    return [
      {
        date,
        start: new Date(zonedInstant(date, day.startMinute, zone)),
        end: new Date(zonedInstant(date, day.endMinute, zone)),
        counted: day.paid,
        sourceKind: "holiday" as const,
      },
    ];
  });
}
