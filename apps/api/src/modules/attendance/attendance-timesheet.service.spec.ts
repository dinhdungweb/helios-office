import { Prisma } from "@prisma/client";
import { standardFor } from "./engine/standard-workdays";
import type { AuthenticatedUser } from "../auth/auth.types";
import { AttendanceTimesheetService } from "./attendance-timesheet.service";

const user: AuthenticatedUser = {
  sub: "kc-1",
  roles: [],
  claims: {},
  account: { id: "acc-hr", email: "hr@helios.test", displayName: "HR", employeeId: "emp-hr", adminRole: "user", accountStatus: "active", effectivePermissionKeys: [] }
};
const day = (date: string) => new Date(`${date}T00:00:00.000Z`);
const result = (date: string, overrides: Record<string, unknown>) => ({
  id: `r-${date}`,
  employeeId: "e1",
  workDate: day(date),
  status: "on_time",
  checkIn: null,
  checkOut: null,
  workedMinutes: 480,
  workUnits: new Prisma.Decimal(1),
  paidLeaveUnits: new Prisma.Decimal(0),
  lateMinutes: 0,
  earlyMinutes: 0,
  outsideShiftMinutes: 0,
  nightMinutes: 0,
  flags: [],
  shift: { code: "HC", color: "#2563eb" },
  ...overrides
});

function setup(timesheetSplit:string[] = []) {
  const prisma = {
    employee: {
      count: jest.fn().mockResolvedValue(2),
      findMany: jest.fn().mockResolvedValue([
        { id: "e1", code: "HL-003", fullName: "Khang", startDate: new Date("2020-01-01T00:00:00+07:00"), endDate: null, department: { id: "d1", name: "Bán hàng", defaultShiftId: null } },
        // Joined on 21/10: earlier days carry no shift and do not count towards the standard.
        { id: "e2", code: "HL-009", fullName: "Mới", startDate: new Date("2026-10-21T00:00:00+07:00"), endDate: null, department: { id: "d1", name: "Bán hàng", defaultShiftId: null } }
      ])
    },
    attendanceRecalcJob: { findMany: jest.fn().mockResolvedValue([]) },
    attendanceDay: {
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([
        result("2026-10-19", { status: "absent", workedMinutes: 0, workUnits: new Prisma.Decimal(0) }),
        result("2026-10-20", { status: "late", lateMinutes: 12, workedMinutes: 468, workUnits: new Prisma.Decimal("0.98"), flags: ["adjusted"] }),
        result("2026-10-21", { status: "early_leave", earlyMinutes: 30, workedMinutes: 450, workUnits: new Prisma.Decimal("0.94"), nightMinutes: 60 }),
        result("2026-10-16", { status: "missing_checkout", workedMinutes: 0, workUnits: new Prisma.Decimal(0), flags: ["needs_explanation"] })
      ])
    },
    leaveType: { findMany: jest.fn().mockResolvedValue([]) },
    attendanceAdjustment: { findMany: jest.fn().mockResolvedValue([]) },
    leaveBalance: { findMany: jest.fn().mockResolvedValue([]) },
    request: { findMany: jest.fn().mockResolvedValue([]) },
    employeeWorkHistory: { findMany: jest.fn().mockResolvedValue([]) },
    shiftAssignment: { findMany: jest.fn().mockResolvedValue([]) },
    holiday: { findMany: jest.fn().mockResolvedValue([{ date: day("2026-10-30"), name: "Nghỉ công ty", type: "company_off", paid: true }]) },
    shift: { findMany: jest.fn().mockResolvedValue([{ id: "hc", code: "HC", color: "#2563eb", type: "fixed", startMinute: 480, endMinute: 1020, breakStartMinute: 720, breakEndMinute: 780, requiredMinutes: null, workUnits: new Prisma.Decimal(1) }]) }
  };
  const dataScope = {
    resolve: jest.fn().mockResolvedValue({ level: "department", departmentIds: ["d1"], employeeIds: [] }),
    employeeWhere: jest.fn().mockReturnValue({ departmentId: { in: ["d1"] } })
  };
  const calculation = { getPolicy: jest.fn().mockResolvedValue({ timesheetSplit, timezone: "Asia/Ho_Chi_Minh", defaultShiftId: "hc", workWeekdays: [1, 2, 3, 4, 5] }) };
  const confirmations = {
    byEmployee: jest.fn().mockResolvedValue(new Map([["e1", { status: "confirmed" }]])),
    counts: jest.fn().mockResolvedValue({ people: 2, confirmed: 1, feedback: 0, pending: 1 })
  };
  const standards = { resolverFor: jest.fn().mockResolvedValue((_target: unknown, schedule: { units: number; minutes: number }) => standardFor(null, "2026-10", schedule, 8)) };
  const periods = { assertOpen: jest.fn(), assertRangeOpen: jest.fn(), view: jest.fn().mockResolvedValue({ month: "2026-10", status: "open" }) };
  return { service: new AttendanceTimesheetService(prisma as never, dataScope as never, calculation as never, periods as never, confirmations as never, standards as never), prisma };
}

