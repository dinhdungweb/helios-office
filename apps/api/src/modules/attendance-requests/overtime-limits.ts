import { BadRequestException } from "@nestjs/common";
import type { Prisma, Request } from "@prisma/client";
import { addDays } from "../attendance/engine/zoned-time";
import { dbDate, resolveDay } from "./request-day";

export const overtimeLimitsKey = "requests.overtime_limits";
export const overtimePeriods = ["day", "week", "month", "year"] as const;
type Period = (typeof overtimePeriods)[number];
// What is left of each limit on one date.
export type OvertimeAllowance = Partial<Record<Period, number>>;
export const overtimeLimitColumns = ["year", "month", "week", "weekday", "dayOff"] as const;
// LV-38: minutes allowed for a department and the ones below it, or for everyone when departmentId is null.
export type OvertimeLimitRow = { departmentId: string | null } & Partial<Record<(typeof overtimeLimitColumns)[number], number>>;
// `countExtensions`: shift extension requests use up the allowance too. They are never refused because of it.
export type OvertimeLimits = { rows: OvertimeLimitRow[]; countExtensions: boolean };
export type OvertimeMinutes = { date: string; minutes: number };
type PeriodWindow = { period: Period; from: string; to: string; limit: number };
const periodNames: Record<Period, string> = { day: "ngày", week: "tuần", month: "tháng", year: "năm" };
const positive = (value: unknown) => typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;

export async function readOvertimeLimits(tx: Pick<Prisma.TransactionClient, "adminSetting">): Promise<OvertimeLimits> {
  const saved = (await tx.adminSetting.findUnique({ where: { key: overtimeLimitsKey }, select: { payload: true } }))?.payload as
    (OvertimeAllowance & { rows?: OvertimeLimitRow[]; countExtensions?: boolean }) | null | undefined;
  // LV-34 kept one limit for the whole company, the same on every kind of day.
  const rows = Array.isArray(saved?.rows) ? saved.rows : [{ departmentId: null, year: saved?.year, month: saved?.month, week: saved?.week, weekday: saved?.day, dayOff: saved?.day }];
  return {
    rows: rows.flatMap((row) => {
      const limits = Object.fromEntries(overtimeLimitColumns.flatMap((column) => positive(row[column]) ? [[column, row[column]]] : []));
      return Object.keys(limits).length ? [{ departmentId: row.departmentId ?? null, ...limits }] : [];
    }),
    countExtensions: saved?.countExtensions !== false
  };
}

// The row of the person's department, else of the nearest department above it, else the company's.
async function limitsFor(tx: Prisma.TransactionClient, employeeId: string, rows: OvertimeLimitRow[]) {
  if (rows.some(({ departmentId }) => departmentId)) {
    const [person, departments] = await Promise.all([
      tx.employee.findUnique({ where: { id: employeeId }, select: { departmentId: true } }),
      tx.department.findMany({ select: { id: true, parentId: true } })
    ]);
    const parents = new Map(departments.map(({ id, parentId }) => [id, parentId]));
    const seen = new Set<string>();
    for (let id = person?.departmentId ?? null; id && !seen.has(id); id = parents.get(id) ?? null) {
      seen.add(id);
      const row = rows.find(({ departmentId }) => departmentId === id);
      if (row) return row;
    }
  }
  return rows.find(({ departmentId }) => departmentId === null);
}

export function minutesOfOvertime(payload: Prisma.JsonValue): OvertimeMinutes[] {
  const data = payload as {
    windows?: Array<{ date: string; start: number; end: number }>;
    ranges?: OvertimeMinutes[];
    date?: string;
    minutes?: number;
  } | null;
  const minutes = data?.windows?.map(({ date, start, end }) => ({ date, minutes: end - start }))
    ?? data?.ranges ?? (data?.date && typeof data.minutes === "number" ? [{ date: data.date, minutes: data.minutes }] : []);
  return minutes.filter((item) => typeof item.date === "string" && Number.isFinite(item.minutes) && item.minutes > 0);
}

function windowsFor(dates: string[], limits: OvertimeAllowance, dayLimits?: Map<string, number | undefined>) {
  const windows = new Map<string, PeriodWindow>();
  for (const date of dates) {
    const day = dbDate(date);
    const monday = addDays(date, -((day.getUTCDay() + 6) % 7));
    const month = date.slice(0, 7);
    const endOfMonth = new Date(day);
    endOfMonth.setUTCMonth(endOfMonth.getUTCMonth() + 1, 0);
    const monthEnd = endOfMonth.toISOString().slice(0, 10);
    const bounds: Record<Period, [string, string]> = {
      day: [date, date], week: [monday, addDays(monday, 6)], month: [`${month}-01`, monthEnd], year: [`${date.slice(0, 4)}-01-01`, `${date.slice(0, 4)}-12-31`]
    };
    for (const period of overtimePeriods) {
      const limit = period === "day" && dayLimits ? dayLimits.get(date) : limits[period];
      if (!limit) continue;
      const [from, to] = bounds[period];
      windows.set(`${period}:${from}`, { period, from, to, limit });
    }
  }
  return [...windows.values()];
}

