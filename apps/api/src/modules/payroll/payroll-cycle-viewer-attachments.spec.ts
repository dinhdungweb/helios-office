import { ForbiddenException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { PayrollCycleAttachmentsService } from "./payroll-cycle-attachments.service";

jest.mock("./payroll-cycle-scope", () => ({ coversPayrollCycle: jest.fn().mockResolvedValue(true) }));
const reader: AuthenticatedUser = { sub: "reader", roles: [], claims: {}, account: { id: "reader", email: "", displayName: "QA",
  accountStatus: "active", employeeId: "self", adminRole: "user", effectivePermissionKeys: ["permission.payroll.view"] } };
function setup() {
  const prisma = { payrollCycle: { findFirst: jest.fn().mockResolvedValue({ configuration: { viewerRules: [{ subjects: [{ type: "employee", id: "other" }], scope: "all" }] }, updatedAt: new Date() }) },
    userAccount: { findUnique: jest.fn().mockResolvedValue({ employee: { id: "self", departmentId: "sales" } }) },
    department: { findMany: jest.fn().mockResolvedValue([{ id: "sales", parentId: null, permissionStructure: "department" }]) },
    storedFile: { findMany: jest.fn().mockResolvedValue([]) } };
  const service = new PayrollCycleAttachmentsService({} as never, prisma as never,
    { resolve: async () => ({ level: "company" }) } as never, { check: async () => undefined } as never, {} as never);
  return { service, prisma };
}
it("requires whole-cycle viewer access for shared attachments even with a broad ordinary read scope", async () => {
  const { service, prisma } = setup();
  prisma.payrollCycle.findFirst.mockResolvedValueOnce({ configuration: { viewerRules: [{ subjects: [{ type: "employee", id: "other" }], scope: "all" }] }, updatedAt: new Date() }).mockResolvedValueOnce(null as never);
  await expect(service.list(reader, "cycle")).rejects.toBeInstanceOf(ForbiddenException);
  expect(prisma.storedFile.findMany).not.toHaveBeenCalled();
});
it("keeps existing manager access and still returns only ready files of this cycle", async () => {
  const { service, prisma } = setup();
  await expect(service.list({ ...reader, account: { ...reader.account!, effectivePermissionKeys: ["permission.payroll.manage"] } }, "cycle")).resolves.toEqual([]);
  expect(prisma.userAccount.findUnique).not.toHaveBeenCalled();
  expect(prisma.storedFile.findMany.mock.calls[0][0]).toMatchObject({ where: { ownerId: "cycle", status: "ready", purpose: "payroll_cycle_attachment" } });
});