describe("AttendanceTimesheetService (AT-16)", () => {
  beforeEach(() => jest.useFakeTimers({ now: new Date("2026-10-22T10:00:00+07:00") }));
  afterEach(() => jest.useRealTimers());

  it("builds one row per person with a cell per day and month totals", async () => {
    const { service, prisma } = setup();

    const sheet = await service.monthly(user, { month: "2026-10", departmentId: "d1", page: 1, limit: 50 });

    expect(sheet).toMatchObject({ month: "2026-10", from: "2026-10-01", to: "2026-10-31", today: "2026-10-22", total: 2 });
    expect(sheet.dates).toHaveLength(31);
    expect(sheet.dates[29]).toEqual({ date: "2026-10-30", weekday: 5, holiday: { name: "Nghỉ công ty", type: "company_off" } });
    expect(prisma.employee.findMany.mock.calls[0][0].where.AND[0]).toEqual({ departmentId: { in: ["d1"] } });

    const [khang, newcomer] = sheet.items;
    const cell = (date: string) => khang.cells.find((item) => item.date === date)!;
    expect(cell("2026-10-20")).toMatchObject({ id: "r-2026-10-20", status: "late", workUnits: 0.98, lateMinutes: 12, adjusted: true });
    expect(cell("2026-10-16")).toMatchObject({ status: "missing_checkout", needsExplanation: true });
    // A future working day shows the scheduled shift only.
    expect(cell("2026-10-27")).toMatchObject({ id: null, status: null, shiftCode: "HC" });
    expect(cell("2026-10-25")).toMatchObject({ status: null, shiftCode: null });

    expect(khang.totals).toEqual({
      lateCount: 1,
      lateMinutes: 12,
      earlyCount: 1,
      earlyMinutes: 30,
      missingPunchCount: 1,
      absentDays: 1,
      shiftUnits: 1.92,
      holidayUnits: 0,
      paidLeaveUnits: 0,
      unpaidLeaveUnits: 0,
      nightHours: 1,
      outsideHours: 0,
      overtimeByKind: { normalDay: 0, normalNight: 0, restDay: 0, restNight: 0, holidayDay: 0, holidayNight: 0 },
      overtimeHours: 0,
      // 22 working weekdays in October 2026, less the company day off on 30/10.
      standardUnits: 21,
      standardHours: 168,
      standardMode: "schedule",
      standardRule: null,
      workedHours: 15.3,
      totalUnits: 1.92,
      workingDays: 4
    });
    expect(newcomer.cells.find((item) => item.date === "2026-10-20")!.shiftCode).toBeNull();
    expect(newcomer.totals.standardUnits).toBe(7);
  });

  it("returns the real position and distinguishes days before employment from rest days", async () => {
    const { service, prisma } = setup();
    const people = await prisma.employee.findMany();
    prisma.employee.findMany.mockResolvedValue(people.map((person: Record<string, unknown>, index: number) => ({ ...person, position: index === 0 ? { id: "p1", name: "Nhân viên bán hàng" } : null })));
    const sheet = await service.monthly(user, { month: "2026-10", limit: 30 });
    expect(prisma.employee.findMany.mock.calls[1][0].select.position).toEqual({ select: { id: true, name: true } });
    expect(sheet.items[0].employee.position).toEqual({ id: "p1", name: "Nhân viên bán hàng" });
    expect(sheet.items[1].employee.position).toBeNull();
    expect(sheet.departments).toEqual([{ id: "d1", name: "Bán hàng" }]);
    expect(prisma.employee.findMany.mock.calls[2][0].where.AND[0]).toEqual({ departmentId: { in: ["d1"] } });
    expect(sheet.items[1].cells.find((cell) => cell.date === "2026-10-20")).toMatchObject({ employed: false, shiftCode: null });
    expect(sheet.items[1].cells.find((cell) => cell.date === "2026-10-25")).toMatchObject({ employed: true, shiftCode: null });
  });

  it("separates paid leave from holiday pay without changing payable totals", async () => {
    const { service, prisma } = setup();
    prisma.leaveType.findMany.mockResolvedValue([{ code: "annual", name: "Phép năm", paid: true, status: "active" }, { code: "unpaid", name: "Không lương", paid: false, status: "active" }]);
    prisma.attendanceDay.findMany.mockResolvedValue([
      result("2026-10-19", { status: "leave", workedMinutes: 0, workUnits: new Prisma.Decimal(0), paidLeaveUnits: new Prisma.Decimal(1) }),
      result("2026-10-20", { status: "leave", workedMinutes: 0, workUnits: new Prisma.Decimal(0) }),
      result("2026-10-21", { status: "holiday", holidayType: "holiday", workedMinutes: 0, workUnits: new Prisma.Decimal(0), paidLeaveUnits: new Prisma.Decimal(1) })
    ]);
    prisma.attendanceAdjustment.findMany.mockResolvedValue([
      { employeeId: "e1", workDate: day("2026-10-19"), workUnits: 1, paid: true, sourceRequestId: "paid" },
      { employeeId: "e1", workDate: day("2026-10-20"), workUnits: 1, paid: false, sourceRequestId: "unpaid" }
    ]);
    prisma.request.findMany.mockResolvedValue([
      { id: "paid", requesterId: "e1", status: "approved", type: "leave", payload: { leaveTypeCode: "annual", leaveTypeName: "Phép năm" } },
      { id: "unpaid", requesterId: "e1", status: "approved", type: "leave", payload: { leaveTypeCode: "unpaid", leaveTypeName: "Không lương" } }
    ]);
    const sheet = await service.monthly(user, { month: "2026-10" });
    expect(sheet.items[0].totals).toMatchObject({ holidayUnits: 1, paidLeaveUnits: 1, unpaidLeaveUnits: 1, totalUnits: 2, absentDays: 0 });
    expect(sheet.items[0].leaveTotals).toEqual({ annual: 1, unpaid: 1 });
    expect(sheet.items[0].cells.find(c => c.date === "2026-10-19")).toMatchObject({ paidLeaveUnits: 1, holidayUnits: 0, leavePaidUnits: 1 });
    expect(sheet.items[1].leaveTotals).toEqual({ annual: 0, unpaid: 0 });
  });

  it("rejects a malformed month", async () => {
    await expect(setup().service.monthly(user, { month: "2026-13" })).rejects.toThrow("Tháng phải có dạng");
  });
});

