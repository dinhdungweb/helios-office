import { AttendanceCalculationService } from "./attendance-calculation.service";

const day = (date: string) => new Date(`${date}T00:00:00.000Z`);

const policy = {
  id: "default",
  timezone: "Asia/Ho_Chi_Minh",
  workWeekdays: [1, 2, 3, 4, 5],
  defaultShiftId: "hc",
  lateGraceMinutes: 0,
  earlyGraceMinutes: 0,
  lateCountMode: "full",
  missingPunchMode: "pending",
  punchWindowBeforeMinutes: 240,
  punchWindowAfterMinutes: 240,
  roundingMinutes: 0,
  punchPairing: "first_last",
  overnightAttribution: "shift_start",
  workUnitMode: "actual",
  workUnitRoundingHundredths: 1,
  outsideShiftMode: "record",
  holidayPaid: true,
  lateEarlyUnit: "minute",
  overnightSplit: "none",
  continuousShiftMaxDays: 0
};

const hc = {
  id: "hc",
  code: "HC",
  type: "fixed",
  startMinute: 480,
  endMinute: 1020,
  breakStartMinute: 720,
  breakEndMinute: 780,
  requiredMinutes: null,
  workUnits: 1,
  lateGraceMinutes: null,
  earlyGraceMinutes: null,
  lateCountMode: null,
  missingPunchMode: null,
  punchWindowBeforeMinutes: null,
  punchWindowAfterMinutes: null
};

function setup(options: { existing?: unknown[]; startDate?: string; lockedMonths?: Array<{ month: string }> } = {}) {
  const prisma = {
    attendancePolicy: { findUnique: jest.fn().mockResolvedValue(policy) },
    employee: {
      findMany: jest.fn().mockResolvedValue([
        { id: "e1", startDate: new Date(`${options.startDate ?? "2020-01-01"}T00:00:00+07:00`), endDate: null, department: { defaultShiftId: null } }
      ])
    },
    shift: { findMany: jest.fn().mockResolvedValue([hc]) },
    holiday: { findMany: jest.fn().mockResolvedValue([]) },
    shiftAssignment: { findMany: jest.fn().mockResolvedValue([]) },
    attendanceRawLog: {
      findMany: jest.fn().mockResolvedValue([
        { employeeId: "e1", punchTime: new Date("2026-10-21T08:12:00+07:00") },
        { employeeId: "e1", punchTime: new Date("2026-10-21T17:00:00+07:00") }
      ])
    },
    attendanceAdjustment: { findMany: jest.fn().mockResolvedValue([]) },
    attendancePeriod: { findMany: jest.fn().mockResolvedValue(options.lockedMonths ?? []) },
    attendanceDay: {
      findMany: jest.fn().mockResolvedValue(options.existing ?? []),
      upsert: jest.fn((args) => ({ upsert: args })),
      update: jest.fn((args) => ({ update: args })),
      delete: jest.fn((args) => ({ delete: args }))
    },
    adminSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    leaveBalanceTransaction: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (operations: unknown[]) => operations)
  };
  return { service: new AttendanceCalculationService(prisma as never), prisma };
}

