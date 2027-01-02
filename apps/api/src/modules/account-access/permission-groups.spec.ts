import { ConflictException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AccountAccessService } from "./account-access.service";
import { PermissionGroupExportHandler } from "./permission-group-export.handler";
import { PermissionGroupsService } from "./permission-groups.service";

jest.mock("jose", () => ({}));

const at = (day: number) => new Date(Date.UTC(2027, 0, day));
const row = (id: string, extra = {}) => ({
  id, name: id, description: id, roleScope: "user", licensePlan: "standard", isDefault: false, permissions: [] as string[], permissionScopes: {}, status: "active",
  archivedAt: null, createdAt: at(1), updatedAt: at(9), _count: { accounts: 0 }, ...extra
});

// Prisma leaves a field alone when its value is undefined.
const given = (data: object) => Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined));

function access(before: ReturnType<typeof row> | null, defaults: ReturnType<typeof row>[] = [], deleted = 1) {
  const tx = {
    permissionGroup: {
      findMany: jest.fn().mockResolvedValue(defaults),
      update: jest.fn().mockImplementation(async ({ where, data }) => row(where.id, given(data))),
      create: jest.fn().mockImplementation(async ({ data }) => row(data.id, given(data)))
    },
    auditLog: { create: jest.fn().mockResolvedValue({}) }
  };
  const prisma = {
    permissionGroup: { findUnique: jest.fn().mockResolvedValue(before), deleteMany: jest.fn().mockResolvedValue({ count: deleted }) },
    permissionDefinition: { findMany: jest.fn().mockResolvedValue([]) },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
    $transaction: jest.fn().mockImplementation(async (run) => run(tx))
  };
  const service = new AccountAccessService(prisma as never, {} as never, { get: () => undefined } as never, {} as never, { contextFields: () => ({}) } as never);
  return { service, prisma, tx };
}

describe("AU-08 default group", () => {
  it("takes the mark from the previous default group and records it", async () => {
    const { service, tx } = access(row("grp-b"), [row("grp-a", { isDefault: true })]);
    await service.updateGroup("grp-b", { isDefault: true }, "actor");
    expect(tx.permissionGroup.findMany).toHaveBeenCalledWith({ where: { isDefault: true, id: { not: "grp-b" } } });
    expect(tx.permissionGroup.update).toHaveBeenNthCalledWith(1, { where: { id: "grp-a" }, data: { isDefault: false } });
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "permission_group.update", entityId: "grp-a" }) });
  });

  it("leaves the default group alone when the form does not ask for it", async () => {
    const { service, tx } = access(row("grp-b"), [row("grp-a", { isDefault: true })]);
    await service.updateGroup("grp-b", { isDefault: false });
    await service.createGroup({ name: "Mới", description: "Mới" });
    expect(tx.permissionGroup.findMany).not.toHaveBeenCalled();
  });
});

describe("AU-08 a name or id already taken", () => {
  // What Prisma reports through the pg driver adapter.
  const taken = (field: string) => new Prisma.PrismaClientKnownRequestError("Unique constraint failed", {
    code: "P2002", clientVersion: "7", meta: { driverAdapterError: { cause: { constraint: { fields: [field] } } } }
  });

  it("names the group that exists when creating or renaming", async () => {
    const { service, tx } = access(row("grp-b"));
    tx.permissionGroup.update.mockRejectedValue(taken("name"));
    await expect(service.updateGroup("grp-b", { name: "Cũ" })).rejects.toThrow('Tên nhóm "Cũ" đã tồn tại.');
    tx.permissionGroup.create.mockRejectedValue(taken('"name"'));
    await expect(service.createGroup({ name: "Cũ", description: "Cũ" })).rejects.toThrow('Tên nhóm "Cũ" đã tồn tại.');
  });

  it("tries another id when the id is taken", async () => {
    const { service, tx } = access(null);
    tx.permissionGroup.create.mockRejectedValueOnce(taken("id"));
    await service.createGroup({ name: "Mới", description: "Mới" });
    const [first, second] = tx.permissionGroup.create.mock.calls.map(([{ data }]) => data.id);
    expect(second).toBe(`${first}-2`);
  });
});

