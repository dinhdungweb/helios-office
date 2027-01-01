import type { Request } from "@prisma/client";
import { RequestTypeRegistry } from "../approvals/engine/request-types";
import { AbsenceRequestHandler } from "./absence-request.handler";
import { BusinessTripRequestHandler } from "./business-trip-request.handler";
import { CheckinOutRequestHandler, nextDayCheckOut } from "./checkin-out-request.handler";
import { OvertimeRequestHandler } from "./overtime-request.handler";
import { OvertimeCompensationService } from "./overtime-compensation.service";
import { ResignationRequestHandler } from "./resignation-request.handler";
import { ShiftChangeRequestHandler } from "./shift-change-request.handler";
import { ShiftExtensionRequestHandler, ShiftRegistrationRequestHandler } from "./shift-plan-request.handlers";
import { dbDate, resolveDay } from "./request-day";
import { WorkRegimeRequestHandler } from "./work-regime-request.handler";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- loosely typed in-memory test double
type Row = Record<string, any>;

// Phase 3b task 9 (LV-17 → LV-21, AT-22). Dates in December 2026: 01 is a Tuesday, 05 a Saturday.
const TUE = "2026-12-01";
const SAT = "2026-12-05";
const WED = "2026-12-02";
const PAST_TUE = "2026-11-24";

const iso = (value: Date) => value.toISOString().slice(0, 10);

function fakeDb() {
  const db = {
    shifts: [
      { id: "hc", code: "HC", name: "Hành chính", type: "fixed", status: "active", startMinute: 480, endMinute: 1020, breakStartMinute: 720, breakEndMinute: 780 },
      { id: "night", code: "CD", name: "Ca đêm", type: "fixed", status: "active", startMinute: 1320, endMinute: 360, breakStartMinute: null, breakEndMinute: null },
      { id: "early", code: "S", name: "Ca sớm", type: "fixed", status: "active", startMinute: 360, endMinute: 600, breakStartMinute: null, breakEndMinute: null },
      { id: "old", code: "OLD", name: "Ca cũ", type: "fixed", status: "archived", startMinute: 360, endMinute: 840, breakStartMinute: null, breakEndMinute: null }
    ] as Row[],
    assignments: [] as Row[],
    plans: [] as Row[],
    holidays: [] as Row[],
    periods: [] as Row[],
    requests: [] as Row[],
    adjustments: [] as Row[],
    rawLogs: [] as Row[],
    days: [] as Row[],
    employees: [{ id: "staff", departmentId: "team", startDate: new Date("2023-01-02T00:00:00Z"), endDate: null as Date | null, department: { defaultShiftId: null } }] as Row[],
    approvalAssignees: [] as Row[],
    overtimeRules: null as Row | null,
    overtimeReasons: [] as Row[],
    employmentReasons: [] as Row[],
    settings: {} as Row
  };
  const pick = (row: Row | undefined, select?: Row) => (row && select ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key]])) : row ?? null);
  const findAssignment = (where: Row) => db.assignments.find((row) => row.employeeId === where.employeeId_date.employeeId && iso(row.date) === iso(where.employeeId_date.date));
  const client: Row = {
    $executeRaw: async () => 0,
    requestOvertimeCreditSource: { findUnique: jest.fn(), upsert: jest.fn() },
    auditLog: { create: jest.fn() },
    attendanceRawLog:{findMany:async({where}:Row)=>db.rawLogs.filter(row=>row.employeeId === where.employeeId && row.punchTime>=where.punchTime.gte && row.punchTime<=where.punchTime.lte)},
    attendancePolicy: { findUnique: async () => ({ timezone: "Asia/Ho_Chi_Minh", workWeekdays: [1, 2, 3, 4, 5], defaultShiftId: "hc" }) },
    employee: {
      findUnique: async ({ where }: Row) => db.employees.find((row) => row.id === where.id) ?? null,
      findFirst: async ({ where }: Row) => db.employees.find((row) => row.id === where.id && row.departmentId === where.departmentId && row.userAccount?.accountStatus === "active") ?? null,
      findUniqueOrThrow: async ({ where }: Row) => db.employees.find((row) => row.id === where.id)!,
      update: async ({ where, data }: Row) => Object.assign(db.employees.find((row) => row.id === where.id)!, data)
    },
    shiftAssignment: {
      findUnique: async ({ where, select }: Row) => pick(findAssignment(where), select),
      upsert: async ({ where, create, update }: Row) => {
        const existing = findAssignment(where);
        if (existing) return Object.assign(existing, update);
        db.assignments.push({ ...create });
        return create;
      },
      update: async ({ where, data }: Row) => Object.assign(findAssignment(where)!, data),
      updateMany: async ({ where, data }: Row) => {
        const existing = db.assignments.find((row) => row.employeeId === where.employeeId && iso(row.date) === iso(where.date) && row.shiftId === where.shiftId && row.note === where.note);
        if (existing) Object.assign(existing, data);
        return { count: Number(Boolean(existing)) };
      },
      delete: async ({ where }: Row) => {
        db.assignments.splice(db.assignments.indexOf(findAssignment(where)!), 1);
      },
      createMany: async ({ data }: Row) => db.assignments.push(...data),
      create: async ({ data }: Row) => db.assignments.push(data),
      deleteMany: async ({ where }: Row) => {
        const before = db.assignments.length;
        const slots = where.OR ?? [where];
        db.assignments = db.assignments.filter((row) => row.employeeId !== where.employeeId || row.note !== where.note ||
          !slots.some((item: Row) => iso(item.date) === iso(row.date) && item.shiftId === row.shiftId));
        return { count: before - db.assignments.length };
      }
    },
    shiftAssignmentPlan: {
      findMany: async () => db.plans.filter((row) => row.active),
      create: async ({ data }: Row) => { const row = { id: `plan-${db.plans.length + 1}`, updatedAt: new Date(), ...data }; db.plans.push(row); return row; },
      updateMany: async ({ where, data }: Row) => {
        const rows = db.plans.filter((row) => row.active === where.active && row.config[where.config.path[0]] === where.config.equals);
        rows.forEach((row) => Object.assign(row, data));
        return { count: rows.length };
      }
    },
    holiday: { findMany: async () => db.holidays },
    shift: {
      findUnique: async ({ where }: Row) => db.shifts.find((row) => row.id === where.id) ?? null,
      findFirst: async ({ where }: Row) => db.shifts.find((row) => row.id === where.id && row.status === where.status) ?? null,
      findMany: async ({ where }: Row) => db.shifts.filter((row) => where.id.in.includes(row.id) && row.status === where.status)
    },
    leavePolicySettings: { findUnique: async () => db.settings.leavePolicy ?? null },
    adminSetting: { findUnique: async ({ where }: Row) => ({ payload: where.key === "requests.general_rules" || where.key.startsWith("requests.catalog.") ? db.settings[where.key] ?? null : where.key === "requests.overtime_compensation"
      ? { leaveTypeId: "bank", minutesPerDay: 480 } : where.key === "requests.overtime_rules" ? db.overtimeRules
      : [{ code: "policy", label: "Chế độ thử", late: 15, early: 30, total: 45 }] }) },
    overtimeReason: { findMany: async () => db.overtimeReasons },
    employeeEmploymentReason: { findMany: async () => db.employmentReasons.filter(reason => reason.active) },
    leaveType: { findUnique: async () => ({ name: "Nghỉ bù thử", deductsBalance: true, status: "active" }) },
    approvalAssignee: { count: async ({ where }: Row) => db.approvalAssignees.filter((row) =>
      row.employeeId === where.employeeId && row.status === where.status && row.onBehalfOfId === where.onBehalfOfId &&
      row.step.requestId === where.step.requestId && row.step.nodeId === where.step.nodeId && row.step.round === where.step.round && row.step.status === where.step.status).length },
    request: {
      findMany: async ({ where }: Row) => db.requests.filter((row) =>
        row.type === where.type && where.status.in.includes(row.status) && row.id !== where.id?.not &&
        (row.type !== "checkin_out" || !where.toDate?.gte || !row.payload.date ||
          (row.payload.date >= iso(where.toDate.gte) && row.payload.date <= iso(where.fromDate.lte)))),
      update: async ({ where, data }: Row) => Object.assign(db.requests.find((row) => row.id === where.id) ?? {}, data)
    },
    attendancePeriod: { findMany: async ({ where }: Row) => db.periods.filter((row) => where.month.in.includes(row.month) && row.status === "locked") },
    attendanceDay: { findUnique: async () => db.days[0] ?? null },
    attendanceAdjustment: {
      create: async ({ data }: Row) => db.adjustments.push({ revokedAt: null, ...data }),
      createMany: async ({ data }: Row) => data.forEach((row: Row) => db.adjustments.push({ revokedAt: null, ...row })),
      findFirst: async ({ where }: Row) => db.adjustments.find((row) => row.sourceRequestId === where.sourceRequestId && row.type === where.type && row.revokedAt === null &&
        (!where.employeeId || row.employeeId === where.employeeId) && (!where.workDate || iso(row.workDate) === iso(where.workDate))) ?? null,
      findMany: async ({ where }: Row) => db.adjustments.filter((row) => row.sourceRequestId === where.sourceRequestId && row.type === where.type && row.revokedAt === null),
      updateMany: async ({ where, data }: Row) => {
        const rows = db.adjustments.filter((row) => row.sourceRequestId === where.sourceRequestId && row.revokedAt === null);
        rows.forEach((row) => Object.assign(row, data));
        return { count: rows.length };
      }
    }
  };
  return { client, db };
}