describe("AttendanceCalculationService (AT-11)", () => {
  it.each([true,false])("reads the approved trip's punch requirement before calculating: %s",async requires=>{
    const {service,prisma}=setup();
    prisma.attendanceRawLog.findMany.mockResolvedValue([]);
    prisma.attendanceAdjustment.findMany.mockResolvedValue([{employeeId:"e1",type:"business_trip",workDate:day("2026-10-21"),checkIn:null,checkOut:null,paid:true,sourceRequestId:"trip-qa",createdAt:new Date()}] as never);
    const requests={findMany:jest.fn().mockResolvedValue([{id:"trip-qa",payload:{attendanceCloseRequested:requires}}])};
    Object.assign(prisma,{request:requests});
    await service.recalculate({from:"2026-10-21",to:"2026-10-21",employeeIds:["e1"],source:"manual"});
    expect(requests.findMany).toHaveBeenCalledWith({where:{id:{in:["trip-qa"]}},select:{id:true,payload:true}});
    expect(prisma.attendanceDay.upsert.mock.calls[0][0].create).toMatchObject({workedMinutes:requires?0:480});
  });
  it("stores the engine result with the change source", async () => {
    const { service, prisma } = setup();

    const totals = await service.recalculate({ from: "2026-10-21", to: "2026-10-21", source: "punch_sync" });

    expect(totals).toEqual({ days: 1, changed: 1, removed: 0, skipped: 0 });
    const args = prisma.attendanceDay.upsert.mock.calls[0][0];
    expect(args.where).toEqual({ employeeId_workDate: { employeeId: "e1", workDate: day("2026-10-21") } });
    expect(args.create).toMatchObject({ lateMinutes: 12, workedMinutes: 468, status: "late", lastChangeSource: "punch_sync", punchCount: 2 });
    expect(Number(args.create.workUnits)).toBe(0.98);
    expect(args.create.policySnapshot).toMatchObject({ shiftCode: "HC", lateGraceMinutes: 0, timezone: "Asia/Ho_Chi_Minh" });
  });

  it("leaves an unchanged day alone so it keeps its last change source", async () => {
    const first = setup();
    await first.service.recalculate({ from: "2026-10-21", to: "2026-10-21", source: "punch_sync" });
    const stored = { id: "d1", employeeId: "e1", workDate: day("2026-10-21"), ...first.prisma.attendanceDay.upsert.mock.calls[0][0].create };
    // jsonb hands keys back in its own order.
    stored.policySnapshot = Object.fromEntries(Object.entries(stored.policySnapshot).reverse());

    const { service, prisma } = setup({ existing: [stored] });
    const totals = await service.recalculate({ from: "2026-10-21", to: "2026-10-21", source: "recalculation" });

    expect(totals).toEqual({ days: 1, changed: 0, removed: 0, skipped: 0 });
    expect(prisma.attendanceDay.upsert).not.toHaveBeenCalled();
    expect(prisma.attendanceDay.update).not.toHaveBeenCalled();
  });

  it("refreshes only the snapshot when new rules leave the figures as they were", async () => {
    const first = setup();
    await first.service.recalculate({ from: "2026-10-21", to: "2026-10-21", source: "punch_sync" });
    const stored = { id: "d1", employeeId: "e1", workDate: day("2026-10-21"), ...first.prisma.attendanceDay.upsert.mock.calls[0][0].create };
    // Recorded under an earlier rule set that produced the same figures.
    stored.policySnapshot = { ...stored.policySnapshot, earlyGraceMinutes: 3 };

    const { service, prisma } = setup({ existing: [stored] });
    const totals = await service.recalculate({ from: "2026-10-21", to: "2026-10-21", source: "recalculation" });

    expect(totals.changed).toBe(0);
    expect(prisma.attendanceDay.upsert).not.toHaveBeenCalled();
    expect(prisma.attendanceDay.update).toHaveBeenCalledWith({ where: { id: "d1" }, data: { policySnapshot: expect.objectContaining({ earlyGraceMinutes: 0 }) } });
  });

  it("never rewrites a day of a locked month", async () => {
    const { service, prisma } = setup({ lockedMonths: [{ month: "2026-10" }] });

    const totals = await service.recalculate({ from: "2026-10-21", to: "2026-10-21", source: "recalculation" });

    expect(totals).toEqual({ days: 0, changed: 0, removed: 0, skipped: 1 });
    expect(prisma.attendanceDay.upsert).not.toHaveBeenCalled();
  });

  it("removes days before the employee started", async () => {
    const { service, prisma } = setup({
      startDate: "2026-10-22",
      existing: [{ id: "old", employeeId: "e1", workDate: day("2026-10-21") }]
    });

    const totals = await service.recalculate({ from: "2026-10-21", to: "2026-10-21", source: "recalculation" });

    expect(totals.removed).toBe(1);
    expect(prisma.attendanceDay.delete).toHaveBeenCalledWith({ where: { id: "old" } });
  });

  it("recalculates the punch dates and the day before them", async () => {
    const { service } = setup();
    const recalculate = jest.spyOn(service, "recalculate").mockResolvedValue({ days: 0, changed: 0, removed: 0, skipped: 0 });

    // 00:30 on the 22nd in Vietnam is still the 21st in UTC.
    await service.recalculateForPunches([
      { employeeId: "e1", punchTime: new Date("2026-10-22T00:30:00+07:00") },
      { employeeId: "e2", punchTime: new Date("2026-10-20T08:00:00+07:00") }
    ]);

    expect(recalculate).toHaveBeenCalledWith({ from: "2026-10-19", to: "2026-10-22", employeeIds: ["e1", "e2"], source: "punch_sync" });
  });
});

