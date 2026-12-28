import { BadRequestException, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ShiftAssignmentsService } from "./shift-assignments.service";

// jose is ESM-only; the permission constants pull the auth guards (and AuthService) into the graph.
jest.mock("jose", () => ({}));

const user: AuthenticatedUser = {
  sub: "kc-1",
  roles: [],
  claims: {},
  account: { id: "acc-1", email: "hr@helios.test", displayName: "HR", employeeId: "emp-hr", adminRole: "user", accountStatus: "active", effectivePermissionKeys: [] }
};
const day = (date: string) => new Date(`${date}T00:00:00.000Z`);

function setup(options: { visibleEmployees?: number; shiftStatus?: string | null } = {}) {
  const prisma = {
    employee: {
      findMany: jest.fn().mockResolvedValue([
        { id: "e1", code: "HL-001", fullName: "An", department: { id: "d-sales", name: "Kinh doanh", defaultShiftId: null } },
        { id: "e2", code: "HL-002", fullName: "Bình", department: { id: "d-ops", name: "Vận hành", defaultShiftId: "night" } }
      ]),
      count: jest.fn().mockResolvedValue(options.visibleEmployees ?? 2)
    },
    shiftAssignment: {
      findMany: jest.fn().mockResolvedValue([{ id: "a1", employeeId: "e1", date: day("2026-10-24"), shiftId: "hc", note: "Trực thứ 7" }]),
      upsert: jest.fn((args) => args),
      deleteMany: jest.fn().mockResolvedValue({ count: 2 })
    },
    holiday: { findMany: jest.fn().mockResolvedValue([]) },
    attendancePolicy: { findUnique: jest.fn().mockResolvedValue({ defaultShiftId: "hc", workWeekdays: [1, 2, 3, 4, 5] }) },
    shift: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(options.shiftStatus === null ? null : { status: options.shiftStatus ?? "active" })
    },
    department: { findUnique: jest.fn().mockResolvedValue({ id: "d-sales", defaultShiftId: null }), update: jest.fn(async ({ data }) => ({ id: "d-sales", name: "Kinh doanh", ...data })) },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(async (operations: unknown[]) => operations)
  };
  const dataScope = {
    resolve: jest.fn().mockResolvedValue({ level: "department", departmentIds: ["d-sales"], employeeIds: [] }),
    employeeWhere: jest.fn().mockReturnValue({ departmentId: { in: ["d-sales"] } }),
    departmentInScope: jest.fn((_scope, id: string) => id === "d-sales")
  };
  const recalc = { scheduleChanged: jest.fn(), holidaysChanged: jest.fn(), rulesChanged: jest.fn() };
  const periods = { assertOpen: jest.fn(), assertRangeOpen: jest.fn(), view: jest.fn().mockResolvedValue({ month: "2026-10", status: "open" }) };
  const service = new ShiftAssignmentsService(prisma as never, dataScope as never, { contextFields: () => ({}) } as never, recalc as never, periods as never);
  return { service, prisma, dataScope, recalc, periods };
}