function setup() {
  const { client, db } = fakeDb();
  const registry = new RequestTypeRegistry();
  const recalc = { request: jest.fn() };
  const lifecycle = { scheduleIn: jest.fn(), cancelIn: jest.fn().mockResolvedValue(true) };
  const deferred: Array<{ label: string; run: () => Promise<unknown> }> = [];
  const context = { tx: client as never, requesterId: "staff", actorId: "hr", defer: (label: string, run: () => Promise<unknown>) => deferred.push({ label, run }) };
  const ledger = { post: jest.fn(), heldBy: jest.fn().mockResolvedValue([]), available: jest.fn().mockResolvedValue(1) };
  const overtime = new OvertimeRequestHandler(registry, recalc as never, new OvertimeCompensationService(ledger as never));
  const handlers = {
    absence: new AbsenceRequestHandler(registry, recalc as never),
    overtime,
    shiftExtension: new ShiftExtensionRequestHandler(registry, overtime, recalc as never),
    shiftRegistration: new ShiftRegistrationRequestHandler(registry, recalc as never),
    workRegime: new WorkRegimeRequestHandler(registry, recalc as never),
    checkinOut: new CheckinOutRequestHandler(registry, recalc as never),
    shiftChange: new ShiftChangeRequestHandler(registry, recalc as never),
    resignation: new ResignationRequestHandler(registry, lifecycle as never)
  };
  const asRequest = (type: string, payload: unknown, overrides: Row = {}) => ({ id: `req-${type}`, code: "XX-2026-000001", type, requesterId: "staff", status: "pending", payload, ...overrides }) as Request;
  const runDeferred = async () => {
    for (const item of deferred.splice(0)) await item.run();
  };
  return { db, context, handlers, ledger, recalc, lifecycle, asRequest, runDeferred };
}

const rejects = (promise: Promise<unknown>, text: string) => expect(promise).rejects.toThrow(text);

describe("Shift exchanges and compensatory overtime", () => {
  it("exchanges two days of the same employee and restores both original slots", async () => {
    const { handlers, context, db, asRequest, recalc, runDeferred } = setup();
    const { payload } = await handlers.shiftChange.prepare({ date: TUE, exchangeDate: SAT }, context);
    const request = asRequest("shift_change", payload);
    await handlers.shiftChange.onApproved(request, context);
    expect(db.assignments.map((row) => [iso(row.date), row.shiftId])).toEqual([[TUE, null], [SAT, "hc"]]);
    await runDeferred();
    expect(recalc.request.mock.calls.map(([input]) => input.from)).toEqual([TUE, SAT]);
    await handlers.shiftChange.onCancelledAfterApproval(request, context);
    expect(db.assignments).toHaveLength(0);
    expect(db.adjustments.every((row) => row.revokedAt instanceof Date)).toBe(true);
  });

  it("requires direct consent from the named colleague in the current approval round", async () => {
    const { handlers, context, db, asRequest } = setup();
    db.employees.push({ ...db.employees[0], id: "peer", fullName: "Đồng nghiệp", userAccount: { accountStatus: "active" } });
    db.assignments.push({ employeeId: "peer", date: new Date(TUE), shiftId: "night", note: "Ca ban đầu" });
    const { payload } = await handlers.shiftChange.prepare({ date: TUE, exchangeDate: TUE, colleagueId: "peer" }, context);
    const request = asRequest("shift_change", payload, { round: 2 });
    const consent = { employeeId: "peer", status: "approved", onBehalfOfId: null, step: { requestId: request.id, nodeId: `shift-consent-${request.id}`, round: 1, status: "approved" } };
    db.approvalAssignees.push(consent);
    await rejects(handlers.shiftChange.onApproved(request, context), "chưa xác nhận");
    consent.step.round = 2;
    db.employees[1].userAccount.accountStatus = "locked";
    await rejects(handlers.shiftChange.onApproved(request, context), "tài khoản hoạt động");
    db.employees[1].userAccount.accountStatus = "active";
    db.employees[1].departmentId = "other";
    await rejects(handlers.shiftChange.onApproved(request, context), "cùng phòng ban");
    expect(db.adjustments).toHaveLength(0);
    db.employees[1].departmentId = "team";
    await handlers.shiftChange.onApproved(request, context);
    expect(db.assignments).toEqual(expect.arrayContaining([
      expect.objectContaining({ employeeId: "staff", shiftId: "night" }),
      expect.objectContaining({ employeeId: "peer", shiftId: "hc" })
    ]));
    await handlers.shiftChange.onCancelledAfterApproval(request, context);
    expect(db.assignments).toEqual([expect.objectContaining({ employeeId: "peer", shiftId: "night", note: "Ca ban đầu" })]);
  });

  it("records compensatory overtime as leave credit and reverses it through the ledger", async () => {
    const { handlers, context, db, asRequest, ledger } = setup();
    db.rawLogs.push({employeeId:"staff",punchTime:new Date(`${SAT}T08:00:00+07:00`),direction:"in"},{employeeId:"staff",punchTime:new Date(`${SAT}T12:00:00+07:00`),direction:"out"});
    const { payload } = await handlers.overtime.prepare({
      date: SAT, fromTime: "08:00", toTime: "12:00", compensationMode: "leave", attendanceCloseRequested: true
    }, context);
    const request = asRequest("overtime", payload);
    expect(handlers.overtime.conditionRecord(request)).toMatchObject({ compensation_mode: "leave", attendance_close_requested: "yes" });
    await handlers.overtime.onApproved(request, context);
    expect(db.adjustments).toEqual([expect.objectContaining({ paid: false, type: "overtime" })]);
    expect(ledger.post).toHaveBeenCalledWith(context.tx, expect.objectContaining({ amount: 0.5, leaveTypeId: "bank", sourceKey: `overtime-credit:${request.id}` }));
    ledger.heldBy.mockResolvedValue([{ employeeId: "staff", leaveTypeId: "bank", year: 2026, amount: 0.5 }]);
    ledger.available.mockResolvedValueOnce(0.25);
    await rejects(handlers.overtime.onCancelledAfterApproval(request, context), "không đủ");
    await handlers.overtime.onCancelledAfterApproval(request, context);
    expect(ledger.post).toHaveBeenCalledWith(context.tx, expect.objectContaining({ amount: -0.5, leaveTypeId: "bank", sourceKey: `overtime-refund:${request.id}` }));
  });
});