describe("AU-08 deleting a group", () => {
  it("deletes an unused group in one step", async () => {
    const { service, prisma } = access(row("grp-b"));
    await expect(service.deleteGroup("grp-b")).resolves.toEqual({ id: "grp-b", deleted: true });
    expect(prisma.permissionGroup.deleteMany).toHaveBeenCalledWith({ where: { id: "grp-b", accounts: { none: {} } } });
  });

  it.each([
    ["with accounts", row("grp-b", { _count: { accounts: 1 } }), 1],
    ["that got an account meanwhile", row("grp-b"), 0],
    ["the system needs", row("grp-employees"), 1]
  ])("keeps a group %s", async (_name, before, deleted) => {
    const { service, prisma } = access(before, [], deleted);
    await expect(service.deleteGroup(before.id)).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
});

describe("AU-08 group list and history", () => {
  const people = {
    lan: { actorAccountId: "acc-1", actorAccount: { displayName: "Lan", adminRole: "user", employee: { avatarUrl: "/lan.png" } }, employee: null },
    admin: { actorAccountId: "acc-0", actorAccount: { displayName: "helios", adminRole: "system_admin", employee: null }, employee: null }
  };
  const entry = (action: string, day: number, who: object, values = {}) =>
    ({ id: `${action}-${day}`, entityId: "grp-b", action: `permission_group.${action}`, createdAt: at(day), beforeValue: null, afterValue: null, ...who, ...values });

  function groups(entries: object[]) {
    const prisma = {
      auditLog: { findMany: jest.fn().mockResolvedValue(entries) },
      permissionGroup: { findUnique: jest.fn().mockResolvedValue({ createdAt: at(1) }) },
      userAccount: { groupBy: jest.fn().mockResolvedValue([{ permissionGroupId: "grp-c", accountStatus: "active", _count: 2 }, { permissionGroupId: "grp-c", accountStatus: "closed", _count: 1 }]) }
    };
    const list = [row("grp-b"), row("grp-c", { createdAt: at(3), _count: undefined, memberCount: 3 }), row("grp-employees")]
      .map((group) => ({ memberCount: 0, permissionKeys: group.permissions, ...group }));
    return { prisma, service: new PermissionGroupsService(prisma as never, { findGroups: async () => list } as never) };
  }

  it("reads who and when from the audit log and counts the accounts", async () => {
    const { service } = groups([entry("create", 1, people.admin), entry("update", 2, people.admin), entry("update", 5, people.lan)]);
    const [first, second, builtIn] = await service.list();
    expect(first).toMatchObject({ createdBy: { name: "Admin", accountId: "acc-0" }, updatedBy: { name: "Lan", avatarUrl: "/lan.png" }, updatedAt: at(5), activeAccounts: 0, deletable: true });
    expect(second).toMatchObject({ createdBy: null, updatedBy: null, updatedAt: null, activeAccounts: 2, lockedAccounts: 1, deletable: false });
    expect(builtIn.deletable).toBe(false);
  });

  it("ignores the entries of a deleted group that had the same id", async () => {
    const { service, prisma } = groups([entry("create", 0, people.lan), entry("update", 0, people.lan)]);
    expect((await service.list())[0]).toMatchObject({ createdBy: null, updatedBy: null, updatedAt: null });
    await service.history("grp-b", {});
    expect(prisma.auditLog.findMany.mock.calls[1][0].where.AND).toEqual({ createdAt: { gte: at(1) } });
  });

  it("returns the compared fields only and filters closing as a change of status", async () => {
    const values = { beforeValue: { name: "A", permissions: ["x"], secret: 1 }, afterValue: { name: "B", permissions: [], isDefault: true } };
    const { service, prisma } = groups([entry("update", 2, people.lan, values), entry("archive", 1, people.lan)]);
    const { entries, nextPage } = await service.history("grp-b", { action: "status" });
    expect(prisma.auditLog.findMany.mock.calls[0][0].where.action).toEqual({ in: ["permission_group.archive", "permission_group.restore"] });
    expect(entries[0].before).toEqual({ name: "A", licensePlan: "", isDefault: false, permissionKeys: ["x"], permissionScopes: {} });
    expect(entries[0].after).toMatchObject({ name: "B", isDefault: true });
    expect(entries[1].action).toBe("status");
    expect(nextPage).toBeNull();
  });

  it("exports the chosen groups, newest first", async () => {
    const handler = new PermissionGroupExportHandler(groups([entry("create", 1, people.lan)]).service, { registerExport: jest.fn() } as never);
    const [sheet] = await handler.sheets(handler.parseParams({ ids: "grp-b,grp-c", fields: "name,activeAccounts,createdBy" }));
    expect(sheet.columns.map(({ header }) => header)).toEqual(["Tên nhóm", "Tài khoản hoạt động", "Người tạo"]);
    expect(sheet.rows).toEqual([expect.objectContaining({ name: "grp-c", activeAccounts: 2, createdBy: null }), expect.objectContaining({ name: "grp-b", createdBy: "Lan" })]);
  });
});
