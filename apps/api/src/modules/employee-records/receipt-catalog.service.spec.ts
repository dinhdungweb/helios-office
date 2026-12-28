import { ConflictException, ForbiddenException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ReceiptCatalogService } from "./receipt-catalog.service";

const user = { account: { id: "qa", adminRole: "user" } } as AuthenticatedUser;
const admin = { account: { id: "qa-admin", adminRole: "system_admin" } } as AuthenticatedUser;
function setupReceipts() {
  const tx = {
    $queryRaw: jest.fn(),
    auditLog: { create: jest.fn() },
    employeeReceiptPolicy: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({ autoComplete: true, version: 1 }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    employeeReceipt: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue({ code: 100, name: "QA", version: 1 }),
      delete: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: "new", name: "QA", attachment: true, active: true }),
    },
    employee: { findFirst: jest.fn().mockResolvedValue({ id: "person" }) },
  };
  const db = { $transaction: async (run: (tx: unknown) => Promise<unknown>) => run(tx) };
  const grantsFor = jest.fn().mockResolvedValue([{ scope: "department" }]);
  const service = new ReceiptCatalogService(
    db as never,
    { grantsFor } as never,
    { contextFields: () => ({}) } as never,
  );
  return { service, tx, grantsFor };
}
it("rejects a department-only writer for every configuration path", async () => {
  const { service } = setupReceipts();
  for (const task of [
    service.list(user, true),
    service.policy(user, { autoComplete: false, version: 1 }),
    service.createMany(user, [{ name: "QA", attachment: false }]),
    service.update(user, "x", { version: 1 }),
    service.remove(user, "x", 1),
    service.history(user, "x", {}),
    service.importHistory(user),
    service.importTypes(user, { fields: [0], columns: ["A"], rows: [{ cells: ["QA"] }] }),
  ])
    await expect(task).rejects.toThrow(ForbiddenException);
});
it("audits the company-level switch and refuses a stale version", async () => {
  const { service, grantsFor, tx } = setupReceipts();
  grantsFor.mockResolvedValue([{ scope: "company" }]);
  const dto = { autoComplete: false, version: 1 };
  expect(await service.policy(user, dto)).toEqual({ autoComplete: false, version: 2 });
  tx.employeeReceiptPolicy.updateMany.mockResolvedValue({ count: 0 });
  await expect(service.policy(user, dto)).rejects.toThrow(ConflictException);
  expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  expect(tx.auditLog.create.mock.calls[0][0].data).toMatchObject({
    actorAccountId: "qa",
    action: "employee_receipt.policy",
    afterValue: { autoComplete: false },
  });
});
it("prevents deletion of a procedure in use", async () => {
  const { service, tx } = setupReceipts();
  await expect(service.remove(admin, "used", 1)).rejects.toThrow(ConflictException);
  expect(tx.employeeReceipt.delete).not.toHaveBeenCalled();
});
it("reports duplicate and invalid spreadsheet rows, propagating database failures", async () => {
  const { service, tx } = setupReceipts();
  const body = {
    fields: [0, 1, 2],
    columns: ["A", "B", "C"],
    rows: [
      { cells: ["QA", "Hoạt động", "Có đính kèm"] },
      { cells: ["QA", "", ""] },
      { cells: ["Other", "", "bad"] },
    ],
  };
  expect(await service.importTypes(admin, body)).toMatchObject({ total: 3, success: 1 });
  expect(tx.employeeReceipt.create).toHaveBeenCalledTimes(1);
  expect(tx.employeeReceipt.create.mock.calls[0][0].data.attachment).toBe(true);
  tx.employeeReceipt.create.mockRejectedValueOnce(new Error("DB"));
  await expect(service.importTypes(admin, body)).rejects.toThrow("DB");
});
