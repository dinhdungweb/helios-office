import { ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import type { AuthenticatedUser } from "../auth/auth.types";
import { CONTRACT_VIEW_KEYS, ContractsService } from "./contracts.service";

const user = { account: { id: "qa", employeeId: "actor", adminRole: "user" } } as AuthenticatedUser;
const version = "2026-12-21T08:00:00.000Z";

function fixture() {
  const row = {
    id: "c",
    employeeId: "e",
    employee: { id: "e", departmentId: "qa" },
    status: "active",
    startDate: new Date(version),
    endDate: null,
    updatedAt: new Date(version),
    code: "test",
    type: "fixed",
    _count: { appendices: 0, comments: 0 }
  };
  const tx = {
    $queryRaw: jest.fn(),
    contractPolicy: { findUnique: jest.fn().mockResolvedValue(null) },
    contract: { findUnique: jest.fn().mockResolvedValue(row), count: jest.fn().mockResolvedValue(0), delete: jest.fn() },
    salaryProfile: { count: jest.fn().mockResolvedValue(0) },
    storedFile: { count: jest.fn().mockResolvedValue(0) },
    auditLog: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
    employeeWorkHistory: { deleteMany: jest.fn() }
  };
  const db = { contract: { findUnique: async () => row }, $transaction: jest.fn((fn) => fn(tx)) };
  const scope = {
    grantsFor: jest.fn().mockResolvedValue(["grant"]),
    resolve: jest.fn().mockResolvedValue({ level: "department", employeeIds: [], departmentIds: ["qa"] })
  };
  const service = new ContractsService(db as never, scope as never, { contextFields: () => ({}) } as never, {} as never, {} as never);
  return { tx, db, row, scope, remove: () => service.removeContract(user, "c", version) };
}

describe("CT-01/02 delete", () => {
  it("checks both scope and manage rights before the transaction", async () => {
    const { scope, remove, db } = fixture();
    scope.resolve.mockResolvedValueOnce({ level: "department", employeeIds: [], departmentIds: ["other"] });
    await expect(remove()).rejects.toBeInstanceOf(NotFoundException);
    scope.grantsFor.mockImplementation((_id, keys) => (keys === CONTRACT_VIEW_KEYS ? ["read"] : []));
    await expect(remove()).rejects.toBeInstanceOf(ForbiddenException);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
  it.each(["version", "transfer", "salary", "file", "appendix", "comment", "renewed", "cancelled", "approval", "history"])(
    "blocks %s",
    async (kind) => {
      const { tx, row, remove } = fixture();
      if (kind === "version") tx.contract.findUnique.mockResolvedValue({ ...row, updatedAt: new Date(0) });
      if (kind === "transfer") tx.contract.findUnique.mockResolvedValue({ ...row, employee: { departmentId: "other" } });
      if (kind === "salary") tx.salaryProfile.count.mockResolvedValue(1);
      if (kind === "file") tx.storedFile.count.mockResolvedValue(1);
      if (kind === "appendix") row._count.appendices = 1;
      if (kind === "comment") row._count.comments = 1;
      if (kind === "renewed") tx.contract.count.mockResolvedValue(1);
      if (kind === "cancelled") row.status = "terminated";
      if (kind === "approval") tx.contractPolicy.findUnique.mockResolvedValue({ requireApproval: true });
      if (kind === "history") tx.auditLog.findMany.mockResolvedValue([{ afterValue: { requestId: "approved" } }]);
      await expect(remove()).rejects.toBeInstanceOf(ConflictException);
      expect(tx.contract.delete).not.toHaveBeenCalled();
      expect(tx.employeeWorkHistory.deleteMany).not.toHaveBeenCalled();
    }
  );
  it("removes only the matching history and version and writes an audit event", async () => {
    const { tx, remove, row } = fixture();
    await expect(remove()).resolves.toEqual({ id: "c" });
    expect(tx.employeeWorkHistory.deleteMany).toHaveBeenCalledWith({
      where: { employeeId: "e", kind: "contract", sourceType: "contract", sourceId: "c" }
    });
    expect(tx.contract.delete).toHaveBeenCalledWith({ where: { id: "c", updatedAt: row.updatedAt } });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ entityId: "c", action: "contract.delete", actorId: "actor" })
    });
  });
});

it.each([
  { signedDate: new Date(version) },
  { basicSalary: "encrypted" },
  { insuranceSalary: "encrypted" },
  { allowances: [{ componentId: "one" }] }
])("CT-01 keeps signed contracts and salary snapshots %j", async (snapshot) => {
  const { row, tx, remove } = fixture();
  tx.contract.findUnique.mockResolvedValue({ ...row, ...snapshot });
  await expect(remove()).rejects.toBeInstanceOf(ConflictException);
  expect(tx.contract.delete).not.toHaveBeenCalled();
});
