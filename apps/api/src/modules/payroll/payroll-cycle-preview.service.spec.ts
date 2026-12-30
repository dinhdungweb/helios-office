import { Prisma } from "@prisma/client";
import type { AuditService } from "../../common/audit/audit.service";
import type { DataScopeService } from "../../common/data-scope/data-scope.service";
import type { PiiCipherService } from "../../common/pii/pii-cipher.service";
import type { PrismaService } from "../../common/prisma/prisma.service";
import type { AuthenticatedUser } from "../auth/auth.types";
import type { SalaryProfilesService } from "../salary-profiles/salary-profiles.service";
import type { RoleSalariesService } from "../salary-profiles/role-salaries.service";
import type { PayrollAttendanceSourceService } from "./payroll-attendance-source.service";
import { PayrollCyclePreviewService } from "./payroll-cycle-preview.service";
import type { PayrollPreviewColumnDto } from "./payroll-template-preview.dto";

const user: AuthenticatedUser = {
  sub: "admin", roles: [], claims: {},
  account: { id: "admin", email: "admin@helios.test", displayName: "Admin", employeeId: null, adminRole: "system_admin", accountStatus: "active", effectivePermissionKeys: [] }
};
const lockedPeriods = [
  { month: "2026-01", lockedAt: new Date("2026-02-02T00:00:00Z") },
  { month: "2026-02", lockedAt: new Date("2026-03-02T00:00:00Z") }
];
const day = (work: string, leave: string, overtimeMinutes: number) => ({
  workUnits: new Prisma.Decimal(work), paidLeaveUnits: new Prisma.Decimal(leave), overtimeMinutes
});
const input = { employeeId: "employee" };

const profileColumns: PayrollPreviewColumnDto[] = [
  { source: "system", key: "BASIC", label: "Lương cơ bản", value: "SALARY_TYPE_CB", aggregate: "last" },
  { source: "system", key: "CONG", label: "Công", value: "CAL_WORKDAY", aggregate: "sum" },
  { source: "formula", key: "KET_QUA", label: "Kết quả thử", value: "BASIC * CONG", aggregate: "sum" }
];

