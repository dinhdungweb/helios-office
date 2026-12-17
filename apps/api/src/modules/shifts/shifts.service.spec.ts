import { BadRequestException, ConflictException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { ShiftsService } from "./shifts.service";

const storedShift = (overrides: Record<string, unknown> = {}) => ({
  id: "shift-1",
  code: "HC",
  name: "Hành chính",
  type: "fixed",
  color: null,
  startMinute: 480,
  endMinute: 1020,
  breakStartMinute: 720,
  breakEndMinute: 780,
  requiredMinutes: 480,
  workUnits: new Prisma.Decimal(1),
  lateGraceMinutes: null,
  earlyGraceMinutes: null,
  lateCountMode: null,
  missingPunchMode: null,
  punchWindowBeforeMinutes: null,
  punchWindowAfterMinutes: null,
  description: null,
  autoDetect: false,
  applyDepartmentIds: [],
  applyPositionIds: [],
  locationIds: [],
  status: "active",
  archivedAt: null,
  _count: { departmentsDefault: 0, policiesDefault: 0, shiftAssignments: 0 },
  ...overrides
});

function setup(shift = storedShift()) {
  const prisma = {
    shift: {
      findMany: jest.fn().mockResolvedValue([shift]),
      findUnique: jest.fn().mockResolvedValue(shift),
      create: jest.fn(async ({ data }) => ({ ...storedShift(), ...data, workUnits: new Prisma.Decimal(data.workUnits) })),
      update: jest.fn(async ({ data }) => ({ ...shift, ...data })),
      delete: jest.fn()
    },
    attendancePolicy: {
      upsert: jest.fn().mockResolvedValue({ id: "default", defaultShiftId: "shift-1" }),
      update: jest.fn(async ({ data }) => ({ id: "default", ...data }))
    },
    department: { count: jest.fn(async ({ where }) => where.id.in.filter((id: string) => id.startsWith("d-")).length) },
    jobLevel: { count: jest.fn(async ({ where }) => where.id.in.length) },
    jobPosition: { count: jest.fn(async ({ where }) => where.id.in.length) },
    attendanceLocation: { count: jest.fn(async ({ where }) => where.id.in.filter((id: string) => id.startsWith("loc-")).length) },
    auditLog: { create: jest.fn() }
  };
  const recalc = { scheduleChanged: jest.fn(), holidaysChanged: jest.fn(), rulesChanged: jest.fn() };
  const service = new ShiftsService(prisma as never, { contextFields: () => ({}) } as never, recalc as never);
  return { service, prisma, recalc };
}

describe("ShiftsService (AT-05, AT-06)", () => {
  it("creates a night shift, upper-cases the code and stores its required minutes", async () => {
    const { service, prisma } = setup();

    const view = await service.create({ code: "cd", name: "Ca đêm", startMinute: 1320, endMinute: 360 });

    expect(prisma.shift.create.mock.calls[0][0].data).toMatchObject({ code: "CD", type: "fixed", requiredMinutes: 480, workUnits: 1 });
    expect(view).toMatchObject({ code: "CD", requiredMinutes: 480, workUnits: 1 });
    expect(prisma.auditLog.create.mock.calls[0][0].data.action).toBe("shift.create");
  });

  it("AT-38 preserves imported precision across edits and clears the override on a new value", async () => {
    const { service, prisma } = setup(storedShift({workUnits:new Prisma.Decimal("0.69"),sourceWorkUnits:new Prisma.Decimal("0.6875")}));
    expect(await service.create({code:"QA38A1712",name:"QA",startMinute:375,endMinute:705,workUnits:0.6875,active:false}))
      .toMatchObject({status:"archived", requiredMinutes:330,workUnits:0.6875});
    expect(await service.update("shift-1", {name:"QA 2"})).toMatchObject({workUnits:0.6875});
    await service.update("shift-1", {workUnits:1});
    expect(prisma.shift.update.mock.calls.at(-1)?.[0].data.sourceWorkUnits).toBeNull();
  });

  it("AT-38 cannot deactivate a default via the edit form", async () => {
    const {service,prisma}=setup(storedShift({_count:{policiesDefault:1,departmentsDefault:0,shiftAssignments:0}}));
    await expect(service.update("shift-1",{active:false})).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.shift.update).not.toHaveBeenCalled();
  });

  it("refuses invalid times with the reason", async () => {
    const { service, prisma } = setup();

    await expect(
      service.create({ code: "X", name: "Sai", startMinute: 480, endMinute: 1020, breakStartMinute: 1080, breakEndMinute: 1110 })
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.shift.create).not.toHaveBeenCalled();
  });

  it("validates an update against the stored shift merged with the change", async () => {
    const { service } = setup();

    // Moving only the end before the stored break makes the break fall outside the shift.
    await expect(service.update("shift-1", { endMinute: 700 })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.update("shift-1", { name: "Hành chính mới" })).resolves.toMatchObject({ name: "Hành chính mới" });
  });

  it("keeps a company or department default from being archived or deleted", async () => {
    const used = setup(storedShift({ _count: { departmentsDefault: 1, policiesDefault: 0, shiftAssignments: 0 } }));

    await expect(used.service.archive("shift-1")).rejects.toBeInstanceOf(ConflictException);
    await expect(used.service.remove("shift-1")).rejects.toBeInstanceOf(ConflictException);
    expect(used.prisma.shift.delete).not.toHaveBeenCalled();

    const scheduled = setup(storedShift({ _count: { departmentsDefault: 0, policiesDefault: 0, shiftAssignments: 3 } }));
    await expect(scheduled.service.remove("shift-1")).rejects.toBeInstanceOf(ConflictException);

    const unused = setup();
    await expect(unused.service.remove("shift-1")).resolves.toEqual({ id: "shift-1", deleted: true });
  });

  it("refuses to edit an archived shift", async () => {
    await expect(setup(storedShift({ status: "archived" })).service.update("shift-1", { name: "X" })).rejects.toBeInstanceOf(ConflictException);
  });

  it("checks the time zone and default shift of the policy, and sorts weekdays", async () => {
    const { service, prisma } = setup();

    await expect(service.updatePolicy({ timezone: "Mars/Olympus" })).rejects.toBeInstanceOf(BadRequestException);

    prisma.shift.findUnique.mockResolvedValueOnce(storedShift({ status: "archived" }));
    await expect(service.updatePolicy({ defaultShiftId: "shift-1" })).rejects.toBeInstanceOf(BadRequestException);

    await service.updatePolicy({ workWeekdays: [6, 1, 3], lateGraceMinutes: 10 });
    expect(prisma.attendancePolicy.update.mock.calls[0][0].data).toEqual({ workWeekdays: [1, 3, 6], lateGraceMinutes: 10 });
    expect(prisma.auditLog.create.mock.calls[0][0].data.action).toBe("attendance_policy.update");
  });

  it("recalculates after a policy change, and after editing a shift only when it is in use", async () => {
    const unused = setup();
    await unused.service.update("shift-1", { name: "Không ai dùng" });
    expect(unused.recalc.rulesChanged).not.toHaveBeenCalled();

    const used = setup();
    used.prisma.shift.findUnique.mockResolvedValue(storedShift({ _count: { departmentsDefault: 0, policiesDefault: 0, shiftAssignments: 4 } }));
    await used.service.update("shift-1", { name: "Đang dùng" });
    expect(used.recalc.rulesChanged).toHaveBeenCalledWith("shift", undefined);

    await used.service.updatePolicy({ lateGraceMinutes: 3 }, "emp-hr");
    expect(used.recalc.rulesChanged).toHaveBeenLastCalledWith("policy", "emp-hr");

    // AT-23: reminder settings change no figure, so nothing is recalculated.
    used.recalc.rulesChanged.mockClear();
    await used.service.updatePolicy({ missingPunchReminder: false, missingPunchReminderTime: "09:00" }, "emp-hr");
    expect(used.recalc.rulesChanged).not.toHaveBeenCalled();

    // The form sends every field: unchanged values recalculate nothing either.
    used.prisma.attendancePolicy.upsert.mockResolvedValueOnce({ id: "default", lateGraceMinutes: 3, workWeekdays: [1, 2, 3, 4, 5] });
    await used.service.updatePolicy({ lateGraceMinutes: 3, workWeekdays: [5, 4, 3, 2, 1], missingPunchReminderTime: "07:45" }, "emp-hr");
    expect(used.recalc.rulesChanged).not.toHaveBeenCalled();

    // AT-44/46/47/48/50 change who sees or creates what, never a figure; AT-51 does.
    await used.service.updatePolicy({ attendanceCodeSource: "employee_code", personalTimesheetMonths: 2, advanceWorkdays: true, holidayCreateScopes: ["company"], timeFormat: "12h" }, "emp-hr");
    expect(used.recalc.rulesChanged).not.toHaveBeenCalled();
    await used.service.updatePolicy({ outsidePunchGaps: true }, "emp-hr");
    expect(used.recalc.rulesChanged).toHaveBeenLastCalledWith("policy", "emp-hr");
  });
});

