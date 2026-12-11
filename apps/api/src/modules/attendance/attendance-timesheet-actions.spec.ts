import { ConflictException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { AttendanceHistoryService } from "./attendance-history.service";
import { AttendancePeriodService, dueRequestsLockMonth } from "./attendance-period.service";
import { calculationProgress, overtimeUnits } from "./attendance-timesheet.service";
import { AttendanceWorkdayImportHandler, importedStatus, parseImportMonth, parseWorkdayCell } from "./attendance-workday-import.handler";

// AT-40: Chốt đơn, Import công ngày and Lịch sử on the timesheet toolbar.
const user: AuthenticatedUser = {
  sub: "kc-1", roles: [], claims: {},
  account: { id: "acc-hr", email: "hr@helios.test", displayName: "HR", employeeId: "emp-hr", adminRole: "user", accountStatus: "active", effectivePermissionKeys: [] }
};

describe("Chốt đơn (AT-40)", () => {
  function setup(stored: Record<string, unknown> | null) {
    const prisma = {
      attendancePeriod: { findUnique: jest.fn().mockResolvedValue(stored), upsert: jest.fn() },
      employee: { findMany: jest.fn().mockResolvedValue([]) },
      userAccount: { findMany: jest.fn().mockResolvedValue([]) },
      auditLog: { create: jest.fn() }
    };
    return { service: new AttendancePeriodService(prisma as never, { contextFields: () => ({}) } as never), prisma };
  }

  it("locks requests of a month and audits it", async () => {
    const { service, prisma } = setup(null);
    await service.setRequestsLock(user, "2026-12", true);
    expect(prisma.attendancePeriod.upsert.mock.calls[0][0]).toMatchObject({ where: { month: "2026-12" }, create: { month: "2026-12", requestsLockedById: "emp-hr" } });
    expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: "attendance_period.requests_lock", entityId: "2026-12" });
  });

  it("refuses to lock twice and reopens with an audit", async () => {
    const { service } = setup({ month: "2026-12", requestsLockedAt: new Date() });
    await expect(service.setRequestsLock(user, "2026-12", true)).rejects.toBeInstanceOf(ConflictException);
    const reopen = setup({ month: "2026-12", requestsLockedAt: new Date() });
    await reopen.service.setRequestsLock(user, "2026-12", false);
    expect(reopen.prisma.attendancePeriod.upsert.mock.calls[0][0].update).toEqual({ requestsLockedAt: null, requestsLockedById: null });
    expect(reopen.prisma.auditLog.create.mock.calls[0][0].data.action).toBe("attendance_period.requests_unlock");
  });
});

describe("Import công ngày (AT-40)", () => {
  it("reads months and day cells like 1Office", () => {
    expect(parseImportMonth("12/2026")).toBe("2026-12");
    expect(parseImportMonth("2026-3")).toBe("2026-03");
    expect(parseImportMonth("13/2026")).toBeNull();
    expect(parseWorkdayCell(null)).toBeUndefined();
    expect(parseWorkdayCell("X")).toEqual({ units: 0, absent: true });
    expect(parseWorkdayCell("0,5")).toEqual({ units: 0.5, absent: false });
    expect(parseWorkdayCell(4)).toMatch(/từ 0 đến 3/);
    expect(parseWorkdayCell("0.125")).toMatch(/2 chữ số/);
  });

  it("gives an imported worked figure a non-absent status so the board shows the number", () => {
    expect(importedStatus({ units: 0.5, absent: false }, null)).toBe("on_time");
    expect(importedStatus({ units: 1, absent: false }, "absent")).toBe("on_time");
    expect(importedStatus({ units: 1, absent: false }, "late")).toBe("late");
    expect(importedStatus({ units: 0, absent: true }, "late")).toBe("absent");
    expect(importedStatus({ units: 0, absent: false }, null)).toBeNull();
  });

  it("validates people in scope, open months and days of the month", async () => {
    const prisma = { employee: { findMany: jest.fn().mockResolvedValue([{ id: "e1", code: "NV01" }]) } };
    const periods = { lockedMonths: jest.fn().mockResolvedValue(new Set(["2026-11"])) };
    const handler = new AttendanceWorkdayImportHandler(prisma as never, { employeeWhere: () => ({}) } as never, periods as never, {} as never, {} as never);
    const result = await handler.validate([
      { row: 3, values: { code: "NV01", month: "02/2026", d1: 1, d2: "x", d3: null, d30: 1 } },
      { row: 4, values: { code: "NV09", month: "12/2026", d1: 1 } },
      { row: 5, values: { code: "NV01", month: "11/2026", d1: 1 } },
      { row: 6, values: { code: "NV01", month: "12/2026", d1: 0.5, d2: "x" } }
    ], { accountId: "acc", employeeId: null, scope: { level: "company" } as never });
    expect(result[0].errors?.map((error) => error.message)).toEqual(["Tháng này không có ngày 30."]);
    expect(result[1].errors?.[0].column).toBe("code");
    expect(result[2].errors?.[0].message).toMatch(/đã chốt/);
    expect(result[3].data).toEqual({ employeeId: "e1", month: "2026-12", days: [{ date: "2026-12-01", units: 0.5, absent: false }, { date: "2026-12-02", units: 0, absent: true }] });
  });
});