function setup(periods = lockedPeriods, days = [day("0.10", "0.30", 45), day("0.20", "0.25", 15)]) {
  const columns: PayrollPreviewColumnDto[] = [
    { source: "system", key: "CONG", label: "Công", value: "CAL_WORKDAY", aggregate: "sum" },
    { source: "formula", key: "KET_QUA", label: "Kết quả thử", value: "CONG * 100", aggregate: "sum" }
  ];
  const cycle = {
    status: "draft", periodStart: new Date("2026-01-01"), periodEnd: new Date("2026-02-28"),
    pinnedTemplate: {
      templateId: "template", number: 1,
      columns
    }
  };
  const tx = {
    payrollCycle: { findUnique: jest.fn().mockResolvedValue(cycle) },
    employee: { findFirst: jest.fn().mockResolvedValue({
      id: "employee", startDate: new Date("2026-01-30T17:00:00Z"), endDate: new Date("2026-01-31T17:00:00Z")
    }) },
    attendancePolicy: { findUnique: jest.fn().mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", mobileSalaryFromMain: true }) },
    attendancePeriod: { findMany: jest.fn().mockResolvedValue(periods) },
    attendanceDay: { findMany: jest.fn().mockResolvedValue(days.map((row, index) => ({
      ...row, workDate: new Date(index === 0 ? "2026-01-31" : "2026-02-01")
    }))) },
    salaryProfile: { findMany: jest.fn().mockResolvedValue([
      { id: "replacement", effectiveFrom: new Date("2026-02-01"), effectiveTo: null, lines: [{ amount: "200" }] },
      { id: "replaced", effectiveFrom: new Date("2026-02-01"), effectiveTo: new Date("2026-01-31"), lines: [{ amount: "999" }] },
      { id: "previous", effectiveFrom: new Date("2026-01-01"), effectiveTo: new Date("2026-01-31"), lines: [{ amount: "100" }] }
    ]) },
    payrollSecondaryAssignment: { findMany: jest.fn().mockResolvedValue([]) },
    auditLog: { create: jest.fn() }
  };
  const prisma = { $transaction: jest.fn(async (work: (transaction: typeof tx) => unknown) => work(tx)) };
  const audit = { contextFields: () => ({}) };
  const scopes = { resolve: jest.fn(), employeeWhere: jest.fn().mockReturnValue({ departmentId: "department" }) };
  const salaryAccess = { access: jest.fn().mockResolvedValue({ canView: true }) };
  const pii = { decryptAmount: jest.fn((value: string) => Number(value)) };
  const roles = { mobileSalaryAt: jest.fn().mockResolvedValue(BigInt(0)), concurrentSalaryAt: jest.fn().mockResolvedValue(BigInt(0)) };
  const attendance = { refresh: jest.fn() };
  return {
    tx, cycle, salaryAccess, pii, roles, attendance,
    service: new PayrollCyclePreviewService(
      prisma as unknown as PrismaService, audit as AuditService, scopes as unknown as DataScopeService,
      salaryAccess as unknown as SalaryProfilesService, pii as unknown as PiiCipherService,
      roles as unknown as RoleSalariesService, attendance as unknown as PayrollAttendanceSourceService
    )
  };
}

it("uses the current figures of a month that is still open and counts days without a result as zero", async () => {
  const { service, tx, attendance } = setup([lockedPeriods[0]]);
  const full = await service.preview(user, "cycle", input);
  expect(attendance.refresh).toHaveBeenCalledWith(user, "cycle", ["employee"]);
  expect(full.sources).toEqual([{ month: "2026-01", lockedAt: "2026-02-02T00:00:00.000Z" }, { month: "2026-02", lockedAt: null }]);
  const [january] = await tx.attendanceDay.findMany();
  tx.attendanceDay.findMany.mockResolvedValue([january]);
  const partial = await service.preview(user, "cycle", input);
  expect(partial.result.totals.CONG).toBe("0.1");
  expect([partial.from, partial.to]).toEqual([full.from, full.to]);
});

it("uses effective profiles in date order and ignores a profile replaced on its first day", async () => {
  const { service, cycle, pii, tx } = setup();
  cycle.pinnedTemplate.columns = profileColumns;
  const preview = await service.preview(user, "cycle", input);
  expect(preview.result.segments.map(({ KET_QUA }) => KET_QUA)).toEqual(["10", "40"]);
  expect(preview.result.totals.KET_QUA).toBe("50");
  expect(preview.salarySegments.map(({ profileId }) => profileId)).toEqual(["previous", "replacement"]);
  expect(pii.decryptAmount.mock.calls.map(([amount]) => amount)).toEqual(["100", "200"]);
  expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({
    afterValue: expect.objectContaining({ salarySegments: preview.salarySegments })
  }) });
});

it("CT-16 respects expiry between payroll days, preserves the last day and consumes a valid replacement only", async () => {
  const { service, cycle, tx } = setup();
  cycle.pinnedTemplate.columns = profileColumns;
  const policy = { excludeExpiredSalary: false };
  const contract = {
    id: "contract", employeeId: input.employeeId, status: "active", appendices: [],
    startDate: new Date("2026-01-01"), endDate: new Date("2026-01-31"), terminatedAt: null
  };
  const profile = {
    id: "salary", sourceType: "contract", sourceId: contract.id, employeeId: input.employeeId,
    effectiveFrom: contract.startDate, effectiveTo: null, lines: [{ amount: "1000000" }]
  };
  Object.assign(tx, {
    contractPolicy: { findUnique: jest.fn().mockResolvedValue(policy) },
    contract: { findMany: jest.fn().mockResolvedValue([contract]) }
  });
  tx.salaryProfile.findMany.mockResolvedValue([profile]);
  const previous = await service.preview(user, "cycle", input);
  expect(previous.result.totals.KET_QUA).toBe("300000");
  policy.excludeExpiredSalary = true;
  await expect(service.preview(user, "cycle", input)).rejects.toThrow("Chưa có hồ sơ lương hiệu lực ngày 2026-02-01.");
  tx.salaryProfile.findMany.mockResolvedValue([
    { ...profile, id: "manual", sourceType: "manual", sourceId: null, effectiveFrom: new Date("2026-02-01"), lines: [{ amount: "2000000" }] },
    profile
  ]);
  const updated = await service.preview(user, "cycle", input);
  expect(updated.salarySegments.map(row => row.profileId)).toEqual(["salary", "manual"]);
  expect(updated.result.totals.KET_QUA).toBe("500000");
});

