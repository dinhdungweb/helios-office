import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EmployeeRewardsService } from "./employee-rewards.service";

const input = {
  decisionNumber: "qa-1",
  decisionDate: "2026-12-01",
  effectiveDate: "2026-12-02",
  issuingAuthority: "Công ty",
  form: "certificate" as const,
  reason: "Lý do riêng",
  amount: 100000,
  payment: "paid" as const
};

function setup({ self = false, granted = true, inScope = true, salaryAccess = true } = {}) {
  const user = { account: { id: "acct", employeeId: self ? "target" : "other", adminRole: "user" } } as AuthenticatedUser;
  const created = {
    ...input, id: "reward", employeeId: "target", amount: "encrypted",
    decisionDate: new Date(input.decisionDate), effectiveDate: new Date(input.effectiveDate)
  };
  const tx = {
    employee: { findUnique: jest.fn().mockResolvedValue({ id: "target", departmentId: "sales" }) },
    employeeReward: {
      findMany: jest.fn().mockResolvedValue([created]),
      create: jest.fn().mockResolvedValue({ id: "reward" })
    },
    auditLog: { create: jest.fn() }
  };
  const dataScope = {
    grantsFor: jest.fn().mockResolvedValue(granted ? [{ key: "employees.department.manage" }] : []),
    resolve: jest.fn().mockResolvedValue({ level: "department", departmentIds: inScope ? ["sales"] : [], employeeIds: [] })
  };
  const salary = { access: jest.fn().mockResolvedValue({ canView: self || salaryAccess, canManage: salaryAccess }) };
  const pii = { encryptAmount: jest.fn().mockReturnValue("encrypted"), decryptAmount: jest.fn().mockReturnValue(input.amount) };
  const prisma = { ...tx, $transaction: jest.fn(async (run: (client: typeof tx) => unknown) => run(tx)) };
  const service = new EmployeeRewardsService(prisma as never, dataScope as never, salary as never, pii as never, { contextFields: () => ({}) } as never);
  return { service, user, prisma, pii };
}

describe("Employee rewards", () => {
  it("stores and audits in one transaction without recording the amount or reason", async () => {
    const { service, user, prisma, pii } = setup();
    await expect(service.create(user, "target", input)).resolves.toEqual({ id: "reward" });
    expect(pii.encryptAmount).toHaveBeenCalledWith(input.amount, { table: "EmployeeReward", column: "amount" });
    expect(prisma.employeeReward.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ decisionNumber: "QA-1", amount: "encrypted" })
    }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith({ data: {
      actorId: "other", action: "employee.reward.create", entityType: "Employee", entityId: "target",
      afterValue: { rewardId: "reward", decisionNumber: "QA-1", effectiveDate: input.effectiveDate, form: input.form }
    } });
  });

  it("shows an employee their own rewards and denies creating their own reward without permission", async () => {
    const { service, user } = setup({ self: true, granted: false, salaryAccess: false });
    await expect(service.list(user, "target")).resolves.toMatchObject({
      permissions: { canAdd: false, canViewAmount: true }, entries: [{ amount: input.amount, payment: input.payment }]
    });
    await expect(service.create(user, "target", input)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("hides payment from profile managers without salary permission and rejects a monetary write", async () => {
    const { service, user, pii } = setup({ salaryAccess: false });
    await expect(service.list(user, "target")).resolves.toMatchObject({
      permissions: { canAdd: true, canViewAmount: false, canSetAmount: false }, entries: [{ amount: null, payment: null }]
    });
    expect(pii.decryptAmount).not.toHaveBeenCalled();
    await expect(service.create(user, "target", input)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("rejects cross-scope operations and incomplete payment details", async () => {
    const restricted = setup({ inScope: false });
    await expect(restricted.service.list(restricted.user, "target")).rejects.toBeInstanceOf(NotFoundException);
    await expect(restricted.service.create(restricted.user, "target", input)).rejects.toBeInstanceOf(ForbiddenException);
    const manager = setup();
    await expect(manager.service.create(manager.user, "target", { ...input, payment: undefined })).rejects.toBeInstanceOf(BadRequestException);
  });
});