describe("LV-34 final overtime recording",()=>{
 it("applies the company punch rule and asks for a reason on every row",async()=>{
  const {handlers,context,db}=setup();
  const row={date:SAT,fromTime:"08:00",toTime:"10:00"};
  const punches=async(extra:Row={})=>(await handlers.overtime.prepare({...row,...extra},context)).payload.attendanceCloseRequested;
  expect(await punches()).toBe(false);
  db.overtimeRules={punchMode:"default_yes"};
  expect([await punches(),await punches({attendanceCloseRequested:false})]).toEqual([true,false]);
  db.overtimeRules={punchMode:"always"};
  expect(await punches({attendanceCloseRequested:false})).toBe(true);
  db.overtimeRules={punchMode:"by_reason"};
  db.overtimeReasons=[{id:"why",name:"Giao hàng",active:true,requiredPunches:true,departmentIds:[],positionIds:[],accountIds:[],breaks:[]}];
  await rejects(handlers.overtime.prepare(row,context),"chọn lý do cho từng khoảng");
  await rejects(handlers.overtime.prepare({ranges:[{...row,reasonId:"why"},{...row,fromTime:"10:00",toTime:"11:00",rowReason:"Tự ghi"}]},context),"chọn lý do cho từng khoảng");
  expect(await punches({reasonId:"why",attendanceCloseRequested:false})).toBe(true);
  // A shift extension goes through the same checks but is not an overtime request.
  expect((await handlers.shiftExtension.prepare({entries:[{date:SAT,shiftId:"hc"}],reason:"Kiểm kê"},context)).payload.attendanceCloseRequested).toBe(false);
 });
 it("saves initial mode and punch requirements independently for each row",async()=>{
  const {handlers,context,db,asRequest,ledger}=setup();
  db.rawLogs.push({employeeId:"staff",punchTime:new Date(`${SAT}T08:00:00+07:00`),direction:"in"},{employeeId:"staff",punchTime:new Date(`${SAT}T10:00:00+07:00`),direction:"out"});
  const {payload}=await handlers.overtime.prepare({ranges:[{date:SAT,fromTime:"08:00",toTime:"10:00",compensationMode:"leave",attendanceCloseRequested:true},{date:SAT,fromTime:"10:00",toTime:"12:00",compensationMode:"work",attendanceCloseRequested:false}]},context);
  expect(payload.ranges?.map(row=>[row.compensationMode,row.attendanceCloseRequested])).toEqual([["leave",true],["work",false]]);
  await handlers.overtime.onApproved(asRequest("overtime",payload),context);
  expect(db.adjustments.map(row=>[row.paid,row.before.attendanceCloseRequested])).toEqual([[false,true],[true,false]]);
  expect(ledger.post).toHaveBeenCalledWith(context.tx,expect.objectContaining({amount:0.25}));
 });
 it("allows mixed rows and credits only those finally selected as compensatory",async()=>{
  const {handlers,context,db,asRequest,ledger}=setup();
  const {payload}=await handlers.overtime.prepare({ranges:[{date:SAT,fromTime:"08:00",toTime:"10:00"},{date:SAT,fromTime:"10:00",toTime:"12:00"}],compensationMode:"work"},context);
  const request=asRequest("overtime",payload);
  const reviewed=await handlers.overtime.prepareApproval(request,{overtime:[{date:SAT,fromTime:"10:00",toTime:"12:00",compensationMode:"leave"},{date:SAT,fromTime:"08:00",toTime:"10:00",compensationMode:"work"}]},context);
  expect(reviewed.compensatory?.credits).toEqual([{year:2026,units:0.25}]);
  const approved=asRequest("overtime",reviewed);await handlers.overtime.onApproved(approved,context);
  expect(db.adjustments.map(row=>row.paid)).toEqual([true,false]);
  expect(ledger.post).toHaveBeenCalledTimes(1);expect(ledger.post).toHaveBeenCalledWith(context.tx,expect.objectContaining({amount:0.25}));
  expect(handlers.overtime.conditionRecord(approved).compensation_mode).toBe("mixed");
 });
 it("removes a proposed leave credit when the final approver selects work",async()=>{
  const {handlers,context,db,asRequest,ledger}=setup();
  const {payload}=await handlers.overtime.prepare({date:SAT,fromTime:"08:00",toTime:"10:00",compensationMode:"leave"},context);
  const reviewed=await handlers.overtime.prepareApproval(asRequest("overtime",payload),{overtime:[{date:SAT,fromTime:"08:00",toTime:"10:00",compensationMode:"work"}]},context);
  expect(reviewed.compensatory).toBeUndefined();await handlers.overtime.onApproved(asRequest("overtime",reviewed),context);
  expect(db.adjustments[0].paid).toBe(true);expect(ledger.post).not.toHaveBeenCalled();
 });
 it.each([[],[{date:SAT,fromTime:"08:00",toTime:"11:00",compensationMode:"leave"}],[{date:SAT,fromTime:"08:00",toTime:"10:00",compensationMode:"leave"},{date:SAT,fromTime:"08:00",toTime:"10:00",compensationMode:"work"}],[{date:SAT,fromTime:"08:00",toTime:"10:00",compensationMode:"invalid"}]].map(overtime=>({overtime})))("rejects missing, altered, duplicate or invalid windows %#",async ({overtime})=>{
  const {handlers,context,asRequest}=setup();const {payload}=await handlers.overtime.prepare({date:SAT,fromTime:"08:00",toTime:"10:00"},context);
  await expect(handlers.overtime.prepareApproval(asRequest("overtime",payload),{overtime},context)).rejects.toThrow();
 });
});

describe("New shift request types (LV-28)", () => {
  it("writes several shifts of one day as a personal schedule and removes it when the approval is withdrawn", async () => {
    const { handlers, context, db, asRequest } = setup();
    const handler = handlers.shiftRegistration;
    // Như Trial: ngày đã có ca vẫn đăng ký được, các ca cùng ngày nối tiếp nhau.
    const { payload, summary } = await handler.prepare({ entries: [{ date: TUE, shiftId: "hc" }, { date: TUE, shiftId: "night" }, { date: SAT, shiftId: "hc" }], reason: "Đi làm", registrationMode: "fixed" }, context);
    expect(payload.registrationMode).toBe("fixed");
    expect(summary).toMatchObject({ title: "Đăng ký 3 ca", quantity: 2 });
    expect(handler.conditionRecord(asRequest("shift_registration", payload))).toEqual({ shift_count: 3 });
    const request = asRequest("shift_registration", payload);
    await handler.onApproved(request, context);
    expect(db.assignments).toHaveLength(0);
    expect(db.plans).toHaveLength(1);
    expect(db.plans[0]).toMatchObject({ active: true, title: `Đăng ký ca theo đơn ${request.code}`, scope: { level: "self", employeeIds: ["staff"] } });
    expect(db.plans[0].config).toMatchObject({ kind: "individual", mode: "fixed", from: TUE, to: SAT, sourceRequestId: request.id,
      rows: [{ date: TUE, employeeIds: ["staff"], slots: { fixed: ["hc", "night"] } }, { date: SAT, slots: { fixed: ["hc"] } }] });
    const day = await resolveDay(context.tx, "staff", TUE);
    expect(day.shifts?.map(({ id }) => id).sort()).toEqual(["hc", "night"]);
    expect(db.adjustments).toHaveLength(2);
    await handler.onCancelledAfterApproval(request, context);
    expect(db.plans[0]).toMatchObject({ active: false, withdrawnAt: expect.any(Date) });
    expect(db.adjustments.every(({ revokedAt }) => revokedAt instanceof Date)).toBe(true);
  });

  it("accepts the three schedule options of Trial alone and rejects overlapping shifts", async () => {
    const { handlers, context } = setup();
    const handler = handlers.shiftRegistration;
    const { payload } = await handler.prepare({ entries: [{ date: TUE, shiftId: "off" }, { date: WED, shiftId: "auto" }], reason: "Đổi lịch" }, context);
    expect(payload.entries.map(({ code }) => code)).toEqual(["Nghỉ tuần", "Tự động lấy ca"]);
    await rejects(handler.prepare({ entries: [{ date: TUE, shiftId: "cancel" }, { date: TUE, shiftId: "hc" }], reason: "x" }, context), "không được chọn cùng ca");
    await rejects(handler.prepare({ entries: [{ date: TUE, shiftId: "hc" }, { date: TUE, shiftId: "hc" }], reason: "x" }, context), "hai lần");
    await rejects(handler.prepare({ entries: [{ date: TUE, shiftId: "hc" }, { date: TUE, shiftId: "early" }], reason: "x" }, context), "trùng giờ");
    await rejects(handlers.shiftExtension.prepare({ entries: [{ date: SAT, shiftId: "off" }], reason: "x" }, context), "ngừng sử dụng");
  });

  it("still removes the daily schedule written by requests approved before LV-28", async () => {
    const { handlers, context, db, asRequest } = setup();
    const request = asRequest("shift_registration", { entries: [{ date: SAT, shiftId: "hc", code: "HC", name: "Hành chính" }], reason: "Đi làm" });
    db.assignments.push({ employeeId: "staff", date: new Date(`${SAT}T00:00:00Z`), shiftId: "hc", note: `Đăng ký ca theo đơn ${request.code}` });
    db.adjustments.push({ employeeId: "staff", workDate: new Date(`${SAT}T00:00:00Z`), type: "shift_swap", sourceRequestId: request.id, revokedAt: null });
    await handlers.shiftRegistration.onCancelledAfterApproval(request, context);
    expect(db.assignments).toHaveLength(0);
  });

  it("requires each date in the interval when registering by date range", async () => {
    const { handlers, context } = setup();
    const entries = [{ date: SAT, shiftId: "hc" }, { date: "2026-12-07", shiftId: "hc" }];
    await rejects(handlers.shiftRegistration.prepare({ entries, reason: "Đi làm", registrationMode: "range" }, context), "từng ngày trong khoảng");
  });

  it("excludes the break of an extra shift and shares conflict checks with timed overtime", async () => {
    const { handlers, context, db, asRequest } = setup();
    const { payload, summary } = await handlers.shiftExtension.prepare({ entries: [{ date: SAT, shiftId: "hc" }], reason: "**Kiểm kê**", descriptionFormat: "markdown" }, context);
    expect(summary.quantity).toBe(8);
    expect(payload).toMatchObject({ reason: "**Kiểm kê**", descriptionFormat: "markdown" });
    await handlers.shiftExtension.onApproved(asRequest("shift_extension", payload), context);
    expect(db.adjustments).toHaveLength(2);
    expect(db.adjustments.map(({ checkIn, checkOut }) => (checkOut.getTime() - checkIn.getTime()) / 60_000)).toEqual([240, 240]);
    db.requests.push({ id: "extra", code: "TC-2026-000004", type: "shift_extension", status: "approved", payload });
    await rejects(handlers.overtime.prepare({ date: SAT, fromTime: "09:00", toTime: "11:00" }, context), "TC-2026-000004");
  });
});

