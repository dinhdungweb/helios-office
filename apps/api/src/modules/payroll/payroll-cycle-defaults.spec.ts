import { PayrollCyclesService } from "./payroll-cycles.service";
import type { AuthenticatedUser } from "../auth/auth.types";

const actor: AuthenticatedUser = { sub: "admin", roles: [], claims: {}, account: null };
const defaults = { keyword: "LUONG_QA", source: "attendance", departmentIds: ["dept"], positionIds: ["position"],
  managerIds: ["manager"], followerIds: [], showPayslip: false, description: "Theo mẫu", payrollMethod: "day_work" };
function setup() {
  const pinned = { name: "Mẫu QA", columns: [{ key: "THUC_LINH", source: "formula" }], configuration: defaults };
  const tx = { $queryRaw: jest.fn().mockResolvedValueOnce([{ currentVersion: 1, archivedAt: null }])
    .mockResolvedValue([{ lockedAt: new Date("2026-12-01") }]),
    payrollTemplateVersion: { findUniqueOrThrow: jest.fn().mockResolvedValue(pinned) },
    department: { findMany: jest.fn().mockResolvedValue([{ id: "dept", name: "QA" }]) },
    jobPosition: { findMany: jest.fn().mockResolvedValue([{ id: "position", name: "QA position" }]) },
    employee: { findMany: jest.fn().mockResolvedValue([{ id: "employee" }]) },
    payrollCycle: { create: jest.fn().mockResolvedValue({ id: "cycle" }) },
    adminSetting: { findUnique: jest.fn().mockResolvedValue(null) }, auditLog: { create: jest.fn() }
  };
  const prisma = { $transaction: jest.fn(async work => work(tx)), payrollTemplateVersion: { findUnique: jest.fn(async () => pinned) } };
  const attendance = { open: jest.fn() };
  const scopes = { resolve: jest.fn().mockResolvedValue({ level: "company" }), employeeWhere: jest.fn().mockReturnValue({}) };
  const service = new PayrollCyclesService(prisma as never, { contextFields: () => ({}) } as never, scopes as never, {} as never, attendance as never);
  return { service, tx, pinned, attendance };
}
const input = { templateId: "template", templateVersion: 1, month: "2026-11" };

it("inherits the pinned version's source, people settings, payslip flag and explicit output keywords", async () => {
  const { service, tx } = setup(); await service.create(actor, input);
  expect(tx.payrollCycle.create.mock.calls[0][0].data).toMatchObject({
    templateVersion: 1, configurationKeyword: "LUONG_QA", showPayslip: false,
    configuration: { description: "Theo mẫu", managerIds: ["manager"], followerIds: [], payrollMethod: "day_work" },
    application: { source: "attendance", departments: ["QA"], positions: ["QA position"] },
    calculationOutputs: { netKey: "THUC_LINH", grossKey: null },
    members: { createMany: { data: [{ employeeId: "employee" }] } }
  });
});

it("creates from an attendance month that is not locked yet, like 1Office", async () => {
  const { service, tx } = setup(); tx.$queryRaw.mockReset().mockResolvedValueOnce([{ currentVersion: 1, archivedAt: null }]).mockResolvedValue([]);
  await service.create(actor, input);
  const data = tx.payrollCycle.create.mock.calls[0][0].data;
  expect(data.members.createMany.data).toEqual([{ employeeId: "employee" }]);
  expect(data.lockedAttendanceAt).toBeUndefined();
});

