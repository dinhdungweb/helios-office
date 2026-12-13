import type { Prisma } from "@prisma/client";

type AutoSource = Pick<Prisma.TransactionClient, "automaticAttendanceRule">;
type Interval = { employeeId: string; startDate: Date | null; endDate: Date | null };

export async function templateAutomaticRules(client: AutoSource, ids: string[], from: string, to: string) {
  if (!ids.length) return [];
  return client.automaticAttendanceRule.findMany({
    where: {
      employeeId: { in: ids },
      AND: [
        { OR: [{ startDate: null }, { startDate: { lte: new Date(to) } }] },
        { OR: [{ endDate: null }, { endDate: { gte: new Date(from) } }] }
      ]
    },
    select: { employeeId: true, startDate: true, endDate: true },
    orderBy: { id: "asc" }
  });
}

// Trial 560: FULL_CHECKINOUT is a period flag. Consecutive rules can
// jointly cover the period. A single exempt day does not exempt the month.
export function fullyAutomaticPeople(rules: Interval[], from: string, to: string) {
  const start = Date.parse(from), end = Date.parse(to);
  const through = new Map<string, number>();
  const full = new Set<string>();
  const day = 86400000; // Prisma @db.Date values are UTC calendar midnights.
  for (const rule of [...rules].sort((a,b) => (a.startDate?.getTime() ?? start) - (b.startDate?.getTime() ?? start))) {
    const previous = through.get(rule.employeeId) ?? start - day;
    if ((rule.startDate?.getTime() ?? start) > previous + day) continue;
    const last = Math.max(previous, rule.endDate?.getTime() ?? end);
    through.set(rule.employeeId, last);
    if (last >= end) full.add(rule.employeeId);
  }
  return full;
}