it("requires access to the salary record for automatic amounts while preserving manual preview", async () => {
  const { service, cycle, salaryAccess, tx } = setup();
  cycle.pinnedTemplate.columns = profileColumns;
  salaryAccess.access.mockResolvedValue({ canView: false });
  await expect(service.preview(user, "cycle", input)).rejects.toThrow("cần quyền xem hồ sơ lương");
  expect(tx.salaryProfile.findMany).not.toHaveBeenCalled();
  const manual = await service.preview(user, "cycle", { ...input, basicSalary: "100" });
  expect(manual.result.totals.KET_QUA).toBe("30");
  expect(tx.salaryProfile.findMany).not.toHaveBeenCalled();
});

it("reports gaps in the salary timeline and does not repeat imported amounts across profiles", async () => {
  const { service, cycle, tx } = setup();
  cycle.pinnedTemplate.columns = [...profileColumns, { source: "import", key: "PHU", label: "Phụ cấp thử", aggregate: "sum" }];
  await expect(service.preview(user, "cycle", { ...input, importedValues: { PHU: "9" } })).rejects.toThrow("Nhập giá trị theo ngày bắt đầu");
  const preview = await service.preview(user, "cycle", {
    ...input, importsBySegment: { "2026-01-31": { PHU: "4" }, "2026-02-01": { PHU: "5" } }
  });
  expect(preview.result.totals.PHU).toBe("9");
  tx.salaryProfile.findMany.mockResolvedValue([]);
  await expect(service.preview(user, "cycle", input)).rejects.toThrow("Chưa có hồ sơ lương hiệu lực ngày 2026-01-31");
});

it("reports a missing day instead of counting it as zero", async () => {
  const { service, tx } = setup(lockedPeriods, [day("0.10", "0.30", 45)]);
  await expect(service.preview(user, "cycle", input)).rejects.toThrow("còn thiếu 1 ngày");
  expect(tx.auditLog.create).not.toHaveBeenCalled();
});

it("uses the pinned formula, reads only days of employment, and excludes amounts from the audit", async () => {
  const { service, tx } = setup();
  const preview = await service.preview(user, "cycle", input);
  expect(preview.result.totals.KET_QUA).toBe("30");
  expect(preview.attendance).toEqual({ CAL_WORKDAY: "0.3", PAID_LEAVE_UNITS: "0.55", OVERTIME_MINUTES: "60" });
  expect(tx.employee.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: {
    AND: [{ id: "employee" }, { departmentId: "department" }]
  } }));
  expect(tx.attendanceDay.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: {
    employeeId: "employee", workDate: { gte: new Date("2026-01-31"), lte: new Date("2026-02-01") }
  } }));
  expect(tx.auditLog.create).toHaveBeenCalledWith({ data: {
    actorId: null, actorAccountId: "admin", action: "payroll_cycle.preview", entityType: "PayrollCycle", entityId: "cycle",
    afterValue: {
      employeeId: "employee", template: { id: "template", version: 1 },
      sources: lockedPeriods.map(({ month, lockedAt }) => ({ month, lockedAt: lockedAt.toISOString() })),
      from: "2026-01-31", to: "2026-02-01"
    }
  } });
});

describe("AT-54 Lương lưu động (SALARY_TYPE_LD)", () => {
  const mobileColumns: PayrollPreviewColumnDto[] = [
    { source: "system", key: "LD", label: "Lương lưu động", value: "SALARY_TYPE_LD", aggregate: "last" },
    { source: "system", key: "CONG", label: "Công", value: "CAL_WORKDAY", aggregate: "sum" },
    { source: "formula", key: "KET_QUA", label: "Kết quả thử", value: "LD * CONG", aggregate: "sum" }
  ];
  it("equals the basic salary of each profile segment when the policy takes it from the main salary", async () => {
    const { service, cycle, roles } = setup();
    cycle.pinnedTemplate.columns = mobileColumns;
    const preview = await service.preview(user, "cycle", input);
    expect(preview.result.segments.map(({ LD }) => LD)).toEqual(["100", "200"]);
    expect(roles.mobileSalaryAt).not.toHaveBeenCalled();
  });
  it("reads the profile's mobile salary at each segment end when off, 0 when none is set", async () => {
    const { service, cycle, roles, tx } = setup();
    cycle.pinnedTemplate.columns = mobileColumns;
    tx.attendancePolicy.findUnique.mockResolvedValue({ timezone: "Asia/Ho_Chi_Minh", mobileSalaryFromMain: false });
    roles.mobileSalaryAt.mockResolvedValue(BigInt(0));
    const none = await service.preview(user, "cycle", input);
    expect(none.result.totals.KET_QUA).toBe("0");
    expect(tx.salaryProfile.findMany).not.toHaveBeenCalled();
    roles.mobileSalaryAt.mockResolvedValue(BigInt(300));
    const set = await service.preview(user, "cycle", input);
    expect(set.result.totals.KET_QUA).toBe("90");
    expect(roles.mobileSalaryAt).toHaveBeenCalledWith(tx, "employee", "2026-02-01");
  });
});

