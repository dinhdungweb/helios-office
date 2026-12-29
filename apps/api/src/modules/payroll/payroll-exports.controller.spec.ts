import { BadRequestException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PayrollExportsController } from "./payroll-exports.controller";

const user = { sub: "u", roles: [], claims: {}, account: { id: "me" } } as unknown as AuthenticatedUser;

function setup(level: string) {
  const prisma = {
    auditLog: { count: jest.fn().mockResolvedValue(1), findMany: jest.fn().mockResolvedValue([
      { id: "log", createdAt: new Date(0), afterValue: { templateIds: ["a", "b"] }, actorAccount: { displayName: "QA" }, employee: null }]) },
    $transaction: jest.fn((work: Promise<unknown>[]) => Promise.all(work))
  };
  return { prisma, controller: new PayrollExportsController(prisma as never, { resolve: jest.fn().mockResolvedValue({ level }) } as never) };
}

it("lists every export to company-wide managers with its row count", async () => {
  const { controller, prisma } = setup("company");
  await expect(controller.list(user, "templates", "2")).resolves.toMatchObject({ page: 2, total: 1, items: [{ rowCount: 2, actor: "QA" }] });
  expect(prisma.auditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { action: "payroll_template.export" }, skip: 50 }));
});

it("limits everyone else to their own exports and rejects unknown lists", async () => {
  const { controller, prisma } = setup("department");
  await controller.list(user, "products");
  expect(prisma.auditLog.count).toHaveBeenCalledWith({ where: { action: "payroll_product.export", actorAccountId: "me" } });
  await expect(controller.list(user, "salaries")).rejects.toThrow(BadRequestException);
  await expect(controller.list(user, "cycles", "0")).rejects.toThrow(BadRequestException);
});