describe("Work regime (LV-29)", () => {
  it("limits requests to configured reasons and writes one allowance per eligible work day", async () => {
    const { handlers, context, db, asRequest } = setup();
    const handler = handlers.workRegime;
    const form = { reasonCode: "policy", reason: "Kiểm thử", fromDate: TUE, toDate: TUE, flexible: true, total: 45, late: 0, early: 0 };
    await rejects(handler.prepare({ ...form, total: 60 }, context), "hạn mức");
    const { payload } = await handler.prepare(form, context);
    const request = asRequest("work_regime", payload);
    await handler.onApproved(request, context);
    expect(db.adjustments[0]).toMatchObject({ type: "work_regime", before: { late: 0, early: 0, total: 45, flexible: true } });
    await handler.onCancelledAfterApproval(request, context);
    expect(db.adjustments[0].revokedAt).toBeInstanceOf(Date);
  });
});

describe("AbsenceRequestHandler (LV-17)", () => {
  it("derives pay and punch flags from approved catalog rules on each line, including resubmission", async()=>{
    const {context,handlers,db,asRequest}=setup();
    const choice={id:"custom",name:"Ra ngoài không lương",requiredPunches:true,paid:false,version:1,departmentIds:["team"],accountIds:[],positionIds:[]};
    Object.assign(context.tx as object,{absenceReason:{findMany:async()=>[choice]}});
    const {payload}=await handlers.absence.prepare({kind:"company",hasPenalty:true,ranges:[
      {date:TUE,fromTime:"09:00",toTime:"09:30",reasonId:"custom",reasonName:"PRIVATE",kind:"company",attendanceCloseRequested:false},
      {date:TUE,fromTime:"10:00",toTime:"11:00",kind:"company"}
    ]},context);
    expect(payload.ranges[0]).toMatchObject({kind:"personal",reasonName:choice.name,attendanceCloseRequested:true});
    expect(payload).not.toHaveProperty("hasPenalty");
    const request=asRequest("absence",payload);
    await handlers.absence.onSubmitted(request,context);
    await handlers.absence.onApproved(request,context);
    expect(db.adjustments).toMatchObject([{paid:false,before:{attendanceCloseRequested:true}},{paid:true,before:{attendanceCloseRequested:false}}]);
    choice.version++;
    await expect(handlers.absence.onSubmitted(request,context)).rejects.toThrow("thay đổi");
  });

  it("summarises the hours out and the kind", async () => {
    const { handlers, context } = setup();
    const { payload, summary } = await handlers.absence.prepare({ kind: "company", ranges: [{ date: TUE, fromTime: "14:00", toTime: "16:30" }], reason: "Gặp khách" }, context);
    expect(payload).toMatchObject({ kind: "company", ranges: [{ date: TUE, minutes: 150 }], reason: "Gặp khách" });
    expect(summary).toMatchObject({ quantity: 2.5, unit: "hour", subType: "company" });
    expect(summary.title).toContain("việc công ty");
  });

  it("refuses an end before the start, overlapping windows and days without a shift", async () => {
    const { handlers, context } = setup();
    await rejects(handlers.absence.prepare({ kind: "personal", ranges: [{ date: TUE, fromTime: "16:00", toTime: "14:00" }] }, context), "giờ kết thúc phải sau giờ bắt đầu");
    await rejects(
      handlers.absence.prepare({ kind: "personal", ranges: [{ date: TUE, fromTime: "09:00", toTime: "11:00" }, { date: TUE, fromTime: "10:00", toTime: "12:00" }] }, context),
      "bị trùng giờ"
    );
    await rejects(handlers.absence.prepare({ kind: "personal", ranges: [{ date: SAT, fromTime: "09:00", toTime: "10:00" }] }, context), "không có ca làm việc");
  });

  it("refuses time already on another absence request and days of a locked period", async () => {
    const { handlers, context, db } = setup();
    db.requests.push({ id: "other", code: "VM-2026-000009", type: "absence", status: "approved", payload: { kind: "personal", ranges: [{ date: TUE, fromTime: "09:00", toTime: "10:00", minutes: 60 }] } });
    await rejects(handlers.absence.prepare({ kind: "personal", ranges: [{ date: TUE, fromTime: "09:30", toTime: "11:00" }] }, context), "VM-2026-000009");
    await expect(handlers.absence.prepare({ kind: "personal", ranges: [{ date: TUE, fromTime: "10:00", toTime: "11:00" }] }, context)).resolves.toBeDefined();
    db.periods.push({ month: "2026-12", status: "locked" });
    await rejects(handlers.absence.prepare({ kind: "personal", ranges: [{ date: TUE, fromTime: "14:00", toTime: "15:00" }] }, context), "đã chốt");
  });

  it("writes one absence adjustment per window on approval and revokes them on cancel", async () => {
    const { handlers, context, db, recalc, asRequest, runDeferred } = setup();
    const { payload } = await handlers.absence.prepare({ kind: "company", ranges: [{ date: TUE, fromTime: "14:00", toTime: "16:00" }] }, context);
    const request = asRequest("absence", payload);
    await handlers.absence.onApproved(request, context);
    expect(db.adjustments).toEqual([
      expect.objectContaining({ type: "absence", paid: true, workDate: new Date(`${TUE}T00:00:00.000Z`), checkIn: new Date("2026-12-01T07:00:00.000Z"), checkOut: new Date("2026-12-01T09:00:00.000Z"), sourceRequestId: request.id })
    ]);
    await runDeferred();
    expect(recalc.request).toHaveBeenCalledWith(expect.objectContaining({ from: TUE, to: TUE, employeeIds: ["staff"], reason: "request" }));

    await handlers.absence.onCancelledAfterApproval(request, context);
    expect(db.adjustments[0].revokedAt).toBeInstanceOf(Date);
  });
});

describe("OvertimeRequestHandler (LV-18)", () => {
  it("takes the kind from the schedule: weekday, day off, holiday", async () => {
    const { handlers, context, db } = setup();
    expect((await handlers.overtime.prepare({ date: TUE, fromTime: "18:00", toTime: "21:00" }, context)).payload).toMatchObject({ kind: "weekday", minutes: 180, shiftCode: "HC", overnight: false });
    expect((await handlers.overtime.prepare({ date: SAT, fromTime: "08:00", toTime: "12:00" }, context)).payload).toMatchObject({ kind: "day_off", minutes: 240, shiftCode: null });
    db.holidays.push({ date: new Date(`${TUE}T00:00:00Z`), name: "Lễ", type: "holiday" });
    expect((await handlers.overtime.prepare({ date: TUE, fromTime: "08:00", toTime: "12:00" }, context)).payload).toMatchObject({ kind: "holiday" });
  });

  it("runs past midnight when the end is not after the start", async () => {
    const { handlers, context } = setup();
    const { payload, summary } = await handlers.overtime.prepare({ date: SAT, fromTime: "22:00", toTime: "02:00" }, context);
    expect(payload).toMatchObject({ overnight: true, minutes: 240 });
    expect(summary).toMatchObject({ quantity: 4, unit: "hour" });
  });

  it("refuses time inside the shift, too short, and overlapping another overtime request", async () => {
    const { handlers, context, db } = setup();
    await rejects(handlers.overtime.prepare({ date: TUE, fromTime: "16:00", toTime: "19:00" }, context), "trùng với ca HC");
    await rejects(handlers.overtime.prepare({ date: TUE, fromTime: "18:00", toTime: "18:10" }, context), "tối thiểu 15 phút");
    db.requests.push({ id: "ot", code: "LT-2026-000002", type: "overtime", status: "pending", payload: { date: TUE, fromTime: "18:00", toTime: "20:00" } });
    await rejects(handlers.overtime.prepare({ date: TUE, fromTime: "19:00", toTime: "21:00" }, context), "LT-2026-000002");
  });

  it("writes the approved window as an overtime adjustment", async () => {
    const { handlers, context, db, asRequest } = setup();
    const { payload } = await handlers.overtime.prepare({ date: SAT, fromTime: "22:00", toTime: "02:00" }, context);
    await handlers.overtime.onApproved(asRequest("overtime", payload), context);
    expect(db.adjustments[0]).toMatchObject({ type: "overtime", checkIn: new Date("2026-12-05T15:00:00.000Z"), checkOut: new Date("2026-12-05T19:00:00.000Z") });
    // AT-52: the next date is recalculated too, as the policy may count the part after midnight there.
    expect(handlers.overtime.affectedDates(asRequest("overtime", payload))).toEqual([SAT, "2026-12-06"]);
  });

  it("approves and revokes every interval across multiple dates", async () => {
    const { handlers, context, asRequest, db } = setup();
    const { payload, summary } = await handlers.overtime.prepare({ ranges: [
      { date: SAT, fromTime: "09:00", toTime: "10:00" },
      { date: TUE, fromTime: "18:00", toTime: "19:30" }
    ] }, context);
    expect(summary).toMatchObject({ quantity: 2.5, subType: "mixed", fromDate: new Date(TUE), toDate: new Date(SAT) });
    const request = asRequest("overtime", payload);
    expect(handlers.overtime.affectedDates(request)).toEqual([TUE, SAT]);
    await handlers.overtime.onApproved(request, context);
    expect(db.adjustments.map(({ workDate }) => iso(workDate))).toEqual([TUE, SAT]);
    await handlers.overtime.onCancelledAfterApproval(request, context);
    expect(db.adjustments.every(({ revokedAt }) => revokedAt instanceof Date)).toBe(true);
  });

  it("rejects overlapping intervals across midnight and overlap with a saved multi-interval request", async () => {
    const { handlers, context, db } = setup();
    const sunday = "2026-12-06";
    const night = { date: SAT, fromTime: "22:00", toTime: "02:00" };
    const conflicting = { date: sunday, fromTime: "01:00", toTime: "03:00" };
    await rejects(handlers.overtime.prepare({ ranges: [night, conflicting] }, context), "bị trùng");
    const { payload } = await handlers.overtime.prepare({ ranges: [night] }, context);
    db.requests.push({ id: "lt", code: "LT-2026-000017", type: "overtime", status: "pending", payload });
    await rejects(handlers.overtime.prepare(conflicting, context), "LT-2026-000017");
  });
});

