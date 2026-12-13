import { BadRequestException } from "@nestjs/common";
import type { Prisma, Request } from "@prisma/client";
import { addDays } from "../attendance/engine/zoned-time";
import { dbDate } from "./request-day";

export const overtimeLimitsKey = "requests.overtime_limits";
export const overtimePeriods = ["day", "week", "month", "year"] as const;
type Period = (typeof overtimePeriods)[number];
export type OvertimeLimits = Partial<Record<Period, number>>;
export type OvertimeMinutes = { date: string; minutes: number };
type PeriodWindow = { period: Period; from: string; to: string; limit: number };
const periodNames: Record<Period, string> = { day: "ngày", week: "tuần", month: "tháng", year: "năm" };

export async function readOvertimeLimits(tx: Pick<Prisma.TransactionClient, "adminSetting">): Promise<OvertimeLimits> {
  const raw = (await tx.adminSetting.findUnique({ where: { key: overtimeLimitsKey }, select: { payload: true } }))?.payload as OvertimeLimits | undefined;
  return Object.fromEntries(overtimePeriods.flatMap((period) => {
    const value = raw?.[period];
    return typeof value === "number" && Number.isInteger(value) && value > 0 ? [[period, value]] : [];
  }));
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

function windowsFor(dates: string[], limits: OvertimeLimits) {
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
      const limit = limits[period];
      if (!limit) continue;
      const [from, to] = bounds[period];
      windows.set(`${period}:${from}`, { period, from, to, limit });
    }
  }
  return [...windows.values()];
}

function sumWithin(minutes: OvertimeMinutes[], window: PeriodWindow) {
  return minutes.reduce((sum, item) => item.date >= window.from && item.date <= window.to ? sum + item.minutes : sum, 0);
}

async function currentUsage(tx: Prisma.TransactionClient, employeeId: string, windows: PeriodWindow[], ignore?: string) {
  if (!windows.length) return [];
  const tracked = await tx.request.findMany({
    where: {
      requesterId: employeeId, type: { in: ["overtime", "shift_extension"] }, status: { in: ["pending", "approved"] },
      ...(ignore ? { id: { not: ignore } } : {}),
      OR: windows.map(({ from, to }) => ({ fromDate: { lte: dbDate(to) }, toDate: { gte: dbDate(from) } }))
    },
    select: { payload: true }
  });
  return tracked.flatMap(({ payload }) => minutesOfOvertime(payload));
}

export async function remainingOvertime(tx: Prisma.TransactionClient, employeeId: string, date: string): Promise<OvertimeLimits> {
  const windows = windowsFor([date], await readOvertimeLimits(tx));
  const used = await currentUsage(tx, employeeId, windows);
  return Object.fromEntries(windows.map((window) => [window.period, Math.max(0, window.limit - sumWithin(used, window))]));
}

// Display the same pending/approved population used by quota checks, excluding
// the request being reviewed. No configured limit is needed to show actual use.
export async function overtimeReviewUsage(tx: Prisma.TransactionClient, request: Pick<Request,"id"|"requesterId"|"fromDate">) {
  const date = request.fromDate?.toISOString().slice(0,10);
  if (!date) return null;
  const windows = windowsFor([date],{month:1,year:1});
  const used = await currentUsage(tx,request.requesterId,windows,request.id);
  return {month:date.slice(0,7),monthHours:sumWithin(used,windows.find(window=>window.period === "month")!)/60,yearHours:sumWithin(used,windows.find(window=>window.period === "year")!)/60};
}

export async function assertOvertimeLimits(tx: Prisma.TransactionClient, employeeId: string, proposed: OvertimeMinutes[], requestId?: string, serialize = false) {
  const limits = await readOvertimeLimits(tx);
  if (!Object.keys(limits).length) return;
  // The approval engine runs this in the submit transaction. Serialize concurrent quota
  // checks for the same employee so the second submit sees the first pending request.
  if (serialize) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`overtime-limits:${employeeId}`}, 0))`;
  const windows = windowsFor([...new Set(proposed.map(({ date }) => date))], limits);
  const used = await currentUsage(tx, employeeId, windows, requestId);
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