describe("Lịch sử chấm công (AT-40)", () => {
  it("lists month actions with names and hides days outside the reader's scope", async () => {
    const at = (minute: number) => new Date(Date.UTC(2026, 11, 10, 8, minute));
    const prisma = {
      auditLog: { findMany: jest.fn(async ({ where }) => where.entityType === "AttendancePeriod"
        ? [{ id: "p1", action: "attendance_period.requests_lock", entityType: "AttendancePeriod", entityId: "2026-12", actorId: "emp-hr", actorAccountId: null, afterValue: {}, createdAt: at(1) }]
        : where.entityType === "AttendanceDay"
          ? [{ id: "d1", action: "attendance.adjust", entityType: "AttendanceDay", entityId: "day-in", actorId: "emp-hr", actorAccountId: null, afterValue: { reason: "Quên chấm" }, createdAt: at(2) },
            { id: "d2", action: "attendance.adjust", entityType: "AttendanceDay", entityId: "day-out", actorId: "emp-hr", actorAccountId: null, afterValue: {}, createdAt: at(3) }]
          : []) },
      attendanceDay: { findMany: jest.fn().mockResolvedValue([{ id: "day-in", workDate: new Date("2026-12-03T00:00:00.000Z"), employeeId: "e1" }]) },
      employee: { findMany: jest.fn().mockResolvedValue([{ id: "emp-hr", code: "HR01", fullName: "Chị HR" }, { id: "e1", code: "NV01", fullName: "An" }]) },
      userAccount: { findMany: jest.fn().mockResolvedValue([]) }
    };
    const service = new AttendanceHistoryService(prisma as never, { resolve: async () => ({ level: "department" }), employeeWhere: () => ({ departmentId: "d1" }) } as never);
    const { items } = await service.month(user, "2026-12");
    expect(items.map((item) => [item.actor, item.label, item.detail])).toEqual([
      ["Chị HR", "đã sửa công", "Nhân sự: NV01 - An · ngày 03/12/2026 · Quên chấm"],
      ["Chị HR", "đã chốt đơn", null]
    ]);
  });

  it("finds the month due for automatic Chốt đơn (AT-41)", () => {
    expect(dueRequestsLockMonth("2026-12-10", 10)).toBe("2026-11");
    expect(dueRequestsLockMonth("2026-12-09", 10)).toBe("2026-10");
    expect(dueRequestsLockMonth("2027-03-03", 3)).toBe("2027-02");
    expect(dueRequestsLockMonth("2027-03-02", 3)).toBe("2027-01");
  });

  it("converts overtime minutes to units at the day's shift ratio (AT-41)", () => {
    expect(overtimeUnits(120, 1, 480, 1 / 480)).toBe(0.25);
    expect(overtimeUnits(240, 0, 0, 1 / 480)).toBe(0.5);
    expect(overtimeUnits(0, 1, 480, 1 / 480)).toBe(0);
  });

  it("locks the due month automatically once, and leaves a month HR reopened (AT-41)", async () => {
    const make = (mode: string, reopened: boolean, count = 1) => {
      const prisma = {
        attendancePolicy: { findUnique: jest.fn().mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", requestsLockMode: mode, requestsLockAfterDays: 10 }) },
        attendancePeriod: { findUnique: jest.fn().mockResolvedValue(null), upsert: jest.fn(), updateMany: jest.fn().mockResolvedValue({ count }) },
        auditLog: { findFirst: jest.fn().mockResolvedValue(reopened ? { id: "a" } : null), create: jest.fn() }
      };
      return { service: new AttendancePeriodService(prisma as never, { contextFields: () => ({}) } as never), prisma };
    };
    const now = new Date("2026-12-10T03:00:00Z");
    const manual = make("manual", false);
    expect(await manual.service.autoLockRequests(now)).toBeNull();
    expect(manual.prisma.attendancePeriod.updateMany).not.toHaveBeenCalled();
    expect(await make("auto", true).service.autoLockRequests(now)).toBeNull();
    const auto = make("auto", false);
    expect(await auto.service.autoLockRequests(now)).toBe("2026-11");
    expect(auto.prisma.attendancePeriod.updateMany.mock.calls[0][0].where).toEqual({ month: "2026-11", requestsLockedAt: null });
    expect(auto.prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: "attendance_period.requests_auto_lock", entityId: "2026-11", actorId: undefined });
    const lost = make("auto", false, 0);
    expect(await lost.service.autoLockRequests(now)).toBeNull();
    expect(lost.prisma.auditLog.create).not.toHaveBeenCalled();
  });
});