describe("CheckinOutRequestHandler (LV-20)", () => {
  it("needs a time and a reason, and no date still to come", async () => {
    const { handlers, context } = setup();
    await rejects(handlers.checkinOut.prepare({ date: PAST_TUE, reason: "Quên chốt vân tay" }, context), "giờ vào, giờ ra hoặc cả hai");
    await rejects(handlers.checkinOut.prepare({ date: "2099-01-06", checkOut: "17:00", reason: "Quên chốt vân tay" }, context), "ngày chưa tới");
  });

  it("keeps a legacy correction without recorded directions from being silently duplicated", async () => {
    const { handlers, context, db } = setup();
    db.requests.push({ id: "gt", code: "GT-2026-000001", type: "checkin_out", status: "pending", payload: { date: PAST_TUE } });
    await rejects(handlers.checkinOut.prepare({ date: PAST_TUE, checkOut: "17:00", reason: "Quên chốt vân tay" }, context), "GT-2026-000001");
  });

  it.each(["pending", "approved"])("allows only the complementary direction when a request is %s", async status => {
    const { handlers: { checkinOut }, context, db } = setup();
    const date = PAST_TUE, reason = "Quên chốt vân tay";
    const entry = { date, reason, checkIn: "08:09" };
    const exit = { date, reason, checkOut: "16:49" };
    for (const [first, second] of [[entry, exit], [exit, entry]]) {
      db.requests.length = 0;
      db.requests.push({ id: "first", code: "GT-FIRST", type: "checkin_out", status, payload: first });
      await checkinOut.prepare(second, context);
      await rejects(checkinOut.prepare(first, context), "GT-FIRST");
      await rejects(checkinOut.prepare({ ...entry, ...exit }, context), "GT-FIRST");
      await checkinOut.prepare(first, { ...context, requestId: "first" });
      db.requests.push({ id: "second", code: "GT-SECOND", type: "checkin_out", status, payload: second });
      await rejects(checkinOut.prepare(second, context), "GT-SECOND");
    }
  });

  it("rechecks stale drafts on submission, with independent per-punch limits", async () => {
    const { handlers: { checkinOut }, context, db, asRequest } = setup();
    const item = { id: "own", name: "Quên chốt", active: true, version: 1, maximum: 1, period: "month" };
    db.settings["requests.catalog.checkin"] = [item];
    const entry = { date: PAST_TUE, reasonId: "own", checkIn: "08:09" };
    const { payload } = await checkinOut.prepare(entry, context);
    const draft = asRequest("checkin_out", payload);
    const existing = asRequest("checkin_out", { ...entry, checkIn: "08:00" }, { id: "sent", code: "GT-SENT" });
    db.requests.push(existing);
    await rejects(checkinOut.onSubmitted(draft, context), "GT-SENT");
    await rejects(checkinOut.prepare({ date: PAST_TUE, reasonId: "own", checkOut: "16:49" }, context), "tối đa 1 lần");
    existing.status = "cancelled";
    await checkinOut.onSubmitted(draft, context);
    existing.status = "approved";
    existing.payload = { ...entry, checkOut: "16:49" };
    await rejects(checkinOut.prepare({ date: PAST_TUE, reasonId: "own", checkOut: "17:00" }, context), "GT-SENT");
  });

  const other = { date: PAST_TUE, checkOut: "17:00" };
  it("takes the reason from the list and keeps its name, code and fine (LV-40)", async () => {
    const { handlers, context } = setup();
    await rejects(handlers.checkinOut.prepare({ ...other, reason: "Ngủ quên" }, context), "không có trong danh mục");
    expect((await handlers.checkinOut.prepare({ ...other, reasonId: "checkin-fail-machine" }, context)).payload)
      .toMatchObject({ reason: "Máy chấm công hỏng", reasonCode: "FAIL_MACHINE", fined: false });
  });

  it("limits a reason per period, counting each punch (LV-40)", async () => {
    const { handlers, context, db, asRequest } = setup();
    const own = { id: "own", name: "Quên thẻ", active: true, version: 1, maximum: 2, period: "month", fined: true };
    db.settings["requests.catalog.checkin"] = [own];
    const { payload } = await handlers.checkinOut.prepare({ ...other, checkIn: "08:00", reasonId: "own" }, context);
    expect(payload).toMatchObject({ reasonId: "own", fined: true });
    const request = asRequest("checkin_out", payload);
    await expect(handlers.checkinOut.onSubmitted(request, context)).resolves.toBeUndefined();
    db.requests.push({ id: "before", type: "checkin_out", status: "approved", payload: { date: "2026-11-02", checkIn: "08:00", reasonId: "own" } });
    await rejects(handlers.checkinOut.onSubmitted(request, context), "tối đa 2 lần / tháng, kỳ này đã dùng 1 lần");
    db.settings["requests.catalog.checkin"] = [{ ...own, active: false }];
    await rejects(handlers.checkinOut.onSubmitted(request, context), "không còn áp dụng");
  });

  it("puts a night shift's check-out on the next day", () => {
    expect(nextDayCheckOut(null, "06:00", { startMinute: 1320, endMinute: 360 })).toBe(true);
    expect(nextDayCheckOut(null, "17:00", { startMinute: 480, endMinute: 1020 })).toBe(false);
    expect(nextDayCheckOut("22:00", "06:00", null)).toBe(true);
  });

  it("normalizes an actual morning date before checking duplicates, writing and undoing the adjustment", async () => {
    const { db, handlers, context, asRequest, recalc, runDeferred } = setup();
    db.assignments.push({ employeeId: "staff", date: dbDate(TUE), shiftId: "night" });
    const exit = { checkOut: "05:49", reason: "Quên chốt vân tay" };
    const { payload, summary } = await handlers.checkinOut.prepare({ ...exit, date: WED }, context);
    expect(payload).toMatchObject({ date: TUE, shiftCode: "CD", checkOutNextDay: true });
    expect(summary).toMatchObject({ fromDate: dbDate(TUE), toDate: dbDate(TUE) });
    const req = asRequest("checkin_out", payload);
    expect(handlers.checkinOut.affectedDates(req)).toEqual([TUE]);
    db.requests.push(req);
    await rejects(handlers.checkinOut.prepare({ date: TUE, ...exit }, context), "đã có đơn giải trình");
    const entry = await handlers.checkinOut.prepare({ date: TUE, checkIn: "22:09", reason: exit.reason }, context);
    expect(entry.payload.checkOutNextDay).toBe(false);
    await handlers.checkinOut.onApproved(req, context);
    await runDeferred();
    expect(db.adjustments[0]).toMatchObject({ workDate: dbDate(TUE), checkOut: new Date("2026-12-01T22:49:00Z") });
    expect(recalc.request).toHaveBeenCalledWith(expect.objectContaining({ from: TUE, to: TUE }));
    await handlers.checkinOut.onCancelledAfterApproval(req, context);
    await runDeferred();
    expect(db.adjustments[0].revokedAt).not.toBeNull();
    expect(recalc.request).toHaveBeenCalledTimes(2);
  });

  it("honours the chosen night on consecutive shifts and rejects invalid dates", async () => {
    const { db, handlers, context } = setup();
    for (const date of [TUE, WED]) db.assignments.push({ employeeId: "staff", date: dbDate(date), shiftId: "night" });
    const input = { date: WED, checkOut: "06:00", reason: "Quên chốt vân tay" };
    const prepare = (values: object) => handlers.checkinOut.prepare({ ...input, ...values }, context);
    expect((await prepare({})).payload).toMatchObject({ date: WED, checkOutNextDay: true });
    expect((await prepare({ shiftDate: WED })).payload.date).toBe(WED);
    expect((await prepare({ shiftDate: TUE })).payload).toMatchObject({ date: TUE, checkOutNextDay: true });
    await rejects(prepare({ shiftDate: PAST_TUE }), "không khớp");
    await rejects(prepare({ shiftDate: TUE, checkIn: "22:09" }), "không khớp");
    await rejects(prepare({ shiftDate: TUE, checkOut: "17:00" }), "không khớp");
    expect((await prepare({ checkIn: "22:09" })).payload.date).toBe(WED);
  });

  it("checks the locked month of the shift even with a check-out dated the next month", async () => {
    const { db, handlers, context } = setup();
    const eve = "2026-11-30";
    db.assignments.push({ employeeId: "staff", date: dbDate(eve), shiftId: "night" });
    db.periods.push({ month: "2026-11", status: "locked" });
    const input = { date: TUE, checkOut: "05:49", reason: "Quên chốt vân tay" };
    await rejects(handlers.checkinOut.prepare(input, context), "Kỳ công 2026-11 đã chốt");
    expect((await handlers.checkinOut.prepare({ ...input, checkOut: "17:00" }, context)).payload.date).toBe(TUE);
  });

  it("writes the explained times as an explanation adjustment", async () => {
    const { handlers, context, db, asRequest } = setup();
    db.days.push({ checkIn: new Date("2026-11-24T01:02:00Z"), checkOut: null, status: "missing_checkout" });
    const { payload, summary } = await handlers.checkinOut.prepare({ date: PAST_TUE, checkOut: "17:00", reason: "Quên chốt vân tay" }, context);
    expect(payload.recorded).toEqual({ checkIn: "2026-11-24T01:02:00.000Z", checkOut: null, status: "missing_checkout" });
    expect(summary.title).toBe("Giải trình giờ ra");
    await handlers.checkinOut.onApproved(asRequest("checkin_out", payload), context);
    expect(db.adjustments[0]).toMatchObject({ type: "explanation", checkIn: null, checkOut: new Date("2026-11-24T10:00:00.000Z") });
  });
});