async function limitWindows(tx: Prisma.TransactionClient, employeeId: string, dates: string[], rows: OvertimeLimitRow[]) {
  const limits = rows.length ? await limitsFor(tx, employeeId, rows) : undefined;
  if (!limits) return [];
  const { weekday, dayOff } = limits;
  const dayLimits = new Map(await Promise.all(dates.map(async (date) => {
    if (weekday === dayOff) return [date, weekday] as const;
    // A day with a shift that is not a holiday, as the overtime request classifies it.
    const day = await resolveDay(tx, employeeId, date);
    const working = day.shift && (!day.holiday || day.holiday.type === "compensatory_workday");
    return [date, working ? weekday : dayOff] as const;
  })));
  return windowsFor(dates, limits, dayLimits);
}

function sumWithin(minutes: OvertimeMinutes[], window: PeriodWindow) {
  return minutes.reduce((sum, item) => item.date >= window.from && item.date <= window.to ? sum + item.minutes : sum, 0);
}

async function currentUsage(tx: Prisma.TransactionClient, employeeId: string, windows: PeriodWindow[], countExtensions: boolean, ignore?: string) {
  if (!windows.length) return [];
  const tracked = await tx.request.findMany({
    where: {
      requesterId: employeeId, type: { in: countExtensions ? ["overtime", "shift_extension"] : ["overtime"] }, status: { in: ["pending", "approved"] },
      ...(ignore ? { id: { not: ignore } } : {}),
      OR: windows.map(({ from, to }) => ({ fromDate: { lte: dbDate(to) }, toDate: { gte: dbDate(from) } }))
    },
    select: { payload: true }
  });
  return tracked.flatMap(({ payload }) => minutesOfOvertime(payload));
}

export async function remainingOvertime(tx: Prisma.TransactionClient, employeeId: string, date: string): Promise<OvertimeAllowance> {
  const { rows, countExtensions } = await readOvertimeLimits(tx);
  const windows = await limitWindows(tx, employeeId, [date], rows);
  const used = await currentUsage(tx, employeeId, windows, countExtensions);
  return Object.fromEntries(windows.map((window) => [window.period, Math.max(0, window.limit - sumWithin(used, window))]));
}

// Display the same pending/approved population used by quota checks, excluding
// the request being reviewed. No configured limit is needed to show actual use.
export async function overtimeReviewUsage(tx: Prisma.TransactionClient, request: Pick<Request,"id"|"requesterId"|"fromDate">) {
  const date = request.fromDate?.toISOString().slice(0,10);
  if (!date) return null;
  const windows = windowsFor([date],{month:1,year:1});
  const used = await currentUsage(tx,request.requesterId,windows,(await readOvertimeLimits(tx)).countExtensions,request.id);
  return {month:date.slice(0,7),monthHours:sumWithin(used,windows.find(window=>window.period === "month")!)/60,yearHours:sumWithin(used,windows.find(window=>window.period === "year")!)/60};
}

export async function assertOvertimeLimits(tx: Prisma.TransactionClient, employeeId: string, proposed: OvertimeMinutes[], requestId?: string, serialize = false) {
  const { rows, countExtensions } = await readOvertimeLimits(tx);
  if (!rows.length) return;
  // The approval engine runs this in the submit transaction. Serialize concurrent quota
  // checks for the same employee so the second submit sees the first pending request.
  if (serialize) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`overtime-limits:${employeeId}`}, 0))`;
  const windows = await limitWindows(tx, employeeId, [...new Set(proposed.map(({ date }) => date))], rows);
  const used = await currentUsage(tx, employeeId, windows, countExtensions, requestId);
  for (const window of windows) {
    const remaining = Math.max(0, window.limit - sumWithin(used, window));
    if (sumWithin(proposed, window) > remaining) {
      throw new BadRequestException(`Vượt hạn mức làm thêm theo ${periodNames[window.period]} (${window.from} đến ${window.to}). Còn ${remaining} phút.`);
    }
  }
}

export async function checkSubmittedOvertime(tx: Prisma.TransactionClient, request: Pick<Request, "id" | "requesterId" | "payload">) {
  await assertOvertimeLimits(tx, request.requesterId, minutesOfOvertime(request.payload), request.id, true);
}