it("splits the monthly sheet and export on a change of shift type, without splitting for weekends",async()=>{
  const {service,prisma}=setup(["shift_type"]);
  const fixed=(await prisma.shift.findMany())[0];
  prisma.shift.findMany.mockResolvedValue([fixed,{...fixed,id:"flex",code:"FL",type:"flexible"}]);
  // The same shift may be part of either category. On the 19th a newer
  // rotating plan wins, the flexible assignment on the 21st is still regular.
  prisma.shiftAssignment.findMany.mockResolvedValue([{employeeId:"e1",date:day("2026-10-21"),shiftId:"flex",updatedAt:new Date()}]);
  Object.assign(prisma,{shiftAssignmentPlan:{findMany:jest.fn().mockResolvedValue([{
    id:"plan",title:"QA",scope:{level:"company"},updatedAt:new Date(),config:{
      from:"2026-10-01",kind:"individual",category:"rotating",mode:"fixed",conditions:[],
      rows:[{employeeIds:["e1"],date:"2026-10-19",slots:{fixed:["hc"]}}]
    }
  }])}});
  const monthly=await service.monthly(user,{month:"2026-10",page:1,limit:50});
  const full=await service.fullMonth({level:"department",departmentIds:["d1"],employeeIds:[]},{month:"2026-10"});
  for(const result of [monthly,full]){
    const rows=result.items.filter(r=>r.employee.id==="e1");
    expect(rows.map(row=>row.segment?.from)).toEqual(["2026-10-01","2026-10-19","2026-10-20"]);
    expect(rows.reduce((sum,row)=>sum+row.totals.absentDays,0)).toBe(1);
    expect(result.items.filter(row=>row.employee.id==="e2")).toHaveLength(1);
  }
});

it("splits allowance rows on effective component changes only, without exporting salary",async()=>{
  const {service,prisma}=setup(["salary"]);
  Object.assign(service,{pii:{decryptAmount:(value:string)=>Number(value)}});
  Object.assign(prisma,{salaryProfile:{findMany:jest.fn().mockResolvedValue(["123456","123456","654321"].map((amount,i)=>({
    employeeId:"e1",effectiveFrom:day(["2026-10-01","2026-10-16","2026-10-20"][i]),effectiveTo:null,
    lines:[{amount,component:{id:"phone",kind:"allowance"}}]
  })))}});
  prisma.employeeWorkHistory.findMany.mockResolvedValue([{employeeId:"e1",kind:"salary_change",effectiveDate:day("2026-10-16")}]);
  const sheet=await service.monthly(user,{month:"2026-10"});
  expect(sheet.items.filter(r=>r.employee.id==="e1").map(r=>r.segment?.from)).toEqual(["2026-10-01","2026-10-20"]);
  expect(JSON.stringify(sheet)).not.toMatch(/123456|654321/);
});