describe("ShiftChangeRequestHandler (LV-19)", () => {
  it.each(["off", "cancel", "auto"])("applies %s to only the requested day and then restores the prior shift", async (option) => {
    const { handlers, context, db, asRequest, runDeferred, recalc } = setup();
    db.assignments.push({ employeeId: "staff", date: dbDate(TUE), shiftId: "hc", note: "Gốc" });
    const { payload } = await handlers.shiftChange.prepare({ date: TUE, fromShiftId: "hc", toShiftIds: [option] }, context);
    const request = asRequest("shift_change", payload);
    expect(payload.fromShift).toMatchObject({ startMinute: 480, endMinute: 1020 });
    await handlers.shiftChange.onApproved(request, context);
    expect(db.plans[0].config).toMatchObject({ sourceRequestId: request.id, rows: [{ date: TUE, employeeIds: ["staff"], slots: { fixed: [option] } }] });
    expect((await resolveDay(context.tx, "staff", TUE)).shift).toBeNull();
    expect((await resolveDay(context.tx, "staff", WED)).shift?.id).toBe("hc");
    await handlers.shiftChange.onCancelledAfterApproval(request, context);
    expect((await resolveDay(context.tx, "staff", TUE)).shift?.id).toBe("hc");
    expect(db.assignments[0].note).toBe("Gốc");
    expect(db.plans[0].active).toBe(false);
    expect(db.adjustments[0].revokedAt).toBeInstanceOf(Date);
    await runDeferred();
    expect(recalc.request.mock.calls.map(([value]) => value.from)).toEqual([TUE, TUE]);
  });

  it("preserves all chosen hours, treats multiple targets as mixed, and reverts only its own changes", async () => {
    const { handlers, context, db, asRequest } = setup();
    const { payload, summary } = await handlers.shiftChange.prepare({
      entries: [{ date: TUE, toShiftIds: ["night", "early"] }, { date: WED, toShiftId: "night" }]
    }, context);
    const request = asRequest("shift_change", payload);
    expect(summary.subType).toBe("mixed");
    expect(handlers.shiftChange.conditionRecord(request).to_shift).toBe("mixed");
    expect(payload.entries?.[0].toShifts).toMatchObject([
      { code: "S", startMinute: 360, endMinute: 600 }, { code: "CD", startMinute: 1320, endMinute: 360 }
    ]);
    await handlers.shiftChange.onApproved(request, context);
    expect(db.plans[0].config.rows[0].slots.fixed).toEqual(["early", "night"]);
    expect((await resolveDay(context.tx, "staff", WED)).shift?.id).toBe("night");
    await handlers.shiftChange.onCancelledAfterApproval(request, context);
    expect(db.assignments).toHaveLength(0);
    expect(db.plans[0].active).toBe(false);
  });

  it("replaces just the selected source when two shifts are assigned to the same day", async () => {
    const { handlers, context, db, asRequest } = setup();
    const plan = await handlers.shiftRegistration.prepare({ entries: [{ date: TUE, shiftId: "hc" }, { date: TUE, shiftId: "night" }] }, context);
    await handlers.shiftRegistration.onApproved(asRequest("shift_registration", plan.payload), context);
    await rejects(handlers.shiftChange.prepare({ date: TUE, fromShiftId: "night", toShiftIds: ["off"] }, context), "riêng cho cả ngày");
    await rejects(handlers.shiftChange.prepare({ date: TUE, fromShiftId: "night", toShiftIds: ["early"] }, context), "trùng giờ");
    const { payload } = await handlers.shiftChange.prepare({ date: TUE, fromShiftId: "hc", toShiftIds: ["early"] }, context);
    const request = asRequest("shift_change", payload);
    await handlers.shiftChange.onApproved(request, context);
    expect(db.plans[1].config.rows[0].slots.fixed).toEqual(["early", "night"]);
    await handlers.shiftChange.onCancelledAfterApproval(request, context);
    expect(db.plans.map(plan => plan.active)).toEqual([true, false]);
  });

  it("rejects ambiguous, duplicate, overlapping and stale selections before writing to the schedule", async () => {
    const { handlers, context, db, asRequest } = setup();
    const change = handlers.shiftChange;
    await rejects(change.prepare({ date: TUE, toShiftId: "night", toShiftIds: ["early"] }, context), "một danh sách");
    await rejects(change.prepare({ date: TUE, toShiftIds: ["off", "night"] }, context), "riêng cho cả ngày");
    await rejects(change.prepare({ date: TUE, toShiftIds: ["early", "early"] }, context), "chưa hợp lệ");
    await rejects(change.prepare({ date: TUE, toShiftIds: ["early", "hc"] }, context), "trùng giờ");
    await rejects(change.prepare({ date: TUE, toShiftIds: ["night"], exchangeDate: SAT }, context), "lịch của người đổi");
    const { payload } = await change.prepare({ date: TUE, toShiftId: "night" }, context);
    db.shifts[1].startMinute += 5;
    await rejects(change.onApproved(asRequest("shift_change", payload), context), "đã thay đổi");
    expect(db.assignments).toHaveLength(0);
    expect(db.adjustments).toHaveLength(0);
  });

  it("snapshots the colleague's hours and excludes locked or out-of-department colleagues", async () => {
    const { handlers, context, db } = setup();
    const args = { date: TUE, colleagueId: "peer", exchangeDate: WED };
    const peer = { ...db.employees[0], id: "peer", fullName: "QA", departmentId: "other", userAccount: { accountStatus: "active" } };
    db.employees.push(peer);
    await rejects(handlers.shiftChange.prepare(args, context), "cùng phòng ban");
    peer.departmentId = "team";
    peer.userAccount.accountStatus = "locked";
    await rejects(handlers.shiftChange.prepare(args, context), "tài khoản hoạt động");
    peer.userAccount.accountStatus = "active";
    db.assignments.push({ employeeId: "peer", date: dbDate(WED), shiftId: "night" });
    const { payload } = await handlers.shiftChange.prepare(args, context);
    expect(payload).toMatchObject({ exchange: { employeeName: "QA", date: WED }, fromShift: { startMinute: 480, endMinute: 1020 }, toShift: { startMinute: 1320, endMinute: 360 } });
  });

  it("does not overwrite a different shift on submission or after scheduling changes during approval", async () => {
    const { handlers, context, db, asRequest } = setup();
    const input = { date: TUE, fromShiftId: "hc", toShiftId: "night" };
    const { payload } = await handlers.shiftChange.prepare(input, context);
    const changed = { employeeId: "staff", date: new Date(`${TUE}T00:00:00Z`), shiftId: "night", note: "Đã phân lại ca" };
    db.assignments.push(changed);
    await rejects(handlers.shiftChange.prepare(input, context), "không khớp lịch");
    await rejects(handlers.shiftChange.onApproved(asRequest("shift_change", payload), context), "đã thay đổi");
    expect(db.assignments).toEqual([changed]);
    expect(db.adjustments).toHaveLength(0);
  });

  it("records the shift worked now and refuses the same or an archived shift", async () => {
    const { handlers, context } = setup();
    expect((await handlers.shiftChange.prepare({ date: TUE, toShiftId: "night" }, context)).payload).toMatchObject({ fromShift: { code: "HC" }, toShift: { code: "CD" } });
    await rejects(handlers.shiftChange.prepare({ date: TUE, toShiftId: "hc" }, context), "đã làm ca HC");
    await rejects(handlers.shiftChange.prepare({ date: TUE, toShiftId: "old" }, context), "ngừng sử dụng");
  });

  it("changes the schedule on approval and removes the change on cancel", async () => {
    const { handlers, context, db, asRequest } = setup();
    const { payload } = await handlers.shiftChange.prepare({ date: TUE, toShiftId: "night" }, context);
    const request = asRequest("shift_change", payload);
    await handlers.shiftChange.onApproved(request, context);
    expect(db.assignments).toEqual([expect.objectContaining({ shiftId: "night", note: "Đổi ca theo đơn XX-2026-000001" })]);
    expect(db.adjustments[0]).toMatchObject({ type: "shift_swap", before: { assignment: null } });

    await handlers.shiftChange.onCancelledAfterApproval(request, context);
    expect(db.assignments).toEqual([]);
    expect(db.adjustments[0].revokedAt).toBeInstanceOf(Date);
  });

  it("puts back an assignment that was there before", async () => {
    const { handlers, context, db, asRequest } = setup();
    db.assignments.push({ employeeId: "staff", date: new Date(`${SAT}T00:00:00Z`), shiftId: "hc", note: "Trực cuối tuần" });
    const { payload } = await handlers.shiftChange.prepare({ date: SAT, toShiftId: "night" }, context);
    const request = asRequest("shift_change", payload);
    await handlers.shiftChange.onApproved(request, context);
    await handlers.shiftChange.onCancelledAfterApproval(request, context);
    expect(db.assignments).toEqual([expect.objectContaining({ shiftId: "hc", note: "Trực cuối tuần" })]);
  });
});