describe("AT-49 Lương theo phòng ban kiêm nhiệm", () => {
  const on = { timezone: "Asia/Ho_Chi_Minh", mobileSalaryFromMain: true, concurrentSalaryByDepartment: true, timesheetSplit: ["department_position"] };
  function concurrentSetup() {
    const context = setup();
    context.cycle.pinnedTemplate.columns = profileColumns;
    Object.assign(context.cycle, { application: { departments: ["Kho"], positions: [], restricted: false, departmentIds: ["kho"] } });
    context.tx.employee.findFirst.mockResolvedValue({ id: "employee", startDate: new Date("2026-01-30T17:00:00Z"), endDate: new Date("2026-01-31T17:00:00Z"), departmentId: "main" });
    context.tx.payrollSecondaryAssignment.findMany.mockResolvedValue([{ departmentId: "kho" }]);
    context.roles.concurrentSalaryAt.mockResolvedValue(BigInt(500));
    return context;
  }
  it("pays the concurrent salary on a cycle filtered to the concurrent department", async () => {
    const { service, tx, roles } = concurrentSetup();
    tx.attendancePolicy.findUnique.mockResolvedValue(on);
    const preview = await service.preview(user, "cycle", input);
    expect(preview.result.segments.map(({ BASIC }) => BASIC)).toEqual(["500", "500"]);
    expect(roles.concurrentSalaryAt).toHaveBeenCalledWith(tx, "employee", ["kho"], "2026-02-01");
  });
  it("keeps the main salary when off or without the department split", async () => {
    const { service, tx, roles } = concurrentSetup();
    tx.attendancePolicy.findUnique.mockResolvedValue({ ...on, concurrentSalaryByDepartment: false });
    expect((await service.preview(user, "cycle", input)).result.segments.map(({ BASIC }) => BASIC)).toEqual(["100", "200"]);
    tx.attendancePolicy.findUnique.mockResolvedValue({ ...on, timesheetSplit: [] });
    expect((await service.preview(user, "cycle", input)).result.segments.map(({ BASIC }) => BASIC)).toEqual(["100", "200"]);
    expect(roles.concurrentSalaryAt).not.toHaveBeenCalled();
  });
});

it("calculates selected-template payroll from its frozen computed values, not live days or the global close", async()=>{
 const {service,cycle,tx}=setup([]);
 Object.assign(cycle,{application:{source:"attendance",attendanceTemplate:{version:1,templateId:"attendance-template",name:"QA",month:"2026-01",lockedAt:"2026-02-02T00:00:00Z",from:"2026-01-31",to:"2026-02-01",rows:[{employeeId:"employee",from:"2026-01-31",to:"2026-02-01",standardUnits:26,computed:{CAL_WORKDAY:3,CAL_WORKMINUTE_OVERTIME:120},days:[{date:"2026-01-31",workUnits:0.1,paidLeaveUnits:0,overtimeMinutes:0,workedMinutes:60,status:"present",holidayType:null,computed:{CAL_WORKDAY:1,CAL_WORKMINUTE_OVERTIME:60}},{date:"2026-02-01",workUnits:0.2,paidLeaveUnits:0,overtimeMinutes:0,workedMinutes:60,status:"present",holidayType:null,computed:{CAL_WORKDAY:2,CAL_WORKMINUTE_OVERTIME:60}}]}]}}});
 const preview=await service.preview(user,"cycle",input);
 expect(preview.attendance).toEqual({CAL_WORKDAY:"3",PAID_LEAVE_UNITS:"0",OVERTIME_MINUTES:"120"});
 expect(preview.result.totals.KET_QUA).toBe("300");
 expect(preview.sources).toEqual([{templateId:"attendance-template",month:"2026-01",lockedAt:"2026-02-02T00:00:00Z",from:"2026-01-31",to:"2026-02-01"}]);
 expect(tx.attendancePeriod.findMany).not.toHaveBeenCalled();expect(tx.attendanceDay.findMany).not.toHaveBeenCalled();
 cycle.pinnedTemplate.columns=profileColumns;
 const split=await service.preview(user,"cycle",input);
 expect(split.result.segments.map(row=>row.KET_QUA)).toEqual(["100","400"]);expect(split.result.totals.KET_QUA).toBe("500");
});
