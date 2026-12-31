import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { AttendanceService } from "./attendance.service";
import { requestWindowsOn } from "./personal-attendance-day";

const at = (value: string) => new Date(`${value}+07:00`);
const day = (date: string, times: Partial<Record<"checkIn" | "checkOut" | "scheduledStart" | "scheduledEnd", string>>) => ({
  workDate: new Date(`${date}T00:00:00Z`), checkIn: null, checkOut: null, scheduledStart: null, scheduledEnd: null,
  ...Object.fromEntries(Object.entries(times).map(([key, value]) => [key, at(value)]))
});

function setup(days: ReturnType<typeof day>[] = [], months = 0) {
  const prisma = {
    attendanceDay: { findMany: jest.fn().mockResolvedValue(days) },
    attendanceRawLog: { findMany: jest.fn().mockResolvedValue([]) },
    attendancePeriod: { findMany: jest.fn().mockResolvedValue([]) },
    request: { findMany: jest.fn().mockResolvedValue([]) }
  };
  const calculation = { getPolicy: jest.fn().mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", personalTimesheetMonths: months }) };
  return { prisma, service: new AttendanceService(prisma as never, calculation as never, {} as never) };
}
const me = (employeeId: string | null = "me") => ({ account: { id: "acc", employeeId } }) as never;
const window = (prisma: ReturnType<typeof setup>["prisma"]) => prisma.attendanceRawLog.findMany.mock.calls[0][0].where;

describe("AT-24 one day of my timesheet", () => {
  it("reads only my own punches and calendar requests, without private fields", async () => {
    const { prisma, service } = setup();
    prisma.attendanceRawLog.findMany.mockResolvedValue([
      { punchTime: at("2026-12-29T14:24:52"), source: "machine", deviceId: "SN1", device: { deviceName: "VP" }, clientDeviceName: null, locationName: null },
      { punchTime: at("2026-12-29T18:04:32"), source: "app", deviceId: null, device: null, clientDeviceName: "iPhone", locationName: "Kho" }
    ]);
    prisma.request.findMany.mockResolvedValue([
      { id: "r1", type: "absence", status: "approved", payload: { reason: "riêng tư", ranges: [{ date: "2026-12-29", fromTime: "08:00", toTime: "13:00" }] } },
      { id: "r2", type: "absence", status: "pending", payload: { ranges: [{ date: "2026-12-28", fromTime: "08:00", toTime: "09:00" }, { date: "2026-12-30", fromTime: "08:00", toTime: "09:00" }] } }
    ]);
    const result = await service.findMyDay(me(), "2026-12-29");
    expect(window(prisma)).toEqual({ employeeId: "me", punchTime: { gte: at("2026-12-29T00:00:00"), lt: at("2026-12-30T00:00:00") } });
    expect(prisma.request.findMany.mock.calls[0][0].where).toMatchObject({ requesterId: "me", status: { in: ["pending", "returned", "approved", "rejected"] } });
    expect(result.punches).toEqual([
      { time: "2026-12-29T07:24:52.000Z", source: "machine", device: "VP", location: null },
      { time: "2026-12-29T11:04:32.000Z", source: "app", device: "iPhone", location: "Kho" }
    ]);
    expect(result.requests).toEqual([{ id: "r1", type: "absence", status: "approved", windows: [{ from: "08:00", to: "13:00" }] }]);
  });

  it("keeps the punches of an overnight shift with the shift's date", async () => {
    const night = day("2026-12-28", { scheduledStart: "2026-12-28T22:00:00", scheduledEnd: "2026-12-29T06:00:00", checkOut: "2026-12-29T06:10:00" });
    const first = setup([night]);
    await first.service.findMyDay(me(), "2026-12-28");
    expect(window(first.prisma).punchTime.lt.getTime()).toBeGreaterThan(at("2026-12-29T06:10:00").getTime());
    const second = setup([night]);
    await second.service.findMyDay(me(), "2026-12-29");
    expect(window(second.prisma).punchTime.gte).toEqual(new Date(at("2026-12-29T06:10:00").getTime() + 1));
  });

  it("refuses an invalid date and a month outside the view limit, and is empty without a profile", async () => {
    const { prisma, service } = setup([], 1);
    await expect(service.findMyDay(me(), "2026-02-30")).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.findMyDay(me(), "2020-01-05")).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.findMyDay(me(null), "2026-12-29")).resolves.toEqual({ date: "2026-12-29", punches: [], requests: [] });
    expect(prisma.attendanceRawLog.findMany).not.toHaveBeenCalled();
  });

  it("reads the hours of every request shape", () => {
    const date = "2026-12-29";
    expect(requestWindowsOn({ date, checkIn: null, checkOut: "17:30" }, date)).toEqual([{ from: null, to: "17:30" }]);
    expect(requestWindowsOn({ days: [{ date, window: { start: 480, end: 720 } }] }, date)).toEqual([{ from: "08:00", to: "12:00" }]);
    expect(requestWindowsOn({ days: [{ date }] }, date)).toEqual([]);
    expect(requestWindowsOn({ days: ["2026-12-28", date] }, date)).toEqual([]);
    expect(requestWindowsOn({ date: "2026-12-01", entries: [{ date }] }, date)).toEqual([]);
    expect(requestWindowsOn({ ranges: [{ fromDate: "2026-12-28", toDate: "2026-12-30" }], days: [{ date: "2026-12-28" }] }, date)).toBeNull();
    expect(requestWindowsOn(null, date)).toEqual([]);
  });
});
