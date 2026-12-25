import type { Prisma } from "@prisma/client";
import type { PrismaService } from "../../common/prisma/prisma.service";
import { localDate } from "./engine/zoned-time";

type Person = { id: string; startDate: Date; endDate: Date | null };
type Day = { employeeId: string; workDate: Date };
type Pending = { reason?: string; employeeIds: Prisma.JsonValue; from: Date; to: Date };
export const civil = (date: Date) => date.toISOString().slice(0, 10);

// Employment is stored as instants, AttendanceDay.workDate as a civil database date.
export function employmentWindow(person: Person, from: string, to: string, zone: string) {
  const start = localDate(person.startDate.getTime(), zone);
  const end = person.endDate ? localDate(person.endDate.getTime(), zone) : to;
  return { first: start > from ? start : from, last: end < to ? end : to };
}

export function coverage(people: Person[], days: Day[], from: string, last: string, zone: string) {
  const windows = new Map(people.map(person => {
    const range = employmentWindow(person, from, last, zone);
    const expected = Math.max(0, (Date.parse(range.last) - Date.parse(range.first)) / 86_400_000 + 1);
    return [person.id, { ...range, expected, computed: 0 }];
  }));
  // AttendanceDay is unique by (employeeId, workDate).
  for (const day of days) {
    const window = windows.get(day.employeeId);
    const date = civil(day.workDate);
    if (window && date >= window.first && date <= window.last) window.computed++;
  }
  return windows;
}

export function calculationProgress(expected: number, computed: number, pending: boolean) {
  const percent = expected ? Math.min(100, Math.floor((computed * 100) / expected)) : 100;
  return pending ? Math.min(percent, 99) : percent;
}

export function progressFor(windows: ReturnType<typeof coverage>, jobs: Pending[]) {
  let expected = 0, computed = 0;
  // The formulas for one employee can depend on every day of the period.
  // Count each pending employee once, even when HR edited several dates.
  const waiting = new Set<string>();
  for (const job of jobs) {
    if (job.reason !== "hand_punch" || !Array.isArray(job.employeeIds)) continue;
    for (const id of job.employeeIds) {
      if (typeof id !== "string") continue;
      const window = windows.get(id);
      if (window && window.first <= civil(job.to) && window.last >= civil(job.from)) waiting.add(id);
    }
  }
  for (const [id, window] of windows) {
    expected += window.expected;
    if (!waiting.has(id)) computed += window.computed;
  }
  const pending = jobs.some(job => {
    const from = civil(job.from), to = civil(job.to);
    const overlaps = (id: unknown) => {
      const window = typeof id === "string" && windows.get(id);
      return window && window.expected > 0 && window.first <= to && window.last >= from;
    };
    return Array.isArray(job.employeeIds) ? job.employeeIds.some(overlaps) : [...windows.keys()].some(overlaps);
  });
  return calculationProgress(expected, computed, pending);
}

export function pendingBoardJobs(db: PrismaService, from: string, last: string) {
  if (last < from) return Promise.resolve([]);
  return db.attendanceRecalcJob.findMany({
    where: { status: { in: ["queued", "running"] }, from: { lte: new Date(last) }, to: { gte: new Date(from) } },
    select: { employeeIds: true, from: true, to: true, reason: true }
  });
}

// Reuse the report rows when the whole filtered board fits on one page.
export async function boardProgress(
  db: PrismaService, where: Prisma.EmployeeWhereInput, from: string, to: string, today: string, zone: string,
  whole?: { people: Person[]; days: Day[] }, pending?: Pending[]
) {
  const last = to < today ? to : today;
  if (last < from) return 100;
  const [people, days, jobs] = await Promise.all([
    whole?.people ?? db.employee.findMany({ where, select: { id: true, startDate: true, endDate: true } }),
    whole?.days ?? db.attendanceDay.findMany({
      where: { employee: where, workDate: { gte: new Date(from), lte: new Date(last) } },
      select: { employeeId: true, workDate: true }
    }),
    pending ?? pendingBoardJobs(db, from, last)
  ]);
  return progressFor(coverage(people, days, from, last, zone), jobs);
}
