import { DepartmentCatalogService } from "./department-catalog.service";

function setup(first: number, known: string[], departments: { businessUnit: string | null; departmentType: string | null }[]) {
  const tx = {
    auditLog: { createMany: jest.fn().mockResolvedValue({ count: first }), create: jest.fn() },
    departmentCatalog: { createMany: jest.fn(), findMany: jest.fn().mockResolvedValue(known.map((id) => ({ id, unitOf: [], typeOf: [] }))), deleteMany: jest.fn().mockResolvedValue({ count: known.length }) },
    department: { findMany: jest.fn().mockResolvedValue(departments), updateMany: jest.fn() }
  };
  const prisma = { $transaction: (run: (client: typeof tx) => unknown) => run(tx) };
  return { tx, service: new DepartmentCatalogService(prisma as never, { contextFields: () => ({}) } as never, {} as never, {} as never) };
}

describe("DepartmentCatalogService", () => {
  it("adds the built-in rows once, then a row for each value in use that has none", async () => {
    const { tx, service } = setup(1, ["business", "department"], [
      { businessUnit: "sales", departmentType: "company" }, { businessUnit: "sales", departmentType: "department" }, { businessUnit: null, departmentType: "" }
    ]);
    await service.install();
    expect(tx.departmentCatalog.createMany).toHaveBeenCalledTimes(2);
    expect(tx.departmentCatalog.createMany.mock.calls[0][0].data).toHaveLength(8);
    expect(tx.departmentCatalog.createMany.mock.calls[1][0].data).toEqual([
      { id: "sales", kind: "businessUnit", name: "sales" }, { id: "company", kind: "departmentType", name: "company" }
    ]);
    expect(tx.department.updateMany).not.toHaveBeenCalled();
  });

  it("does not bring back deleted built-in rows on a later start", async () => {
    const { tx, service } = setup(0, ["sales"], [{ businessUnit: "sales", departmentType: null }]);
    await service.install();
    expect(tx.departmentCatalog.createMany).not.toHaveBeenCalled();
  });

  it("gives the name and picture of who created and last changed a row", async () => {
    const row = { id: "u1", kind: "businessUnit", name: "A", active: true, createdById: "a1", updatedById: "gone", unitOf: [{ name: "Kho" }], typeOf: [] };
    const service = new DepartmentCatalogService({
      departmentCatalog: { findMany: jest.fn().mockResolvedValue([row]) },
      userAccount: { findMany: jest.fn().mockResolvedValue([{ id: "a1", displayName: "QA", employee: { avatarUrl: "/a.png" } }]) }
    } as never, {} as never, {} as never, {} as never);
    await expect(service.list()).resolves.toMatchObject([{ createdByName: "QA", createdByAvatarUrl: "/a.png", updatedByName: null, updatedByAvatarUrl: null, departments: ["Kho"] }]);
  });

  it("lists what an edit changed, and nothing for a creation", async () => {
    const row = (action: string, beforeValue: unknown, afterValue: unknown) => ({ id: action, action: "department_catalog." + action, createdAt: new Date(0), beforeValue, afterValue, actorAccount: { displayName: "QA" }, employee: null });
    const findMany = jest.fn().mockResolvedValue([
      row("update", { kind: "businessUnit", name: "A", active: true }, { kind: "businessUnit", name: "B", active: true }),
      row("create", null, { kind: "businessUnit", name: "A", active: true })
    ]);
    const service = new DepartmentCatalogService({ auditLog: { findMany } } as never, {} as never, {} as never, {} as never);
    const { entries, nextPage } = await service.history("u1", { action: "update" });
    expect(findMany.mock.calls[0][0].where).toEqual({ entityType: "DepartmentCatalog", entityId: "u1", action: { in: ["department_catalog.update"] } });
    expect(entries[0]).toMatchObject({ action: "update", actor: "QA", details: [
      { label: "Tên nghiệp vụ", before: "A", after: "B", changed: true }, { label: "Trạng thái", before: "Hoạt động", after: "Hoạt động", changed: false }
    ] });
    expect(entries[1]).not.toHaveProperty("details");
    expect(nextPage).toBeNull();
  });

  it("empties the value on departments when a row is deleted", async () => {
    const { tx, service } = setup(0, ["sales"], []);
    await expect(service.remove({ account: { id: "a", employeeId: null } } as never, ["sales", "gone"])).resolves.toEqual({ deleted: 1 });
    expect(tx.department.updateMany).toHaveBeenCalledWith({ where: { businessUnit: { in: ["sales"] } }, data: { businessUnit: null } });
    expect(tx.department.updateMany).toHaveBeenCalledWith({ where: { departmentType: { in: ["sales"] } }, data: { departmentType: null } });
  });
});