it("stores the current figures of a board that is still open", async () => {
  const { service, tx, pinned, attendance } = setup();
  Object.assign(pinned, { configuration: { ...defaults, attendanceTemplateId: "attendance-template" } });
  const row = { employeeId: "employee", from: "2026-11-01", to: "2026-11-30", standardUnits: 21, computed: { CAL_WORKDAY: 4 }, days: [] };
  attendance.open.mockResolvedValue({ version: 1, templateId: "attendance-template", name: "QA", month: "2026-11", lockedAt: null, from: row.from, to: row.to, rows: [row, { ...row, employeeId: "other" }] });
  Object.assign(tx, { attendanceTemplate: { findFirst: jest.fn().mockResolvedValue({ id: "attendance-template", name: "QA", createdById: "admin", viewerRules: [] }) },
    attendanceTemplatePeriod: { findUnique: jest.fn().mockResolvedValue(null) } });
  const user = { ...actor, account: { id: "admin", adminRole: "system_admin" } } as AuthenticatedUser;
  await service.create(user, input);
  expect(attendance.open).toHaveBeenCalledWith(user, "attendance-template", "2026-11");
  const data = tx.payrollCycle.create.mock.calls[0][0].data;
  expect(data.application.attendanceTemplate).toMatchObject({ lockedAt: null, rows: [row] });
  expect(data.lockedAttendanceAt).toBeUndefined();
});

it("allows an explicit manual cycle without silently adding every employee from template filters", async () => {
  const { service, tx } = setup(); await service.create(actor, { ...input, source: "manual" });
  expect(tx.employee.findMany).not.toHaveBeenCalled();
  expect(tx.payrollCycle.create.mock.calls[0][0].data.members).toBeUndefined();
});

it("keeps an old unconfigured template manual and does not invent an output column", async () => {
  const { service, tx, pinned } = setup(); Object.assign(pinned, { configuration: null, columns: [{ key: "NET" }] });
  await service.create(actor, input);
  const data = tx.payrollCycle.create.mock.calls[0][0].data;
  expect(data.application).toBeUndefined(); expect(data.configuration).toBeUndefined();
  expect(data.calculationOutputs).toBeUndefined();
});

it("pins a selected closed template and its readable membership without requiring the company period",async()=>{
 const {service,tx,pinned}=setup();
 Object.assign(pinned,{configuration:{...defaults,attendanceTemplateId:"attendance-template"}});
 Object.assign(tx,{attendanceTemplate:{findFirst:jest.fn().mockResolvedValue({id:"attendance-template",name:"QA attendance",createdById:"admin",viewerRules:[]})},attendanceTemplatePeriod:{findUnique:jest.fn().mockResolvedValue({lockedAt:new Date("2026-12-01"),from:new Date("2026-11-01"),to:new Date("2026-11-30"),employeeIds:["employee"],snapshot:{from:"2026-11-01",to:"2026-11-30",items:[{employee:{id:"employee"},segment:null,aggregates:{standardUnits:26},calculatedCore:{CAL_WORKDAY:22},cells:[]}]}})}});
 await service.create({...actor,account:{id:"admin",adminRole:"system_admin"}} as AuthenticatedUser,input);
 const data=tx.payrollCycle.create.mock.calls[0][0].data;
 expect(data.application.attendanceTemplate).toMatchObject({templateId:"attendance-template",month:"2026-11",name:"QA attendance",rows:[{employeeId:"employee",computed:{CAL_WORKDAY:22}}]});
 expect(data.lockedAttendanceAt).toEqual(new Date("2026-12-01"));
 expect(tx.$queryRaw).toHaveBeenCalledTimes(2);
 expect(tx.employee.findMany.mock.calls[1][0].where.AND).toContainEqual({id:{in:["employee"]}});
});

it("takes the departments under a chosen parent", async () => {
  const { service, tx } = setup();
  tx.department.findMany.mockResolvedValueOnce([{ id: "dept", name: "QA" }])
    .mockResolvedValueOnce([{ id: "dept", parentId: null }, { id: "team", parentId: "dept" }, { id: "squad", parentId: "team" }, { id: "other", parentId: null }]);
  await service.create(actor, input);
  expect(tx.employee.findMany.mock.calls[0][0].where.AND).toContainEqual({ departmentId: { in: ["dept", "team", "squad"] } });
  expect(tx.payrollCycle.create.mock.calls[0][0].data.application).toMatchObject({ departments: ["QA"], departmentIds: ["dept", "team", "squad"] });
});
