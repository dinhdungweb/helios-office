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

  it("empties the value on departments when a row is deleted", async () => {
    const { tx, service } = setup(0, ["sales"], []);
    await expect(service.remove({ account: { id: "a", employeeId: null } } as never, ["sales", "gone"])).resolves.toEqual({ deleted: 1 });
    expect(tx.department.updateMany).toHaveBeenCalledWith({ where: { businessUnit: { in: ["sales"] } }, data: { businessUnit: null } });
    expect(tx.department.updateMany).toHaveBeenCalledWith({ where: { departmentType: { in: ["sales"] } }, data: { departmentType: null } });
  });
});
