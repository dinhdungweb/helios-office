import { BadRequestException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { AuthenticatedUser } from "../auth/auth.types";
import { AttendanceService } from "./attendance.service";

const user = (employeeId: string | null = "emp-1"): AuthenticatedUser => ({
  sub: "kc-1",
  roles: [],
  claims: {},
  account: { id: "acc-1", email: "a@helios.test", displayName: "A", employeeId, adminRole: "user", accountStatus: "active", effectivePermissionKeys: [] }
});

const storedDay = {
  id: "d1",
  employeeId: "emp-1",
  workDate: new Date("2026-10-19T00:00:00.000Z"),
  status: "late",
  lateMinutes: 10,
  workUnits: new Prisma.Decimal("0.98"),
  paidLeaveUnits: new Prisma.Decimal(0),
  policySnapshot: { lateGraceMinutes: 0 },
  employee: { id: "emp-1", code: "SRG-024", fullName: "A", department: { id: "d1", name: "HCNS" } },
  shift: { id: "hc", code: "HC", name: "Hành chính", color: null, startMinute: 480, endMinute: 1020, requiredMinutes: 480, workUnits: new Prisma.Decimal(1) }
};

function setup() {
  const prisma = {
    attendanceDay: {
      findMany: jest.fn().mockResolvedValue([storedDay]),
      count: jest.fn().mockResolvedValue(41),
      groupBy: jest.fn().mockResolvedValue([
        { status: "on_time", _count: { _all: 30 } },
        { status: "late", _count: { _all: 4 } },
        { status: "late_and_early", _count: { _all: 1 } },
        { status: "missing_checkout", _count: { _all: 2 } },
        { status: "absent", _count: { _all: 3 } },
        { status: "day_off", _count: { _all: 12 } }
      ])
    },
    attendanceAdjustment: { findMany: jest.fn().mockResolvedValue([]) },
    request: { findMany: jest.fn().mockResolvedValue([]) },
    leaveType: { findMany: jest.fn().mockResolvedValue([]) },
    attendanceRawLog: { count: jest.fn().mockResolvedValue(120) },
    attendanceSyncError: { count: jest.fn().mockResolvedValue(2) },
    attendanceDevice: { count: jest.fn().mockResolvedValue(1) }
  };
  const calculation = { timezone: jest.fn().mockResolvedValue("Asia/Ho_Chi_Minh"), getPolicy: jest.fn().mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", personalTimesheetMonths: 0 }) };
  const dataScope = {
    resolve: jest.fn().mockResolvedValue({ level: "department", departmentIds: ["d1"], employeeIds: [] }),
    employeeWhere: jest.fn().mockReturnValue({ departmentId: { in: ["d1"] } })
  };
  const service = new AttendanceService(prisma as never, calculation as never, dataScope as never);
  return { service, prisma, dataScope };
}

describe("AttendanceService reads (AT-02, AT-03)", () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date("2026-10-22T10:00:00+07:00") }));
  afterEach(() => jest.useRealTimers());

  it("lists calculated days in the caller's scope, paginated, without the rule snapshot", async () => {
    const { service, prisma } = setup();

    const page = await service.findDays(user(), { departmentId: "d1", status: "late", page: 2, limit: 20 });

    const args = prisma.attendanceDay.findMany.mock.calls[0][0];
    expect(args.where).toMatchObject({
      workDate: { gte: new Date("2026-09-22T00:00:00.000Z"), lte: new Date("2026-10-22T00:00:00.000Z") },
      status: "late",
      employee: { AND: [{ departmentId: { in: ["d1"] } }, { departmentId: "d1" }, {}] }
    });
    expect(args).toMatchObject({ skip: 20, take: 20, orderBy: [{ workDate: "desc" }, { employee: { code: "asc" } }] });
    expect(page).toMatchObject({ total: 41, page: 2, limit: 20, pageCount: 3 });
    expect(page.items[0]).toMatchObject({ workDate: "2026-10-19", workUnits: 0.98, lateMinutes: 10, shift: { code: "HC" } });
    expect(page.items[0]).not.toHaveProperty("policySnapshot");
  });

  it("returns my days for the current month by default and limits the range", async () => {
    const { service, prisma } = setup();

    await service.findMyDays(user(), {});
    expect(prisma.attendanceDay.findMany.mock.calls[0][0].where).toEqual({
      employeeId: "emp-1",
      workDate: { gte: new Date("2026-10-01T00:00:00.000Z"), lte: new Date("2026-10-22T00:00:00.000Z") }
    });
    await expect(service.findMyDays(user(), { from: "2026-01-01", to: "2026-06-30" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.findMyDays(user(null), {})).resolves.toEqual([]);
  });

  it("adds approved leave display metadata to my day without exposing the request payload", async () => {
    const { service, prisma } = setup();
    prisma.attendanceAdjustment.findMany.mockResolvedValue([{ workDate: storedDay.workDate, workUnits: 1, paid: true, sourceRequestId: "r1" }]);
    prisma.request.findMany.mockResolvedValue([{ id: "r1", subType: "online", payload: { leaveTypeName: "Xin làm online", reason: "private" } }]);
    const [day] = await service.findMyDays(user(), {});
    expect(day.leave).toEqual([{ code: "online", name: "Xin làm online", paid: true, units: 1, symbol: "ONL" }]);
    expect(day.shift).toMatchObject({ requiredMinutes: 480, workUnits: 1 });
    expect(day).not.toHaveProperty("payload");
  });

  it("shows an approved unscheduled leave marker only for its own dates without returning private fields", async () => {
    const { service, prisma } = setup();
    prisma.attendanceDay.findMany.mockResolvedValue([{ ...storedDay, status: "day_off", shift: null }]);
    prisma.request.findMany.mockResolvedValue([{ payload: {
      leaveTypeCode: "annual", leaveTypeName: "Nghỉ phép", paid: true, reason: "private",
      days: [{ date: "2026-10-19", units: 0, minutes: 0 }]
    } }]);
    const [day] = await service.findMyDays(user(), { from: "2026-10-19", to: "2026-10-19" });
    expect(prisma.request.findMany).toHaveBeenCalledWith({
      where: { requesterId: "emp-1", type: "leave", status: "approved", quantity: 0, fromDate: { lte: storedDay.workDate }, toDate: { gte: storedDay.workDate } },
      select: { payload: true }
    });
    expect(day.leave).toEqual([{ code: "annual", name: "Nghỉ phép", paid: true, units: 0, symbol: "XN" }]);
    expect(day.paidLeaveUnits).toBe(0);
  });

  it("shows only the active adjustments of my approved calendar requests, once per type", async () => {
    const { service, prisma } = setup();
    prisma.attendanceAdjustment.findMany.mockImplementation(async ({ where }) => where.type === "leave" ? [] :
      ["r1", "r1", "r2", "not-approved"].map(sourceRequestId => ({ sourceRequestId, workDate: storedDay.workDate })));
    prisma.request.findMany.mockResolvedValue([{ id: "r1", type: "shift_extension" }, { id: "r2", type: "overtime" }]);
    const [day] = await service.findMyDays(user(), {});
    expect(prisma.attendanceAdjustment.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ employeeId: "emp-1", revokedAt: null, type: { notIn: ["manual", "leave"] } })
    }));
    expect(prisma.request.findMany).toHaveBeenCalledWith({
      where: { requesterId: "emp-1", status: "approved", id: { in: ["r1", "r2", "not-approved"] } },
      select: { id: true, type: true }
    });
    expect(day.approvedRequestTypes).toEqual(["overtime", "shift_extension"]);
    expect(day).not.toHaveProperty("sourceRequestId");
  });

  it("keeps an approved interval separate from punches and omits a misleading span for split requests", async () => {
    const { service, prisma } = setup();
    const range = { sourceRequestId: "r", workDate: storedDay.workDate, checkIn: new Date("2026-10-19T01:00Z"), checkOut: new Date("2026-10-19T02:00Z") };
    const ranges = [range];
    prisma.attendanceAdjustment.findMany.mockImplementation(async ({ where }) => where.type === "leave" ? [] : ranges);
    prisma.request.findMany.mockResolvedValue([{ id: "r", type: "absence" }]);
    const [day] = await service.findMyDays(user(), {});
    expect(day.approvedRequestRange).toEqual({ from: range.checkIn.toISOString(), to: range.checkOut.toISOString() });
    expect(day.checkIn).toBeFalsy();
    ranges.push({ ...range, checkIn: new Date("2026-10-19T07:00Z"), checkOut: new Date("2026-10-19T08:00Z") });
    const [split] = await service.findMyDays(user(), {});
    expect(split.approvedRequestRange).toBeNull();
  });

  it("summarises this month for the dashboards", async () => {
    const { service } = setup();

    await expect(service.getSummary(user())).resolves.toEqual({
      from: "2026-10-01",
      to: "2026-10-22",
      totalRecords: 40,
      validRecords: 30,
      recordsNeedReview: 2,
      late: 5,
      earlyLeave: 1,
      absent: 3,
      rawLogs: 120,
      syncErrors: 2,
      activeDevices: 1
    });
  });
});