describe("AT-38 checkout positions",()=>{
  it("keeps checkout separate from shift recognition and triggers recalculation after edits",async()=>{
    const {service,prisma,recalc}=setup();
    const saved=await service.update("shift-1",{autoCheckoutPositionIds:["qa","qa"]},"admin");
    expect(saved.autoCheckoutPositionIds).toEqual(["qa"]);
    expect(saved.applyPositionIds).toEqual([]);
    expect(prisma.jobPosition.count).toHaveBeenCalledWith({where:{id:{in:["qa"]}}});
    expect(recalc.rulesChanged).toHaveBeenCalledWith("shift","admin");
    expect(prisma.auditLog.create).toHaveBeenCalled();
  });
  it("accepts a level alone, deduplicates, and recalculates",async()=>{
    const {service,recalc}=setup();
    const saved=await service.update("shift-1",{autoCheckoutLevelIds:["l2","l2"]},"admin");
    expect(saved.autoCheckoutLevelIds).toEqual(["l2"]);
    expect(saved.autoCheckoutPositionIds).toEqual([]);
    expect(recalc.rulesChanged).toHaveBeenCalledWith("shift","admin");
  });
  it("rejects an unknown level before saving",async()=>{
    const {service,prisma}=setup();
    prisma.jobLevel.count.mockResolvedValueOnce(0);
    await expect(service.update("shift-1",{autoCheckoutLevelIds:["missing"]})).rejects.toThrow("cấp bậc");
    expect(prisma.shift.update).not.toHaveBeenCalled();
  });
  it("rejects an unknown position before saving",async()=>{
    const {service,prisma}=setup();
    prisma.jobPosition.count.mockResolvedValueOnce(0);
    await expect(service.update("shift-1",{autoCheckoutPositionIds:["missing"]})).rejects.toThrow("vị trí");
    expect(prisma.shift.update).not.toHaveBeenCalled();
  });
});

