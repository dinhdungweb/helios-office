import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { EmployeeWelfareService } from "./employee-welfare.service";

const employee = { id: "staff", departmentId: "sales", positionId: "position", jobTitleId: "title", jobTitle: { levelId: "level" } };
const admin = { account: { id: "admin", adminRole: "system_admin" } } as AuthenticatedUser;
const owner = { account: { id: "owner", adminRole: "user", employeeId: "staff" } } as AuthenticatedUser;
const manager = { account: { id: "manager", adminRole: "user", employeeId: "manager" } } as AuthenticatedUser;
const makeBenefit = (id: string) => ({ id, name: `Benefit ${id}`, status: "active", amount: 3000 });
const date = "2026-12-01";

function setup() {
  const benefit = makeBenefit("a");
  const pkg = { id: "pkg", name: "Gói A", startDate: new Date(date), endDate: new Date(date), items: [
    { benefit, amount: 1200, paymentMethod: "payroll" },
    { benefit: makeBenefit("b"), amount: 0, paymentMethod: "monthly" }
  ] };
  const tx = {
    employee: { findUnique: jest.fn().mockResolvedValue(employee), findUniqueOrThrow: jest.fn().mockResolvedValue(employee) },
    welfareBenefit: { findFirst: jest.fn().mockResolvedValue(benefit), findMany: jest.fn().mockResolvedValue([benefit]) },
    welfarePackage: { findFirst: jest.fn().mockResolvedValue(pkg), findMany: jest.fn().mockResolvedValue([pkg]) },
    employeeWelfareGrant: {
      createManyAndReturn: jest.fn().mockResolvedValue([{ id: "one" }, { id: "two" }]),
      findMany: jest.fn().mockResolvedValue([{
        id: "one", benefitName: "Tên cũ", packageName: "Gói cũ", effectiveDate: new Date(date), amount: "cipher", paymentMethod: "payroll"
      }])
    },
    auditLog: { create: jest.fn() }
  };
  const prisma = { ...tx, $transaction: jest.fn(async (run: (client: typeof tx) => unknown) => run(tx)) };
  const scope = {
    grantsFor: jest.fn().mockImplementation(async (id) => id === "manager" ? [{}] : []),
    resolve: jest.fn().mockResolvedValue({ level: "department", departmentIds: ["sales"], employeeIds: [] })
  };
  const salary = { access: jest.fn().mockImplementation(async (user) => ({ canView: user !== manager, canManage: user === admin })) };
  const pii = { encryptAmount: jest.fn().mockImplementation((value) => `encrypted:${value}`), decryptAmount: jest.fn().mockReturnValue(1200) };
  return { tx, scope, pkg, pii, service: new EmployeeWelfareService(prisma as never, scope as never, salary as never, pii as never, { contextFields: () => ({}) } as never) };
}

describe("Employee welfare", () => {
  it("writes all package lines with their catalog values and a single redacted audit entry", async () => {
    const { service, tx } = setup();
    await expect(service.assign(admin, "staff", { packageId: "pkg", effectiveDate: date })).resolves.toEqual({ ids: ["one", "two"] });
    expect(tx.welfarePackage.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ AND: expect.arrayContaining([{ OR: [{ jobLevelId: null }, { jobLevelId: "level" }] }]) })
    }));
    expect(tx.employeeWelfareGrant.createManyAndReturn).toHaveBeenCalledWith(expect.objectContaining({
      data: [
        expect.objectContaining({ amount: "encrypted:1200", benefitName: "Benefit a", packageName: "Gói A", paymentMethod: "payroll" }),
        expect.objectContaining({ amount: "encrypted:0", benefitName: "Benefit b", paymentMethod: "monthly" })
      ]
    }));
    expect(tx.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      afterValue: { grantIds: ["one", "two"], benefitIds: ["a", "b"], packageId: "pkg", effectiveDate: date }
    }) }));
  });

  it("rejects an out-of-date package or a package with repeated or unavailable benefits before writing", async () => {
    const { service, tx, pkg } = setup();
    await expect(service.assign(admin, "staff", { packageId: "pkg", effectiveDate: "2026-12-02" })).rejects.toBeInstanceOf(BadRequestException);
    tx.welfarePackage.findFirst.mockResolvedValue({ ...pkg, items: [...pkg.items, pkg.items[0]] });
    await expect(service.assign(admin, "staff", { packageId: "pkg", effectiveDate: date })).rejects.toBeInstanceOf(BadRequestException);
    tx.welfarePackage.findFirst.mockResolvedValue({ ...pkg, items: [{ ...pkg.items[0], benefit: { ...makeBenefit("a"), status: "archived" } }] });
    await expect(service.assign(admin, "staff", { packageId: "pkg", effectiveDate: date })).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.employeeWelfareGrant.createManyAndReturn).not.toHaveBeenCalled();
  });

  it("allows self-service reads and protects individual amounts, overrides and scope", async () => {
    const { service, pii, scope } = setup();
    await expect(service.list(owner, "staff")).resolves.toMatchObject({
      permissions: { canAssign: false }, benefits: [], packages: [], entries: [{ amount: 1200, benefitName: "Tên cũ" }]
    });
    pii.decryptAmount.mockClear();
    await expect(service.list(manager, "staff")).resolves.toMatchObject({
      permissions: { canAssign: true, canSetAmount: false }, benefits: [{ amount: null }], entries: [{ amount: null }]
    });
    expect(pii.decryptAmount).not.toHaveBeenCalled();
    const direct = { benefitId: "a", amount: 0, effectiveDate: date, paymentMethod: "one_time" as const };
    await expect(service.assign(manager, "staff", direct)).rejects.toBeInstanceOf(ForbiddenException);
    scope.resolve.mockResolvedValue({ level: "self", departmentIds: [], employeeIds: ["manager"] });
    await expect(service.list(manager, "staff")).rejects.toBeInstanceOf(NotFoundException);
  });
});