describe("AttendanceCalculationService — compensatory leave from shift overtime (AT-30)", () => {
  function ledger(rows: Array<{ amount: number; sourceKey: string; leaveTypeId?: string }>) {
    const created: Array<{ amount: number; sourceKey: string; balanceId: string }> = [];
    const tx = {
      leaveBalance: { upsert: jest.fn().mockResolvedValue({ id: "b1" }), update: jest.fn() },
      leaveBalanceTransaction: { create: jest.fn(({ data }) => created.push(data)) }
    };
    const prisma = {
      leaveBalanceTransaction: { findMany: jest.fn().mockResolvedValue(rows.map((row) => ({ amount: row.amount, sourceKey: row.sourceKey, balance: { employeeId: "e1", leaveTypeId: row.leaveTypeId ?? "nb" } }))) },
      $transaction: jest.fn(async (run: (client: typeof tx) => Promise<unknown>) => run(tx))
    };
    const service = new AttendanceCalculationService(prisma as never) as unknown as { syncCompensatoryLeave: (ids: string[], minutes: Map<string, number>, policy: unknown) => Promise<void> };
    return { service, created, tx };
  }
  const policy = { leaveTypeId: "nb", minutesPerDay: 480 };

  it("credits the minutes once, posts only the difference later and takes it back when gone", async () => {
    const first = ledger([]);
    await first.service.syncCompensatoryLeave(["e1"], new Map([["e1|2026-12-08", 240]]), policy);
    expect(first.created).toEqual([expect.objectContaining({ amount: 0.5, sourceKey: "shift-ot:2026-12-08:1" })]);

    const same = ledger([{ amount: 0.5, sourceKey: "shift-ot:2026-12-08:1" }]);
    await same.service.syncCompensatoryLeave(["e1"], new Map([["e1|2026-12-08", 240]]), policy);
    expect(same.created).toEqual([]);

    const more = ledger([{ amount: 0.5, sourceKey: "shift-ot:2026-12-08:1" }]);
    await more.service.syncCompensatoryLeave(["e1"], new Map([["e1|2026-12-08", 360]]), policy);
    expect(more.created).toEqual([expect.objectContaining({ amount: 0.25, sourceKey: "shift-ot:2026-12-08:2" })]);

    const gone = ledger([{ amount: 0.5, sourceKey: "shift-ot:2026-12-08:1" }, { amount: 0.25, sourceKey: "shift-ot:2026-12-08:2" }]);
    await gone.service.syncCompensatoryLeave(["e1"], new Map([["e1|2026-12-08", 0]]), policy);
    expect(gone.created).toEqual([expect.objectContaining({ amount: -0.75, sourceKey: "shift-ot:2026-12-08:3" })]);
  });

  it("leaves dates outside the recalculation alone", async () => {
    const other = ledger([{ amount: 0.5, sourceKey: "shift-ot:2026-12-01:1" }]);
    await other.service.syncCompensatoryLeave(["e1"], new Map([["e1|2026-12-08", 0]]), policy);
    expect(other.created).toEqual([]);
  });
});