describe("Quản lý phòng ban sửa chấm công (AT-41)", () => {
  const { AttendanceEditAccess, headedTree } = jest.requireActual("./attendance-edit-access") as typeof import("./attendance-edit-access");
  const departments = [
    { id: "d1", parentId: null, headId: "emp-hr" },
    { id: "d2", parentId: "d1", headId: null },
    { id: "d3", parentId: "d2", headId: "other" },
    { id: "d4", parentId: null, headId: null }
  ];
  function make(allowed: boolean, grants: number) {
    const prisma = {
      attendancePolicy: { findUnique: jest.fn().mockResolvedValue({ departmentHeadCanEditAttendance: allowed }) },
      department: { findMany: jest.fn().mockResolvedValue(departments) }
    };
    const dataScope = { grantsFor: jest.fn().mockResolvedValue(new Array(grants).fill({})), resolve: jest.fn().mockResolvedValue({ level: "company" }) };
    return new AttendanceEditAccess(prisma as never, dataScope as never);
  }

  it("covers the headed departments and every sub-department", () => {
    expect(headedTree(departments, "emp-hr").sort()).toEqual(["d1", "d2", "d3"]);
    expect(headedTree(departments, "nobody")).toEqual([]);
  });

  it("keeps the permission scope, gives an allowed head their departments, refuses otherwise", async () => {
    expect(await make(false, 1).scope(user, ["permission.attendance.manage"])).toEqual({ level: "company" });
    expect(await make(true, 0).scope(user, ["permission.attendance.manage"])).toMatchObject({ level: "department_tree", departmentIds: expect.arrayContaining(["d1", "d2", "d3"]) });
    await expect(make(false, 0).scope(user, ["permission.attendance.manage"])).rejects.toThrow("permission");
    expect(await make(false, 0).canEdit(user, ["permission.attendance.manage"])).toBe(false);
    expect(await make(true, 0).canEdit(user, ["permission.attendance.manage"])).toBe(true);
  });
});