describe("ResignationRequestHandler (LV-21)", () => {
  it("refuses a last day already gone and a second resignation", async () => {
    const { handlers, context, db } = setup();
    await rejects(handlers.resignation.prepare({ lastWorkingDate: "2020-01-01", reason: "Chuyển việc" }, context), "trước hôm nay");
    db.requests.push({ id: "tv", code: "TV-2026-000001", type: "resignation", status: "pending", payload: {} });
    await rejects(handlers.resignation.prepare({ lastWorkingDate: "2099-01-15", reason: "Chuyển việc" }, context), "TV-2026-000001");
  });

  it("schedules and cancels a resignation through the shared lifecycle in the approval transaction", async () => {
    const { handlers, context, lifecycle, asRequest } = setup();
    const { payload } = await handlers.resignation.prepare({ lastWorkingDate: "2099-01-15", reason: "Chuyển việc", handover: "Bàn giao cho Hải Anh" }, context);
    expect(payload.noticeDays).toBeGreaterThan(0);
    const request = asRequest("resignation", payload);
    await handlers.resignation.onApproved(request, context);
    expect(lifecycle.scheduleIn).toHaveBeenCalledWith(context.tx, "staff", {
      lastWorkingDate: "2099-01-15", reason: "Chuyển việc", handover: "Bàn giao cho Hải Anh"
    }, { employeeId: "hr" }, request.id);
    await handlers.resignation.onCancelledAfterApproval(request, context);
    expect(lifecycle.cancelIn).toHaveBeenCalledWith(context.tx, "staff", expect.any(String), { employeeId: "hr" }, request.id);
  });

  it("HR-39: takes Lý do thôi việc from the catalog within the person's scope", async () => {
    const { handlers, context, db } = setup();
    db.employmentReasons = [
      { id: "move", name: "Thay đổi công ty", active: true, departmentIds: [], positionIds: [], accountIds: [] },
      { id: "other", name: "Phòng khác", active: true, departmentIds: ["sales"], positionIds: [], accountIds: [] },
      { id: "off", name: "Ngừng dùng", active: false, departmentIds: [], positionIds: [], accountIds: [] }
    ];
    await rejects(handlers.resignation.prepare({ lastWorkingDate: "2099-01-15", reason: "Tự nhập" }, context), "Hãy chọn lý do thôi việc");
    await rejects(handlers.resignation.prepare({ lastWorkingDate: "2099-01-15", reason: "", reasonId: "other" }, context), "không còn áp dụng");
    await rejects(handlers.resignation.prepare({ lastWorkingDate: "2099-01-15", reason: "", reasonId: "off" }, context), "không còn áp dụng");
    const { payload } = await handlers.resignation.prepare({ lastWorkingDate: "2099-01-15", reason: "sửa tay", reasonId: "move" }, context);
    expect(payload).toMatchObject({ reason: "Thay đổi công ty", reasonId: "move" });
  });

  it("restores the end date for an approval made before the lifecycle existed", async () => {
    const { handlers, context, lifecycle, db, asRequest } = setup();
    lifecycle.cancelIn.mockResolvedValue(false);
    db.employees[0].endDate = new Date("2099-01-15");
    await handlers.resignation.onCancelledAfterApproval(asRequest("resignation", {
      lastWorkingDate: "2099-01-15", previousEndDate: null
    }), context);
    expect(db.employees[0].endDate).toBeNull();
  });
});

