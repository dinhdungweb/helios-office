import { DepartmentStructureService } from "./department-structure.service";

type Row = { id: string; code: string; name: string; parentId: string | null; status: string; sortOrder: number; permissionStructure: string };
const row = (id: string, parentId: string | null, more: Partial<Row> = {}): Row => ({ id, code: id, name: id.toUpperCase(), parentId, status: "active", sortOrder: 0, permissionStructure: "department", ...more });

function setup(rows: Row[], people: Record<string, number> = {}) {
  const table = new Map(rows.map((item) => [item.id, { ...item }]));
  const log: { action: string; entityId: string }[] = [];
  const tx = {
    $queryRaw: jest.fn(),
    auditLog: { create: async ({ data }: { data: { action: string; entityId: string } }) => { log.push({ action: data.action, entityId: data.entityId }); } },
    employee: { count: async ({ where }: { where: { departmentId: string } }) => people[where.departmentId] ?? 0 },
    department: {
      findUnique: async ({ where }: { where: { id: string } }) => { const found = table.get(where.id); return found ? { ...found } : null; },
      findFirst: async () => null,
      findMany: async ({ where }: { where: { parentId: string | null; status?: string } }) => [...table.values()]
        .filter((item) => item.parentId === where.parentId && (!where.status || item.status === where.status))
        .sort((left, right) => left.sortOrder - right.sortOrder || left.code.localeCompare(right.code)).map((item) => ({ ...item })),
      update: async ({ where, data }: { where: { id: string }; data: Partial<Row> }) => Object.assign(table.get(where.id)!, data),
      delete: async ({ where }: { where: { id: string } }) => table.delete(where.id)
    }
  };
  const service = new DepartmentStructureService({ $transaction: (run: (client: typeof tx) => unknown) => run(tx) } as never, { contextFields: () => ({}) } as never);
  const user = { account: { id: "admin", employeeId: null } } as never;
  const children = async (parentId: string | null) => (await tx.department.findMany({ where: { parentId, status: "active" } })).map(({ id }) => id);
  return { service, user, table, log, children };
}

describe("DepartmentStructureService", () => {
  it("swaps siblings only, and does nothing at either end", async () => {
    const { service, user, children, log } = setup([row("top", null), row("a", "top"), row("b", "top"), row("c", "top"), row("x", "a")]);
    await service.move(user, "c", "up");
    expect(await children("top")).toEqual(["a", "c", "b"]);
    await service.move(user, "a", "down");
    expect(await children("top")).toEqual(["c", "a", "b"]);
    await expect(service.move(user, "c", "up")).resolves.toEqual({ id: "c", moved: false });
    await expect(service.move(user, "b", "down")).resolves.toEqual({ id: "b", moved: false });
    expect(await children("a")).toEqual(["x"]);
    expect(log).toHaveLength(2);
  });

  it("moves active children up one level when a department is closed, and restoring leaves them there", async () => {
    const { service, user, table, children, log } = setup([row("top", null), row("mid", "top"), row("low", "mid"), row("old", "mid", { status: "archived" })]);
    await service.archive(user, "mid");
    expect(table.get("low")!.parentId).toBe("top");
    expect(table.get("old")!.parentId).toBe("mid");
    expect(table.get("mid")).toMatchObject({ status: "archived", parentId: "top" });
    expect(log.map(({ action }) => action)).toEqual(["department.update", "department.archive"]);
    await service.restore(user, "mid", { parentId: null, code: " NEW " });
    expect(table.get("mid")).toMatchObject({ status: "active", parentId: null, code: "NEW" });
    expect(await children("mid")).toEqual([]);
  });

  it("deletes an active department and lifts every child, closed ones too", async () => {
    const { service, user, table } = setup([row("root", null), row("a", "root"), row("b", "root", { status: "archived" })]);
    await service.remove(user, "root");
    expect([...table.values()].map(({ id, parentId }) => [id, parentId])).toEqual([["a", null], ["b", null]]);
  });

  it("refuses a department with employees, the company itself and a closed parent", async () => {
    const { service, user, table } = setup([row("co", null, { permissionStructure: "company" }), row("a", "co"), row("gone", null, { status: "archived" }), row("z", "gone", { status: "archived" })], { a: 2 });
    await expect(service.archive(user, "a")).rejects.toThrow("còn 2 nhân sự");
    await expect(service.remove(user, "a")).rejects.toThrow("còn 2 nhân sự");
    await expect(service.remove(user, "co")).rejects.toThrow("cấp Công ty");
    await expect(service.restore(user, "z", {})).rejects.toThrow("Phòng ban cha không còn hoạt động");
    expect(table.size).toBe(4);
  });
});