describe("ShiftsService detected shifts (AT-29)", () => {
  it("stores who a detected shift applies to and checks those groups exist", async () => {
    const { service, prisma } = setup();
    await service.create({ code: "sang", name: "Ca sáng", startMinute: 360, endMinute: 840, autoDetect: true, applyDepartmentIds: ["d-shop", "d-shop"], applyPositionIds: ["p-sales"] });
    expect(prisma.shift.create.mock.calls[0][0].data).toMatchObject({ autoDetect: true, applyDepartmentIds: ["d-shop"], applyPositionIds: ["p-sales"] });
    await expect(service.create({ code: "chieu", name: "Ca chiều", startMinute: 840, endMinute: 1320, applyDepartmentIds: ["missing"] })).rejects.toThrow("phòng ban áp dụng không tồn tại");
  });

  it("stores the shift's check-in places and checks they exist", async () => {
    const { service, prisma } = setup();
    const view = await service.create({ code: "ca1", name: "Ca 1", startMinute: 480, endMinute: 1020, locationIds: ["loc-office", "loc-office", "loc-wifi"] });
    expect(prisma.shift.create.mock.calls[0][0].data).toMatchObject({ locationIds: ["loc-office", "loc-wifi"] });
    expect(view.locationIds).toEqual(["loc-office", "loc-wifi"]);
    await expect(service.create({ code: "ca2", name: "Ca 2", startMinute: 480, endMinute: 1020, locationIds: ["gone"] })).rejects.toThrow("Có điểm chấm công không tồn tại.");
  });

  it("recalculates when a detected shift changes, even with nobody scheduled on it", async () => {
    const unused = setup();
    await unused.service.update("shift-1", { name: "Đổi tên" });
    expect(unused.recalc.rulesChanged).not.toHaveBeenCalled();

    await unused.service.update("shift-1", { autoDetect: true });
    expect(unused.recalc.rulesChanged).toHaveBeenCalledWith("shift", undefined);

    const detected = setup(storedShift({ autoDetect: true }));
    await detected.service.update("shift-1", { endMinute: 1050 });
    expect(detected.recalc.rulesChanged).toHaveBeenCalled();
  });
});