describe("BusinessTripRequestHandler (LV-22)", () => {
  const trip = (overrides: Row = {}) => ({ ranges: [{ fromDate: "2026-12-04", toDate: "2026-12-07" }], destination: "Đà Nẵng", purpose: "Gặp đối tác", ...overrides });
  const make = () => {
    const base = setup();
    return { ...base, handler: new BusinessTripRequestHandler(new RequestTypeRegistry(), base.recalc as never) };
  };

  it("keeps only working days of the trip and the leave / return times", async () => {
    const { handler, context } = make();
    const { payload, summary } = await handler.prepare(trip({
      travelType: "international",
      ranges: [{ fromDate: "2026-12-04", toDate: "2026-12-07", fromTime: "13:00", toTime: "12:00" }]
    }), context);
    expect(payload.travelType).toBe("international");
    // Fri 04 (from 13:00), Sat / Sun skipped, Mon 07 (until 12:00).
    expect(payload.days).toEqual([
      { date: "2026-12-04", fromTime: "13:00", toTime: null, shiftCode: "HC" },
      { date: "2026-12-07", fromTime: null, toTime: "12:00", shiftCode: "HC" }
    ]);
    expect(summary).toMatchObject({ title: "Công tác Đà Nẵng", quantity: 2, unit: "day" });
  });

  it("refuses a trip with no working day, a return before leaving and a clash with another trip", async () => {
    const { handler, context, db } = make();
    await rejects(handler.prepare(trip({ ranges: [{ fromDate: "2026-12-05", toDate: "2026-12-06" }] }), context), "không có ngày làm việc");
    await rejects(handler.prepare(trip({ ranges: [{ fromDate: "2026-12-07", toDate: "2026-12-04" }] }), context), "ngày về phải sau");
    db.requests.push({ id: "ct", code: "CT-2026-000003", type: "business_trip", status: "approved", payload: { days: [{ date: "2026-12-07" }] } });
    await rejects(handler.prepare(trip(), context), "CT-2026-000003");
  });

  it("follows the reason: punches required, days without a shift unpaid, limit per period (LV-40)", async () => {
    const { handler, context, db, asRequest } = make();
    db.settings["requests.catalog.trip"] = [{ id: "fair", name: "Hội chợ", active: true, version: 1, maximum: 1, period: "week", requiredPunches: true, skipUnassigned: true }];
    const { payload } = await handler.prepare(trip({ tripReasonId: "fair", attendanceCloseRequested: false }), context);
    expect(payload).toMatchObject({ tripReason: "Hội chợ", tripReasonId: "fair", attendanceCloseRequested: true, skipUnassigned: true });
    db.requests.push({ id: "other", code: "CT-1", type: "business_trip", status: "pending", payload: { days: [], tripReasonId: "fair" } });
    await rejects(handler.onSubmitted(asRequest("business_trip", payload), context), "tối đa 1 lần / tuần");
    await rejects(handler.prepare(trip({ tripReasonId: "gone" }), context), "không còn áp dụng");
    expect((await handler.prepare(trip({ tripReason: "Khảo sát", attendanceCloseRequested: true }), context)).payload).toMatchObject({ tripReason: "Khảo sát", attendanceCloseRequested: true });
  });

  it("accepts timed shift-free trips for templates and creates no paid shift adjustment", async () => {
    const { handler, context, db, asRequest } = make();
    const range = { fromDate: "2026-12-05", toDate: "2026-12-06", fromTime: "22:00", toTime: "02:00" };
    const { payload } = await handler.prepare(trip({ ranges: [range] }), context);
    expect(payload.days).toEqual([
      {date: range.fromDate, fromTime:"22:00", toTime:null, shiftCode:"", templateOnly:true},
      {date: range.toDate, fromTime:null, toTime:"02:00", shiftCode:"", templateOnly:true}
    ]);
    const request = asRequest("business_trip", payload);
    expect(handler.affectedDates(request)).toEqual([range.fromDate, range.toDate]);
    await handler.onApproved(request, context);
    expect(db.adjustments).toEqual([]);
    await handler.onCancelledAfterApproval(request, context);
    const same = trip({ranges:[{...range,toDate:range.fromDate,fromTime:"08:00",toTime:"17:00"}]});
    expect((await handler.prepare(same,context)).payload.days[0].templateOnly).toBe(true);
    db.requests.push({...request, status:"approved", code:"QA-563"});
    await rejects(handler.prepare(same, context), "QA-563");
    // Trial 137 and 129 share the arrival date, but not the clock interval.
    const arrivalDay = (fromTime:string) => trip({ranges:[{...range,fromDate:range.toDate,fromTime,toTime:"13:00"}]});
    expect((await handler.prepare(arrivalDay("08:00"),context)).payload.days).toHaveLength(1);
    await rejects(handler.prepare(arrivalDay("01:30"),context),"QA-563");
    db.requests.length=0;
    db.periods.push({month:"2026-12", status:"locked"});
    await rejects(handler.prepare(same, context), "đã chốt");
  });

  it("records mandatory overnight dates without paid adjustments and rejects invalid or out-of-employment ranges", async () => {
    const {handler,context,db}=make();
    const range={fromDate:"2026-12-05",toDate:"2026-12-06",fromTime:"21:00",toTime:"03:00"};
    const required=await handler.prepare(trip({ranges:[range],attendanceCloseRequested:true}),context);
    expect(required.payload.attendanceCloseRequested).toBe(true);
    expect(required.payload.days.map(day=>day.templateOnly)).toEqual([true,true]);
    for(const opts of [{ranges:[{...range,toTime:undefined}]},
      {ranges:[{...range,toTime:"07:00"}]}]){
      await rejects(handler.prepare(trip(opts),context),"không có ngày làm việc");
    }
    db.employees[0].endDate=new Date("2026-12-05");
    await rejects(handler.prepare(trip({ranges:[range]}),context),"không có ngày làm việc");
  });

  it("calculates the estimated cost from all expense rows instead of trusting the submitted total", async () => {
    const { handler, context } = make();
    const { payload } = await handler.prepare(trip({ charges: [{ name: " Xe ", amount: 300_000 }, { name: "Ăn trưa", amount: 120_000 }], estimatedCost: 1 }), context);
    expect(payload.estimatedCost).toBe(420_000);
    expect(payload.charges?.[0].name).toBe("Xe");
    await rejects(handler.prepare(trip({ charges: [{ name: " ", amount: 30 }] }), context), "tên từng phụ phí");
  });

  it("writes one business_trip adjustment per working day and revokes them on cancel", async () => {
    const { handler, context, db, asRequest } = make();
    const { payload } = await handler.prepare(trip({ ranges: [{ fromDate: "2026-12-04", toDate: "2026-12-04", fromTime: "13:00" }] }), context);
    const request = asRequest("business_trip", payload);
    await handler.onApproved(request, context);
    expect(db.adjustments).toEqual([expect.objectContaining({ type: "business_trip", paid: true, checkIn: new Date("2026-12-04T06:00:00.000Z"), checkOut: null })]);
    await handler.onCancelledAfterApproval(request, context);
    expect(db.adjustments[0].revokedAt).toBeInstanceOf(Date);
  });
});

describe("Trial request form fields (LV-03 / LV-17 / LV-18 / LV-20 / LV-22)", () => {
  it("retains check-in description separately from its required explanation", async () => {
    const { handlers, context } = setup();
    const { payload } = await handlers.checkinOut.prepare({ date: PAST_TUE, checkIn: "08:00", reason: "Quên chốt vân tay", description: " Máy chấm công lỗi " }, context);
    expect(payload).toMatchObject({ reason: "Quên chốt vân tay", description: "Máy chấm công lỗi" });
  });
  it("retains a close-attendance request without changing absence calculations", async () => {
    const { handlers, context } = setup();
    const { payload, summary } = await handlers.absence.prepare({ kind: "company", ranges: [{ date: TUE, fromTime: "14:00", toTime: "15:00" }], attendanceCloseRequested: true }, context);
    expect(payload.attendanceCloseRequested).toBe(true);
    expect(summary.quantity).toBe(1);
  });
  it("retains per-row overtime notes and location without allowing extra work inside a shift", async () => {
    const { handlers, context } = setup();
    const { payload } = await handlers.overtime.prepare({ ranges: [{ date: TUE, fromTime: "18:00", toTime: "19:00", rowReason: " Kiểm kê ", attendanceLocation: "Văn phòng", attendancePosition: "Tầng 1", note: "Ca tối" }] }, context);
    expect(payload.ranges?.[0]).toMatchObject({ rowReason: "Kiểm kê", attendanceLocation: "Văn phòng", attendancePosition: "Tầng 1", note: "Ca tối" });
    await rejects(handlers.overtime.prepare({ date: TUE, fromTime: "09:00", toTime: "10:00", attendanceLocation: "Văn phòng" }, context), "trùng với ca");
  });
});

describe("Multiple shift-change rows (LV-19 / LV-33)", () => {
  it("applies and reverses each date using its own assignment snapshot", async () => {
    const { handlers, context, db, asRequest } = setup();
    db.assignments.push({ employeeId: "staff", date: dbDate(TUE), shiftId: "hc", note: "Lịch gốc" });
    const { payload, summary } = await handlers.shiftChange.prepare({ entries: [{ date: TUE, toShiftId: "night" }, { date: SAT, toShiftId: "night" }], reason: "Đổi hai ngày" }, context);
    expect(payload.entries).toHaveLength(2);
    expect(summary).toMatchObject({ quantity: 2, fromDate: dbDate(TUE), toDate: dbDate(SAT) });
    const request = asRequest("shift_change", payload);
    expect(handlers.shiftChange.affectedDates(request)).toEqual([TUE, SAT]);
    expect(handlers.shiftChange.conditionRecord(request)).toMatchObject({ to_shift: "CD", from_shift: "mixed" });
    await handlers.shiftChange.onApproved(request, context);
    expect(db.assignments).toHaveLength(2);
    expect(db.assignments.every((row) => row.shiftId === "night")).toBe(true);
    await handlers.shiftChange.onCancelledAfterApproval(request, context);
    expect(db.assignments).toEqual([{ employeeId: "staff", date: dbDate(TUE), shiftId: "hc", note: "Lịch gốc" }]);
    expect(db.adjustments.every((row) => row.revokedAt instanceof Date)).toBe(true);
  });
  it("rejects duplicate dates and keeps paired exchanges in a separate request", async () => {
    const { handlers, context } = setup();
    await rejects(handlers.shiftChange.prepare({ entries: [{date:TUE,toShiftId:"night"},{date:TUE,toShiftId:"night"}] }, context), "Một ngày");
    await rejects(handlers.shiftChange.prepare({ entries: [{date:TUE,exchangeDate:SAT}] }, context), "từng cặp");
  });
  it("detects a collision with the second row and allows days outside the stored rows", async () => {
    const { handlers, context, db } = setup();
    const { payload } = await handlers.shiftChange.prepare({ entries: [{date:TUE,toShiftId:"night"},{date:SAT,toShiftId:"night"}] }, context);
    db.requests.push({ id:"multi",code:"DC-MULTI",type:"shift_change",requesterId:"staff",status:"pending",payload });
    await rejects(handlers.shiftChange.prepare({ date:SAT,toShiftId:"night" },context), "DC-MULTI");
    await expect(handlers.shiftChange.prepare({date:"2026-12-02",toShiftId:"night"},context)).resolves.toHaveProperty("payload.date","2026-12-02");
    await rejects(handlers.shiftChange.prepare({date:TUE,exchangeDate:SAT},context), "DC-MULTI");
  });
});