describe("ShiftAssignmentsService (AT-07)", () => {
  it("builds the grid: assignment, department default, company default, weekend", async () => {
    const { service } = setup();

    const grid = await service.schedule(user, { from: "2026-10-23", to: "2026-10-24" });
    const [an, binh] = grid.employees;

    expect(an.days).toEqual([
      { date: "2026-10-23", shiftId: "hc", shiftIds: ["hc"], plan: null, source: "company", assignmentId: null, note: null },
      { date: "2026-10-24", shiftId: "hc", shiftIds: ["hc"], plan: null, source: "assignment", assignmentId: "a1", note: "Trực thứ 7" }
    ]);
    expect(binh.days.map((cell: { shiftId: string | null; source: string }) => [cell.shiftId, cell.source])).toEqual([
      ["night", "department"],
      [null, "none"]
    ]);
  });

  it("marks a holiday on people's usual shifts, but not on someone scheduled to work it or a make-up day", async () => {
    const { service, prisma } = setup();
    const event = (date: string, type: string) => ({ id: date, date: day(date), name: `QA ${type}`, type, annual: false, createdAt: day("2026-01-01"), startMinute: null, endMinute: null, departmentIds: [], positionIds: [], jobTitleIds: [] });
    prisma.holiday.findMany.mockResolvedValue([event("2026-10-23", "holiday"), event("2026-10-24", "holiday"), event("2026-10-22", "compensatory_workday")]);

    const grid = await service.schedule(user, { from: "2026-10-22", to: "2026-10-24" });
    const marks = grid.employees.map((employee) => employee.days.map((cell: { holiday?: { name: string; mark: string }; shiftId: string | null }) => [cell.holiday?.mark, cell.shiftId]));

    expect(marks).toEqual([
      [[undefined, "hc"], ["L", "hc"], [undefined, "hc"]],
      [[undefined, "night"], ["L", "night"], ["L", null]]
    ]);
  });

  it("exposes position, employment dates in company time and shift units for the schedule UI", async () => {
    const { service, prisma } = setup();
    prisma.employee.findMany.mockResolvedValue([{
      id: "e1", code: "QA", fullName: "QA Phân ca", startDate: new Date("2026-10-21T00:00:00+07:00"), endDate: null,
      position: { id: "p1", name: "Nhân viên" }, department: { id: "d1", name: "Kinh doanh", defaultShiftId: null }
    }]);
    prisma.shift.findMany.mockResolvedValue([{
      id: "hc", code: "HC", name: "Hành chính", color: null, status: "active", type: "fixed", startMinute: 480, endMinute: 1020,
      breakStartMinute: 720, breakEndMinute: 780, requiredMinutes: null, workUnits: 1
    }]);
    const grid = await service.schedule(user, { from: "2026-10-20", to: "2026-10-23" });
    expect(grid.employees[0]).toMatchObject({ startDate: "2026-10-21", endDate: null, position: { id: "p1", name: "Nhân viên" } });
    expect(grid.shifts[0]).toMatchObject({ workUnits: 1, requiredMinutes: 480 });
    expect(prisma.employee.findMany.mock.calls[0][0].where.AND[0]).toEqual({ departmentId: { in: ["d-sales"] } });
  });

  it("refuses a range that is backwards or too long", async () => {
    const { service } = setup();
    await expect(service.schedule(user, { from: "2026-10-24", to: "2026-10-23" })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.schedule(user, { from: "2026-01-01", to: "2026-04-01" })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("assigns every person × date, audits it and recalculates those days", async () => {
    const { service, prisma, recalc } = setup();

    await expect(service.assign(user, { employeeIds: ["e1", "e2"], dates: ["2026-10-24", "2026-10-25"], shiftId: "hc" })).resolves.toEqual({ assigned: 4 });

    expect(prisma.shiftAssignment.upsert).toHaveBeenCalledTimes(4);
    expect(prisma.shiftAssignment.upsert.mock.calls[0][0]).toMatchObject({
      where: { employeeId_date: { employeeId: "e1", date: day("2026-10-24") } },
      create: { shiftId: "hc", createdById: "emp-hr" }
    });
    const audit = prisma.auditLog.create.mock.calls[0][0].data;
    expect(audit).toMatchObject({ action: "shift_assignment.assign", actorId: "emp-hr", afterValue: { shiftId: "hc", employeeIds: ["e1", "e2"] } });
    expect(audit.beforeValue).toBeUndefined();
    expect(recalc.scheduleChanged).toHaveBeenCalledWith(["e1", "e2"], ["2026-10-24", "2026-10-25"], "emp-hr");
  });

  it("refuses to change the schedule of a locked month", async () => {
    const { service, prisma, periods } = setup();
    periods.assertOpen.mockRejectedValue(new Error("Kỳ công tháng 10/2026 đã chốt."));

    await expect(service.assign(user, { employeeIds: ["e1"], dates: ["2026-10-24"], shiftId: "hc" })).rejects.toThrow("đã chốt");
    await expect(service.clear(user, { employeeIds: ["e1"], dates: ["2026-10-24"] })).rejects.toThrow("đã chốt");
    expect(prisma.shiftAssignment.upsert).not.toHaveBeenCalled();
  });

  it("refuses people outside the caller's scope, as if they did not exist", async () => {
    const { service, prisma } = setup({ visibleEmployees: 1 });

    await expect(service.assign(user, { employeeIds: ["e1", "e-other"], dates: ["2026-10-24"], shiftId: "hc" })).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.shiftAssignment.upsert).not.toHaveBeenCalled();
  });

  it("only schedules active shifts, and allows a day off", async () => {
    await expect(setup({ shiftStatus: "archived", visibleEmployees: 1 }).service.assign(user, { employeeIds: ["e1"], dates: ["2026-10-24"], shiftId: "old" })).rejects.toBeInstanceOf(
      BadRequestException
    );
    await expect(setup({ visibleEmployees: 1 }).service.assign(user, { employeeIds: ["e1"], dates: ["2026-10-24"], shiftId: null })).resolves.toEqual({ assigned: 1 });
  });

  it("caps one request at 5000 cells", async () => {
    const employees = Array.from({ length: 100 }, (_, index) => `e${index}`);
    const dates = Array.from({ length: 51 }, (_, index) => `2026-10-${String((index % 28) + 1).padStart(2, "0")}`);
    await expect(setup().service.assign(user, { employeeIds: employees, dates, shiftId: "hc" })).rejects.toBeInstanceOf(BadRequestException);
  });

  it("sets a department default only inside the caller's scope", async () => {
    const { service, prisma } = setup();

    await expect(service.setDepartmentDefault(user, "d-sales", "night")).resolves.toMatchObject({ defaultShiftId: "night" });
    await expect(service.setDepartmentDefault(user, "d-ops", "night")).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.department.update).toHaveBeenCalledTimes(1);
  });
});

describe("ShiftAssignmentsService schedule limits (AT-28)", () => {
  const today = Date.parse("2026-10-23T03:00:00.000Z");
  beforeEach(() => jest.spyOn(Date, "now").mockReturnValue(today));
  afterEach(() => jest.restoreAllMocks());

  function limited(limits: { shiftCreateAheadDays?: number | null; shiftEditWindowDays?: number | null }) {
    const context = setup({ visibleEmployees: 1 });
    context.prisma.attendancePolicy.findUnique.mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", shiftCreateAheadDays: null, shiftEditWindowDays: null, ...limits });
    // e1 already has HC on 24/10, created on 10/10.
    context.prisma.shiftAssignment.findMany.mockResolvedValue([{ id: "a1", employeeId: "e1", date: day("2026-10-24"), shiftId: "hc", createdAt: new Date("2026-10-10T02:00:00.000Z") }]);
    return context;
  }

  it("refuses an assignment spanning more days than allowed, counted from its earliest date (as 1Office)", async () => {
    const { service, prisma } = limited({ shiftCreateAheadDays: 7 });
    await expect(service.assign(user, { employeeIds: ["e2"], dates: ["2026-11-07", "2026-10-30"], shiftId: "hc" })).rejects.toThrow(
      "tối đa 7 ngày tính từ ngày sớm nhất (30/10/2026 → 06/11/2026); ngày 07/11/2026 quá xa"
    );
    expect(prisma.shiftAssignment.upsert).not.toHaveBeenCalled();
    // Far from today is fine: only the span of the assignment counts.
    await expect(service.assign(user, { employeeIds: ["e2"], dates: ["2026-12-01", "2026-12-08"], shiftId: "hc" })).resolves.toEqual({ assigned: 2 });
  });

  it("refuses to change or remove an assignment older than the edit window", async () => {
    const { service, prisma } = limited({ shiftEditWindowDays: 3 });
    await expect(service.assign(user, { employeeIds: ["e1"], dates: ["2026-10-24"], shiftId: "night" })).rejects.toThrow("trong 3 ngày kể từ lúc tạo; 1 ô đã quá hạn (ví dụ ngày 24/10/2026)");
    await expect(service.clear(user, { employeeIds: ["e1"], dates: ["2026-10-24"] })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.shiftAssignment.deleteMany).not.toHaveBeenCalled();
    // Writing the same shift again changes nothing, so it is allowed.
    await expect(service.assign(user, { employeeIds: ["e1"], dates: ["2026-10-24"], shiftId: "hc" })).resolves.toEqual({ assigned: 1 });
  });

  it("allows anything when no limit is set", async () => {
    const { service } = limited({});
    await expect(service.assign(user, { employeeIds: ["e1"], dates: ["2026-10-24", "2027-03-01"], shiftId: "night" })).resolves.toEqual({ assigned: 2 });
  });
});

describe("AT-31 saved plans in the schedule grid",()=>{
  it("reads both shifts and exposes the editor only within the write scope",async()=>{
    const {service,prisma}=setup();
    Object.assign(prisma,{shiftAssignmentPlan:{findMany:jest.fn().mockResolvedValue([{id:"plan",title:"QA two shifts",scope:{level:"department",departmentIds:["d-sales"],employeeIds:[]},updatedAt:new Date("2026-10-22"),config:{kind:"individual",category:"regular",mode:"fixed",from:"2026-10-23",to:"2026-10-23",cycle:3,conditions:[],rows:[{employeeIds:["e1"],date:"2026-10-23",slots:{fixed:["a","b"]}}],fileIds:[]}}])}});
    prisma.employee.findMany.mockResolvedValue([{id:"e1",code:"QA",fullName:"QA",departmentId:"d-sales",startDate:new Date("2026-01-01"),endDate:null,department:{id:"d-sales",name:"Kinh doanh",defaultShiftId:null}}]);
    const manager={...user,account:{...user.account!,effectivePermissionKeys:["permission.attendance-timesheets.manage"]}};
    const result=await service.schedule(manager,{from:"2026-10-23",to:"2026-10-23"});expect(result.employees[0].days[0]).toMatchObject({shiftId:"a",shiftIds:["a","b"],note:"QA two shifts",plan:{canEdit:true}});
    const readonly=await service.schedule(user,{from:"2026-10-23",to:"2026-10-23"});expect(readonly.employees[0].days[0].plan?.canEdit).toBe(false);
  });

  it.each([
    ["regular", "holiday", true, "L"],
    ["regular", "company_off", true, "N"],
    ["regular", "company_off", false, ""],
    ["rotating", "holiday", true, undefined],
    ["rotating", "company_off", false, undefined]
  ])("shows a %s plan on a %s day (paid: %s) as Trial does", async (category, type, paid, mark) => {
    const { service, prisma } = setup();
    const plan = { id: "plan", title: "QA", scope: { level: "department", departmentIds: ["d-sales"], employeeIds: [] }, updatedAt: new Date("2026-10-22"), config: { kind: "individual", category, mode: "range", from: "2026-10-22", to: "2026-10-23", cycle: 1, conditions: [], rows: [{ employeeIds: ["e1"], date: "2026-10-22", slots: { "2026-10-22": ["a"], "2026-10-23": ["a"] } }], fileIds: [] } };
    Object.assign(prisma, { shiftAssignmentPlan: { findMany: jest.fn().mockResolvedValue([plan]) } });
    prisma.holiday.findMany.mockResolvedValue([{ id: "h", date: day("2026-10-23"), name: "QA nghỉ", type, paid, annual: false, exceptional: false, createdAt: day("2026-01-01"), startMinute: null, endMinute: null, departmentIds: [], positionIds: [], jobTitleIds: [] }]);
    prisma.employee.findMany.mockResolvedValue([{ id: "e1", code: "QA", fullName: "QA", departmentId: "d-sales", startDate: new Date("2026-01-01"), endDate: null, department: { id: "d-sales", name: "Kinh doanh", defaultShiftId: null } }]);

    const [before, off] = (await service.schedule(user, { from: "2026-10-22", to: "2026-10-23" })).employees[0].days as Array<{ holiday?: unknown; shiftIds: string[] }>;

    expect(before.holiday).toBeUndefined();
    expect(off.holiday).toEqual(mark === undefined ? undefined : { name: "QA nghỉ", mark });
    expect(off.shiftIds).toEqual(["a"]);
  });
});
