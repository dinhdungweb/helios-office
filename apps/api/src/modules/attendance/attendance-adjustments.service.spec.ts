import { BadRequestException, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { AuthenticatedUser } from "../auth/auth.types";
import { AttendanceAdjustmentsService } from "./attendance-adjustments.service";

const user: AuthenticatedUser = {
  sub: "kc-1",
  roles: [],
  claims: {},
  account: { id: "acc-hr", email: "hr@helios.test", displayName: "HR", employeeId: "emp-hr", adminRole: "user", accountStatus: "active", effectivePermissionKeys: [] }
};

const workDate = new Date("2026-10-20T00:00:00.000Z");
const storedDay = {
  id: "day-1",
  employeeId: "emp-1",
  workDate,
  scheduledStart: new Date("2026-10-20T08:00:00+07:00"),
  scheduledEnd: new Date("2026-10-20T17:00:00+07:00"),
  checkIn: new Date("2026-10-20T08:12:00+07:00"),
  checkOut: new Date("2026-10-20T17:00:00+07:00"),
  workUnits: new Prisma.Decimal("0.98"),
  paidLeaveUnits: new Prisma.Decimal(0),
  status: "late",
  lateMinutes: 12,
  earlyMinutes: 0,
  workedMinutes: 468,
  policySnapshot: { lateGraceMinutes: 0 },
  employee: { id: "emp-1", code: "HL-003", fullName: "Khang", department: { id: "d1", name: "Bán hàng" } },
  shift: null
};

function setup(options: { day?: unknown; active?: unknown; revoked?: number } = {}) {
  const prisma = {
    attendanceDay: { findFirst: jest.fn().mockResolvedValue(options.day === undefined ? storedDay : options.day) },
    attendanceAdjustment: {
      findFirst: jest.fn().mockResolvedValue(options.active ?? null),
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn((args) => ({ id: "adj-new", ...args.data })),
      update: jest.fn((args) => ({ update: args })),
      updateMany: jest.fn().mockResolvedValue({ count: options.revoked ?? 1 })
    },
    attendanceRawLog: { findMany: jest.fn().mockResolvedValue([]) },
    employee: { findMany: jest.fn().mockResolvedValue([]) },
    userAccount: { findMany: jest.fn().mockResolvedValue([]) },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(async (operations: unknown[]) => operations)
  };
  const dataScope = {
    resolve: jest.fn().mockResolvedValue({ level: "department", departmentIds: ["d1"], employeeIds: [] }),
    employeeWhere: jest.fn().mockReturnValue({ departmentId: { in: ["d1"] } })
  };
  const calculation = { timezone: jest.fn().mockResolvedValue("Asia/Ho_Chi_Minh"), recalculate: jest.fn().mockResolvedValue({ days: 1, changed: 1, removed: 0 }) };
  const periods = { assertOpen: jest.fn(), assertRangeOpen: jest.fn(), view: jest.fn().mockResolvedValue({ month: "2026-10", status: "open" }) };
  // AT-41: permission holders keep their data scope.
  const editAccess = { scope: jest.fn((_user: unknown, permissions: string[]) => dataScope.resolve(_user, permissions)) };
  const recalc = { dispatchHandPunches: jest.fn() };
  const service = new AttendanceAdjustmentsService(prisma as never, dataScope as never, calculation as never, { contextFields: () => ({}) } as never, periods as never, editAccess as never, recalc as never);
  return { service, prisma, calculation, dataScope, periods, recalc };
}

describe("AttendanceAdjustmentsService (AT-15)", () => {
  it("records a change with its reason, reads times in the company time zone and recalculates the day", async () => {
    const { service, prisma, calculation } = setup();

    await service.adjust(user, "day-1", { checkIn: "2026-10-20T08:00", reason: "Máy chấm hỏng, quản lý xác nhận" });

    const data = prisma.attendanceAdjustment.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      employeeId: "emp-1",
      workDate,
      punchesSet: true,
      checkIn: new Date("2026-10-20T01:00:00.000Z"),
      // The check-out HR did not touch keeps the recorded one.
      checkOut: storedDay.checkOut,
      workUnits: null,
      status: null,
      reason: "Máy chấm hỏng, quản lý xác nhận",
      createdById: "emp-hr",
      before: expect.objectContaining({ status: "late", lateMinutes: 12, workUnits: 0.98 })
    });
    expect(calculation.recalculate).toHaveBeenCalledWith({ from: "2026-10-20", to: "2026-10-20", employeeIds: ["emp-1"], source: "manual" });
    expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: "attendance.adjust", entityType: "AttendanceDay", entityId: "day-1", actorId: "emp-hr" });
  });

  it("merges with the active change and revokes it, so earlier edits are kept", async () => {
    const active = { id: "adj-old", punchesSet: true, checkIn: new Date("2026-10-20T01:00:00.000Z"), checkOut: null, workUnits: null, status: null };
    const { service, prisma } = setup({ active });

    await service.adjust(user, "day-1", { workUnits: 1, reason: "Đủ công theo xác nhận" });

    expect(prisma.attendanceAdjustment.create.mock.calls[0][0].data).toMatchObject({
      punchesSet: true,
      checkIn: active.checkIn,
      checkOut: null,
      workUnits: new Prisma.Decimal(1)
    });
    expect(prisma.attendanceAdjustment.update).toHaveBeenCalledWith({ where: { id: "adj-old" }, data: { revokedAt: expect.any(Date), revokedById: "emp-hr" } });
  });

  it("refuses a check-out before the check-in, an empty change and a day outside the caller's scope", async () => {
    await expect(setup().service.adjust(user, "day-1", { checkOut: "2026-10-20T07:00", reason: "Sửa giờ ra" })).rejects.toThrow("Giờ ra phải sau giờ vào");
    await expect(setup().service.adjust(user, "day-1", { reason: "Không đổi gì" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(setup({ day: null }).service.adjust(user, "day-x", { workUnits: 1, reason: "Ngoài phạm vi" })).rejects.toBeInstanceOf(NotFoundException);
  });

  it("refuses changes in a locked month", async () => {
    const { service, prisma, periods } = setup();
    periods.assertOpen.mockRejectedValue(new Error("Kỳ công tháng 10/2026 đã chốt."));

    await expect(service.adjust(user, "day-1", { workUnits: 1, reason: "Đủ công" })).rejects.toThrow("đã chốt");
    await expect(service.revoke(user, "day-1", {})).rejects.toThrow("đã chốt");
    expect(periods.assertOpen).toHaveBeenCalledWith(["2026-10-20"]);
    expect(prisma.attendanceAdjustment.create).not.toHaveBeenCalled();
  });

  it("allows a check-out past midnight", async () => {
    const { service, prisma } = setup();
    await service.adjust(user, "day-1", { checkOut: "2026-10-21T01:30", reason: "Làm tới khuya" });
    expect(prisma.attendanceAdjustment.create.mock.calls[0][0].data.checkOut).toEqual(new Date("2026-10-20T18:30:00.000Z"));
  });

  it("undoes manual changes and recalculates, or says there is nothing to undo", async () => {
    const { service, calculation, prisma } = setup();
    await service.revoke(user, "day-1", { reason: "Nhập nhầm" });
    // Leave written by approved requests (AT-22) is not HR's to undo here.
    expect(prisma.attendanceAdjustment.updateMany.mock.calls[0][0].where).toEqual({ employeeId: "emp-1", workDate, revokedAt: null, type: "manual" });
    expect(calculation.recalculate).toHaveBeenCalled();

    await expect(setup({ revoked: 0 }).service.revoke(user, "day-1", {})).rejects.toThrow("không có sửa tay");
  });

  it("links the applied plan only within shift setup permission and plan scope", async () => {
    const shift = { id: "s", code: "TS", name: "Thai sản", startMinute: 510, endMinute: 1020 };
    const { service, prisma, dataScope } = setup({ day: { ...storedDay, shift, calculatedAt: new Date("2026-10-22") } });
    const plan = { id: "plan", title: "QA", updatedAt: new Date("2026-10-19"), scope: { level: "company" },
      config: { kind: "individual", category: "rotating", from: "2026-10-01", mode: "range", conditions: [],
        rows: [{ employeeIds: ["emp-1"], slots: { "2026-10-20": ["s"] } }] } };
    const findMany = jest.fn().mockResolvedValue([plan]);
    Object.assign(prisma, { shiftAssignmentPlan: { findMany }, shiftAssignment: { findUnique: jest.fn().mockResolvedValue(null) } });
    Object.assign(prisma.employee, { findUnique: jest.fn().mockResolvedValue({ id: "emp-1", departmentId: "d1" }) });
    expect((await service.detail(user, "day-1")).assignment).toEqual({ shifts: [shift], plan: null });
    expect(findMany).not.toHaveBeenCalled();
    const manager = { ...user, account: { ...user.account!, effectivePermissionKeys: ["permission.attendance-timesheets.manage"] } };
    expect((await service.detail(manager, "day-1")).assignment.plan).toBeNull();
    dataScope.resolve.mockResolvedValue({ level: "company" });
    expect((await service.detail(manager, "day-1")).assignment.plan).toEqual({ id: "plan", title: "QA", rotating: true });
    findMany.mockResolvedValue([{ ...plan, updatedAt: new Date("2026-10-23") }]);
    expect((await service.detail(manager, "day-1")).assignment.plan).toBeNull();
  });

  it("exposes the related request id without expanding access to attendance days", async () => {
    const { service, prisma, dataScope } = setup();
    prisma.attendanceAdjustment.findMany.mockResolvedValue([
      { id: "a-leave", type: "leave", sourceRequestId: "request-1", punchesSet: false, workUnits: null, status: "leave", reason: "Nghỉ phép đã duyệt", createdAt: new Date(), createdById: "emp-hr", revokedAt: null }
    ]);
    const detail = await service.detail(user, "day-1");
    expect(detail.adjustments[0]).toMatchObject({ type: "leave", sourceRequestId: "request-1", active: true });
    expect(dataScope.resolve).toHaveBeenCalled();
    await expect(setup({ day: null }).service.detail(user, "outside-scope")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("returns approved explanation times without adding requests to the raw clock log", async () => {
    const { service, prisma } = setup();
    const correction = { id: "a1", type: "explanation", sourceRequestId: "req", punchesSet: false,
      checkIn: storedDay.checkIn, checkOut: storedDay.checkOut, workUnits: null, revokedAt: null };
    prisma.attendanceAdjustment.findMany.mockResolvedValue([
      correction, { ...correction, id: "a2", revokedAt: new Date() }, { ...correction, id: "a3", type: "absence" },
    ]);
    const detail = await service.detail(user, "day-1");
    expect(detail.punches).toHaveLength(0);
    expect(detail.adjustments[0]).toMatchObject({ checkIn: storedDay.checkIn, checkOut: storedDay.checkOut, punchesSet: false });
    for (const item of detail.adjustments.slice(1)) {
      expect(item.checkIn).toBeUndefined();
      expect(item.checkOut).toBeUndefined();
    }
  });

  it("shows the day with its punches and the change history with names", async () => {
    const { service, prisma } = setup();
    prisma.attendanceAdjustment.findMany.mockResolvedValue([
      { id: "a2", type: "manual", punchesSet: false, checkIn: null, checkOut: null, workUnits: new Prisma.Decimal(1), status: null, reason: "Đủ công", before: {}, createdAt: new Date(), createdById: "emp-hr", revokedAt: null, revokedById: null }
    ]);
    prisma.employee.findMany.mockResolvedValue([{ id: "emp-hr", fullName: "Chị HR" }]);
    prisma.attendanceRawLog.findMany.mockResolvedValue([{ punchTime: storedDay.checkIn, deviceId: "VP", verifyType: "finger" }]);

    const detail = await service.detail(user, "day-1");

    expect(detail).toMatchObject({ workDate: "2026-10-20", workUnits: 0.98, rules: { lateGraceMinutes: 0 }, punches: [{ deviceId: "VP" }] });
    expect(detail.adjustments[0]).toMatchObject({ workUnits: 1, createdBy: "Chị HR", active: true, checkIn: undefined });
    expect(detail).not.toHaveProperty("policySnapshot");
  });
});

describe("AT-37 scoped hand punches", () => {
  beforeEach(() => jest.useFakeTimers().setSystemTime(new Date("2026-12-25T11:34:33+07:00")));
  afterEach(() => jest.useRealTimers());
  const date = "2026-12-18";
  const original = { id: "device", source: "machine", punchTime: new Date(date + "T08:10:00+07:00"), direction: "in" };
  function editor() {
    const state = setup();
    const { prisma, recalc } = state;
    const findFirst = jest.fn().mockResolvedValue({ code: "QA", fullName: "Trial QA" });
    const createMany = jest.fn(), deleteMany = jest.fn();
    Object.assign(prisma.employee, { findFirst });
    Object.assign(prisma.attendanceRawLog, { createMany, deleteMany });
    Object.assign(prisma, { $queryRaw: jest.fn(), $transaction: jest.fn(fn => fn(prisma)) });
    const enqueue = jest.fn().mockResolvedValue({ id: "job" });
    Object.assign(prisma, { attendanceRecalcJob: { create: enqueue } });
    prisma.attendanceRawLog.findMany.mockResolvedValue([original]);
    return { ...state, findFirst, createMany, deleteMany, enqueue, dispatch: recalc.dispatchHandPunches };
  }

  it("stores 09:17 in company time, audits the edit and recalculates with the overnight neighbour", async () => {
    const { service, prisma, periods, createMany, deleteMany, enqueue, dispatch, findFirst } = editor();
    await service.handPunches(user, "qa", date, { previousIds: ["device"], punches: [{ time: "09:17", direction: "" }] });
    const punchTime = new Date(date + "T02:17Z");
    expect(findFirst.mock.calls[0][0].where.AND).toEqual([{ id: "qa" }, { departmentId: { in: ["d1"] } }]);
    expect(periods.assertOpen).toHaveBeenCalledWith([date]);
    expect(createMany).toHaveBeenCalledWith({ data: [{ employeeId: "qa", employeeCode: "QA", source: "hand", direction: null, punchTime }] });
    expect(deleteMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create.mock.calls[0][0].data).toMatchObject({ action: "attendance.hand_punches", entityId: "qa", actorId: "emp-hr" });
    expect(enqueue).toHaveBeenCalledWith({ data: {
      from: new Date("2026-12-17"), to: new Date(date), employeeIds: ["qa"], reason: "hand_punch", requestedById: "emp-hr"
    }, select: { id: true } });
    expect(dispatch).toHaveBeenCalledWith("job");
  });

  it("does not schedule an unchanged day or dispatch a rolled back edit", async () => {
    const { service, enqueue, dispatch } = editor();
    await service.handPunches(user, "qa", date, { previousIds: ["device"], punches: [] });
    expect(enqueue).not.toHaveBeenCalled();
    enqueue.mockRejectedValueOnce(new Error("job write failed"));
    await expect(service.handPunches(user, "qa", date, {
      previousIds: ["device"], punches: [{ time: "17:00", direction: "out" }]
    })).rejects.toThrow("job write failed");
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("validates all days, keeps identical times on different dates and recalculates only once", async () => {
    const { service, prisma, periods, createMany, enqueue, dispatch } = editor();
    const day = { previousIds: ["device"], punches: [{ time: "09:17", direction: "in" }] };
    const next = "2027-01-01";
    await service.handPunches(user, "qa", date, { ...day, additionalDays: [{ ...day, date: next }] });
    expect(periods.assertOpen).toHaveBeenCalledWith([date, next]);
    expect(createMany).toHaveBeenCalledTimes(2);
    expect(prisma.auditLog.create.mock.calls.map(([arg]) => arg.data.afterValue.date)).toEqual([date, next]);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(enqueue.mock.calls[0][0].data).toMatchObject({
      from: new Date("2026-12-17"), to: new Date("2026-12-25"), employeeIds: ["qa"]
    });
  });

  it("does not write the first day when another is invalid, repeated, locked or stale", async () => {
    const { service, periods, prisma, createMany, dispatch } = editor();
    const day = { previousIds: ["device"], punches: [{ time: "09:17", direction: "" }] };
    const submit = (other: string) => service.handPunches(user, "qa", date, {
      ...day, additionalDays: [{ date: other, previousIds: [], punches: [] }],
    });
    await expect(submit(date)).rejects.toThrow("trùng");
    await expect(submit("2026-11-31")).rejects.toThrow("không hợp lệ");
    periods.assertOpen.mockRejectedValueOnce(new Error("Kỳ đã chốt"));
    await expect(submit("2026-11-30")).rejects.toThrow("Kỳ đã chốt");
    expect(prisma.$transaction).not.toHaveBeenCalled();
    await expect(submit("2026-12-19")).rejects.toThrow("đã thay đổi");
    expect(createMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("removes only the selected employee's own hand logs, never a device or mobile punch", async () => {
    const { service, prisma, deleteMany, createMany, dispatch } = editor();
    const hand = { ...original, source: "hand", id: "hand", punchTime: new Date(date + "T09:17:00+07:00") };
    prisma.attendanceRawLog.findMany.mockResolvedValueOnce([original, hand]);
    await service.handPunches(user, "qa", date, { previousIds: ["device", "hand"], punches: [] });
    expect(deleteMany).toHaveBeenCalledWith({ where: { employeeId: "qa", source: "hand", id: { in: ["hand"] } } });
    expect(createMany).not.toHaveBeenCalled();
    expect(dispatch).toHaveBeenCalledWith("job");
  });

  it("refuses stale edits, duplicates and collisions with machine times", async () => {
    const { service, prisma, createMany, deleteMany } = editor();
    const punch = { time: "09:17", direction: "out" };
    for (const dto of [
      { previousIds: [], punches: [] },
      { previousIds: ["device"], punches: [punch, punch] },
      { previousIds: ["device"], punches: [{ ...punch, time: "08:10" }] },
    ]) await expect(service.handPunches(user, "qa", date, dto)).rejects.toThrow();
    expect(createMany).not.toHaveBeenCalled();
    expect(deleteMany).not.toHaveBeenCalled();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it("reports a committed punch separately from a failed recalculation", async () => {
    const { service, prisma, dispatch } = editor();
    dispatch.mockRejectedValueOnce(new Error("Calculation unavailable"));
    const result = await service.handPunches(user, "qa", date, {
      previousIds: ["device"], punches: [{ time: "09:17", direction: "" }],
    });
    expect(result).toMatchObject({ warning: expect.stringContaining("Đã lưu chốt") });
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it("checks dates, edit scope and company lock before any mutation", async () => {
    const { service, periods, findFirst, prisma } = editor();
    const dto = { previousIds: [], punches: [] };
    await expect(service.handPunches(user, "qa", "2026-02-30", dto)).rejects.toThrow(BadRequestException);
    findFirst.mockResolvedValueOnce(null);
    await expect(service.handPunches(user, "other", date, dto)).rejects.toThrow(NotFoundException);
    periods.assertOpen.mockRejectedValueOnce(new Error("Kỳ đã chốt"));
    await expect(service.handPunches(user, "qa", date, dto)).rejects.toThrow("Kỳ đã chốt");
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
