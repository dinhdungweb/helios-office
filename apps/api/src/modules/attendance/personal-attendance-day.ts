import type { PrismaService } from "../../common/prisma/prisma.service";
import { calendarRequestTypes } from "../approvals/engine/attendance-revision";
import { addDays, zonedInstant } from "./engine/zoned-time";

const HOUR = 3_600_000;
const dbDate = (date: string) => new Date(`${date}T00:00:00.000Z`);

export type RequestWindow = { from: string | null; to: string | null };

const time = (value: unknown) => typeof value === "string" && /^\d{2}:\d{2}$/.test(value) ? value : null;
const minuteLabel = (minute: unknown) => typeof minute === "number" && minute >= 0
  ? `${String(Math.floor(minute / 60) % 24).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}` : null;

// The hours a request asks for on one date. Null when it has dated lines and
// none is on that date, such as the days between two separate absences.
export function requestWindowsOn(payload: unknown, date: string): RequestWindow[] | null {
  const data = (payload ?? {}) as Record<string, unknown>;
  const lines = [data.ranges, data.days, data.entries]
    .filter(Array.isArray)
    .map(list => list.map(item => typeof item === "string" ? { date: item } : item as Record<string, unknown>).filter(item => typeof item?.date === "string"))
    .find(list => list.length) ?? (typeof data.date === "string" ? [data] : null);
  if (!lines) return [];
  const own = lines.filter(line => line.date === date);
  if (!own.length) return null;
  return own.flatMap(line => {
    const window = line.window as { start?: unknown; end?: unknown } | undefined;
    const from = time(line.fromTime) ?? time(line.checkIn) ?? minuteLabel(window?.start);
    const to = time(line.toTime) ?? time(line.checkOut) ?? minuteLabel(window?.end);
    return from || to ? [{ from, to }] : [];
  });
}

// AT-24: what one day of my own timesheet adds to its result: the punches that
// belong to it and my calendar requests on it. Notes, positions and photos stay out.
export async function loadPersonalDay(prisma: PrismaService, employeeId: string, date: string, timeZone: string) {
  const start = zonedInstant(date, 0, timeZone);
  const end = zonedInstant(date, 1440, timeZone);
  const days = await prisma.attendanceDay.findMany({
    where: { employeeId, workDate: { gte: dbDate(addDays(date, -1)), lte: dbDate(addDays(date, 1)) } },
    select: { workDate: true, checkIn: true, checkOut: true, scheduledStart: true, scheduledEnd: true }
  });
  const on = (value: string) => days.find(day => day.workDate.toISOString().slice(0, 10) === value);
  const day = on(date);
  // An overnight shift ends on the next date. Its last punches belong to the
  // shift, not to the date that they fall on.
  const lastOf = (item: typeof day) => Math.max(item?.checkOut?.getTime() ?? 0, item?.scheduledEnd?.getTime() ?? 0);
  let from = start;
  let to = end;
  const before = on(addDays(date, -1));
  if (lastOf(before) > start) from = lastOf(before) + 1;
  if (day?.scheduledEnd && day.scheduledEnd.getTime() > end) {
    const next = on(addDays(date, 1))?.scheduledStart?.getTime();
    const limit = lastOf(day) + 6 * HOUR;
    to = next ? Math.min(limit, Math.max(lastOf(day) + 1, (lastOf(day) + next) / 2)) : limit;
  }
  if (day?.checkIn) from = Math.min(from, day.checkIn.getTime());
  if (day?.checkOut) to = Math.max(to, day.checkOut.getTime() + 1);

  const [logs, requests] = await Promise.all([
    prisma.attendanceRawLog.findMany({
      where: { employeeId, punchTime: { gte: new Date(from), lt: new Date(to) } },
      select: { punchTime: true, source: true, deviceId: true, clientDeviceName: true, locationName: true, device: { select: { deviceName: true } } },
      orderBy: [{ punchTime: "asc" }, { id: "asc" }]
    }),
    prisma.request.findMany({
      where: {
        requesterId: employeeId, type: { in: calendarRequestTypes }, status: { in: ["pending", "returned", "approved", "rejected"] },
        fromDate: { lte: dbDate(date) }, toDate: { gte: dbDate(date) }
      },
      select: { id: true, type: true, status: true, payload: true },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }]
    })
  ]);
  return {
    date,
    punches: logs.map(log => ({
      time: log.punchTime.toISOString(),
      source: log.source,
      device: log.device?.deviceName || log.deviceId || log.clientDeviceName || null,
      location: log.locationName || null
    })),
    requests: requests.flatMap(({ id, type, status, payload }) => {
      const windows = requestWindowsOn(payload, date);
      return windows ? [{ id, type, status, windows }] : [];
    })
  };
}