describe("shift automatic attendance setup",()=>{
  it("stores the standalone flag and triggers recalculation when turned on",async()=>{
    const {service,prisma,recalc}=setup();
    await service.update("shift-1",{autoAttendance:true});
    expect(prisma.shift.update.mock.calls[0][0].data).toMatchObject({autoAttendance:true});
    expect(recalc.rulesChanged).toHaveBeenCalledWith("shift",undefined);
  });
});

it("AT-27 persists the time-change leave flag, including PATCH without a checkbox change",async()=>{
  const {service,prisma}=setup(storedShift({timeChangeLeave:true}));
  expect((await service.create({code:"QA",name:"QA",startMinute:480,endMinute:960})).timeChangeLeave).toBe(false);
  expect((await service.update("shift-1",{name:"QA Updated"})).timeChangeLeave).toBe(true);
  expect((await service.update("shift-1",{timeChangeLeave:false})).timeChangeLeave).toBe(false);
  expect(prisma.auditLog.create).toHaveBeenCalledTimes(3);
});

describe("AT-38 inactive shift form", () => {
  it("saves edits without reactivating or changing the archive time", async () => {
    const archivedAt = new Date("2026-12-15Z");
    const { service, prisma } = setup(storedShift({ status: "archived", archivedAt }));
    await service.update("shift-1", { name: "QA 1712", active: false });
    const data = prisma.shift.update.mock.calls[0][0].data;
    expect(data.name).toBe("QA 1712");
    expect(data).not.toHaveProperty("status");
    expect(data).not.toHaveProperty("archivedAt");
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it("reactivates with explicit switch in one update", async () => {
    const { service, prisma } = setup(storedShift({ status: "archived", archivedAt: new Date() }));
    await service.update("shift-1", { name: "QA 1712", active: true });
    expect(prisma.shift.update).toHaveBeenCalledTimes(1);
    expect(prisma.shift.update.mock.calls[0][0].data).toMatchObject({ status: "active", archivedAt: null });
  });

  it("keeps the default shift active", async () => {
    const { service, prisma } = setup(storedShift({ _count: { departmentsDefault: 1, policiesDefault: 0, shiftAssignments: 0 } }));
    await expect(service.update("shift-1", { active: false })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.shift.update).not.toHaveBeenCalled();
  });
});
