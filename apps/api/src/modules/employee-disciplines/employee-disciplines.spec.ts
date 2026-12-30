import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EmployeeDisciplinesService } from "./employee-disciplines.service";

const input = {
  penaltyId: "catalog-1", decisionNumber: "kl-1", decisionDate: "2026-12-01", effectiveDate: "2026-12-02",
  reason: "Lý do riêng", compensation: 50000, execution: "settled" as const
};

function setup({ self = false, grant = true, inScope = true, salaryAccess = true, active = true } = {}) {
  const user = { account: { id: "acct", employeeId: self ? "target" : "other", adminRole: "user" } } as AuthenticatedUser;
  const tx = {
    employee: { findUnique: jest.fn().mockResolvedValue({ id: "target", departmentId: "sales" }) },
    employeeDiscipline: {
      create: jest.fn().mockResolvedValue({ id: "record" }),
      findMany: jest.fn().mockResolvedValue([{
        ...input, id: "record", penaltyId: null, penaltyName: "Hình thức cũ",
        decisionDate: new Date(input.decisionDate), effectiveDate: new Date(input.effectiveDate), compensation: "encrypted"
      }])
    },
    internalPenalty: {
      findFirst: jest.fn().mockResolvedValue(active ? { id: input.penaltyId, violation: "Hình thức đã chọn" } : null),
      findMany: jest.fn().mockResolvedValue([{ id: input.penaltyId, violation: "Hình thức mới" }])
    },
    auditLog: { create: jest.fn() }
  };
  const prisma = { ...tx, $transaction: jest.fn(async (run: (client: typeof tx) => unknown) => run(tx)) };
  const scope = {
    grantsFor: jest.fn().mockResolvedValue(grant ? [{}] : []),
    resolve: jest.fn().mockResolvedValue({ level: "department", departmentIds: inScope ? ["sales"] : [], employeeIds: [] })
  };
  const salary = { access: jest.fn().mockResolvedValue({ canView: self || salaryAccess, canManage: salaryAccess }) };
  const pii = { encryptAmount: jest.fn().mockReturnValue("encrypted"), decryptAmount: jest.fn().mockReturnValue(input.compensation) };
  const service = new EmployeeDisciplinesService(prisma as never, scope as never, salary as never, pii as never, { contextFields: () => ({}) } as never);
  return { service, user, tx, pii };
}

describe("Employee disciplines", () => {
  it("snapshots the active catalog name and audits the record without compensation or reason", async () => {
    const { service, user, tx } = setup();
    await expect(service.create(user, "target", input)).resolves.toEqual({ id: "record" });
    expect(tx.internalPenalty.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: input.penaltyId, status: "active", archivedAt: null } }));
    expect(tx.employeeDiscipline.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ penaltyName: "Hình thức đã chọn", compensation: "encrypted", decisionNumber: "KL-1" })
    }));
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: {
      actorId: "other", action: "employee.discipline.create", entityType: "Employee", entityId: "target",
      afterValue: { disciplineId: "record", penaltyId: input.penaltyId, decisionNumber: "KL-1", effectiveDate: input.effectiveDate }
    } });
  });

  it("rejects archived or missing catalog entries before writing", async () => {
    const { service, user, tx } = setup({ active: false });
    await expect(service.create(user, "target", input)).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.employeeDiscipline.create).not.toHaveBeenCalled();
  });

  it("shows historical wording and compensation to the employee while hiding catalog choices and writes", async () => {
    const { service, user, tx } = setup({ self: true, grant: false, salaryAccess: false });
    await expect(service.list(user, "target")).resolves.toMatchObject({
      permissions: { canAdd: false, canViewCompensation: true, canSetCompensation: false },
      entries: [{ penaltyName: "Hình thức cũ", compensation: input.compensation }], penalties: []
    });
    expect(tx.internalPenalty.findMany).not.toHaveBeenCalled();
    await expect(service.create(user, "target", input)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("restricts access by scope and redacts compensation from a manager without salary access", async () => {
    const restricted = setup({ inScope: false });
    await expect(restricted.service.list(restricted.user, "target")).rejects.toBeInstanceOf(NotFoundException);
    await expect(restricted.service.create(restricted.user, "target", input)).rejects.toBeInstanceOf(ForbiddenException);
    const manager = setup({ salaryAccess: false });
    await expect(manager.service.list(manager.user, "target")).resolves.toMatchObject({ entries: [{ compensation: null, execution: null }] });
    expect(manager.pii.decryptAmount).not.toHaveBeenCalled();
    await expect(manager.service.create(manager.user, "target", input)).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe("HR-47 internal penalties",()=>{
 const row={date:"2026-12-23",penaltyId:input.penaltyId,compensation:12000,execution:"settled" as const,reason:"Thông tin riêng"};
 const batch={batchId:"366e6535-1a3d-48f4-8ff3-24d81e55c113",rows:[row,{...row,execution:"payroll" as const}]};
 it("stores a distinct reference for each row, encrypts amounts and audits without notes",async()=>{
  const {service,user,tx,pii}=setup();
  const records=await service.createInternal(user,"target",batch);
  expect(records).toHaveLength(2);
  expect(pii.encryptAmount).toHaveBeenCalledTimes(2);
  expect(tx.auditLog.create).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(tx.auditLog.create.mock.calls)).not.toContain(row.reason);
  const saved=tx.employeeDiscipline.create.mock.calls.map(([entry])=>entry.data);
  expect(saved.map(r=>r.execution)).toEqual(["settled","payroll"]);
  expect(new Set(saved.map(r=>r.decisionNumber)).size).toBe(2);
  expect(saved[0].effectiveDate.toISOString()).toBe("2026-12-23T00:00:00.000Z");
 });
 it.each([{inScope:false},{salaryAccess:false},{grant:false}])("checks HR and salary scope for every batch %o",async settings=>{
  const {service,user,tx}=setup(settings);
  await expect(service.createInternal(user,"target",batch)).rejects.toBeInstanceOf(ForbiddenException);
  expect(tx.employeeDiscipline.create).not.toHaveBeenCalled();
 });
 it("rejects reserved references and inactive catalogue entries",async()=>{
  const {service,user,tx}=setup({active:false});
  await expect(service.create(user,"target",{...input,decisionNumber:"internal:abc"})).rejects.toBeInstanceOf(BadRequestException);
  await expect(service.createInternal(user,"target",batch)).rejects.toBeInstanceOf(BadRequestException);
  expect(tx.employeeDiscipline.create).not.toHaveBeenCalled();
 });
});