describe("Tách dòng chấm công (AT-41)", () => {
  const { splitSegments } = jest.requireActual("./attendance-timesheet.service") as typeof import("./attendance-timesheet.service");
  const hr = { id: "d-hr", name: "HCNS" };
  const it_ = { id: "d-it", name: "IT" };
  const current = { department: it_, position: { id: "p2", name: "Trưởng nhóm" } };
  const move = { date: "2026-12-15", kind: "transfer", before: { department: hr, position: { id: "p1", name: "Nhân viên" } }, after: { department: it_, position: { id: "p2", name: "Trưởng nhóm" } } };
  const contract = { date: "2026-12-20", kind: "contract", before: null, after: { contract: { id: "c1" } } };

  it("splits on a department/position change with where the person was on each stretch", () => {
    const segments = splitSegments("2026-12-01", "2026-12-31", [move], ["department_position"], current);
    expect(segments).toEqual([
      { from: "2026-12-01", to: "2026-12-14", department: hr, position: { id: "p1", name: "Nhân viên" }, level: null },
      { from: "2026-12-15", to: "2026-12-31", department: it_, position: { id: "p2", name: "Trưởng nhóm" }, level: null }
    ]);
  });

  it("splits only on the chosen kinds and never on the 1st", () => {
    expect(splitSegments("2026-12-01", "2026-12-31", [move, contract], [], current)).toEqual([]);
    expect(splitSegments("2026-12-01", "2026-12-31", [contract], ["department_position"], current)).toEqual([]);
    expect(splitSegments("2026-12-01", "2026-12-31", [{ ...move, date: "2026-12-01" }], ["department_position"], current)).toEqual([]);
    const both = splitSegments("2026-12-01", "2026-12-31", [move, contract], ["department_position", "contract"], current);
    expect(both.map((segment) => [segment.from, segment.to, segment.department?.name])).toEqual([["2026-12-01", "2026-12-14", "HCNS"], ["2026-12-15", "2026-12-19", "IT"], ["2026-12-20", "2026-12-31", "IT"]]);
  });

  // AT-41 "Theo cấp bậc": the level comes from the job title of each stretch.
  const levels = { t1: { id: "l1", name: "Bậc 1" }, t2: { id: "l2", name: "Bậc 2" }, t3: { id: "l2", name: "Bậc 2" } } as Record<string, { id: string; name: string }>;
  const levelOf = (jobTitleId: string | null) => (jobTitleId ? levels[jobTitleId] ?? null : null);
  const promotion = { date: "2026-12-10", kind: "promotion", before: { jobTitle: { id: "t1", name: "Nhân viên" } }, after: { jobTitle: { id: "t2", name: "Chuyên viên" } } };

  it("splits when the job title moves the person to another level", () => {
    const segments = splitSegments("2026-12-01", "2026-12-31", [promotion], ["level"], { ...current, jobTitleId: "t2" }, levelOf);
    expect(segments.map((segment) => [segment.from, segment.to, segment.level?.name])).toEqual([
      ["2026-12-01", "2026-12-09", "Bậc 1"], ["2026-12-10", "2026-12-31", "Bậc 2"]
    ]);
  });

  it("keeps one row when the title changes inside the same level", () => {
    const sideways = { ...promotion, after: { jobTitle: { id: "t3", name: "Chuyên viên khác" } }, before: { jobTitle: { id: "t2", name: "Chuyên viên" } } };
    expect(splitSegments("2026-12-01", "2026-12-31", [sideways], ["level"], { ...current, jobTitleId: "t3" }, levelOf)).toEqual([]);
  });
});

describe("calculationProgress (AT-57)", () => {
  it("is the computed share of expected days", () => expect(calculationProgress(40, 30, false)).toBe(75));
  it("is 100 with nothing to compute yet", () => expect(calculationProgress(0, 0, false)).toBe(100));
  it("stays below 100 while a recalculation is pending", () => expect(calculationProgress(10, 10, true)).toBe(99));
  it("never passes 100", () => expect(calculationProgress(10, 12, false)).toBe(100));
});
