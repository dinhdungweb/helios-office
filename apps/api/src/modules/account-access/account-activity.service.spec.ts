import { NotFoundException } from "@nestjs/common";
import { clientOrigin } from "../../common/audit/client-origin";
import { AccountActivityService, describeAccountActivity } from "./account-activity.service";

const groups = new Map([
  ["g1", { id: "g1", name: "Nhân viên", licensePlan: "standard" }],
  ["g2", { id: "g2", name: "Quản lý", licensePlan: "professional" }]
]);
const snapshot = { accountStatus: "active", permissionGroupId: "g1", displayName: "QA", adminRole: "user", customPermissionsEnabled: false, customPermissions: [], email: null };

function row(action: string, beforeValue: unknown, afterValue: unknown, extra: Record<string, unknown> = {}) {
  return {
    id: "log", action, beforeValue, afterValue, ipAddress: "1.2.3.4", userAgent: "Mozilla/5.0", createdAt: new Date("2026-12-28T04:00:00Z"),
    actorAccount: { displayName: "hr", adminRole: "user", employee: { fullName: "QA Nhân Sự", avatarUrl: null } }, employee: null, ...extra
  } as never;
}
const describeRow = (...args: Parameters<typeof row>) => describeAccountActivity(row(...args), groups, "QA-1");

describe("AU-04 account activity wording", () => {
  it.each([
    ["đã khóa tài khoản", "active", "closed"], ["đã mở khóa tài khoản", "closed", "active"], ["đã kích hoạt tài khoản", "pending_activation", "active"]
  ])("%s", (action, from, to) => {
    const [item] = describeRow("account.update", { ...snapshot, accountStatus: from }, { ...snapshot, accountStatus: to });
    expect(item).toMatchObject({ action, actor: { name: "QA Nhân Sự" }, ipAddress: "1.2.3.4", userAgent: "Mozilla/5.0" });
  });

  it("lists the old and new group with their account types", () => {
    const [item] = describeRow("account.update", snapshot, { ...snapshot, permissionGroupId: "g2" });
    expect(item.action).toBe("đã cập nhật nhóm người dùng");
    expect(item.lines.map(({ label }) => label)).toEqual(["Nhóm cũ: Nhân viên", "Loại tài khoản cũ: STANDARD", "Nhóm mới: Quản lý", "Loại tài khoản mới: PROFESSIONAL"]);
    expect(item.hasPermissions).toBe(true);
  });

  it("shows creation and activation of an account created active, only creation of a scheduled one", () => {
    expect(describeRow("account.create", null, snapshot).map(({ action }) => action)).toEqual(["đã kích hoạt tài khoản", "đã tạo mới"]);
    expect(describeRow("account.create", null, { ...snapshot, accountStatus: "pending_activation" }).map(({ action }) => action)).toEqual(["đã tạo mới"]);
  });

  it("skips saves that changed nothing and never shows a snapshot value it does not know", () => {
    expect(describeRow("account.update", snapshot, snapshot)).toEqual([]);
    const view = { enabled: true, overrides: [{ key: "a", mode: "grant" }], group: { id: "g1", name: "Nhân viên" } };
    expect(describeRow("account.permission_overrides.update", view, { ...view, note: "x" })).toEqual([]);
    expect(describeRow("account.permission_overrides.update", { ...view, enabled: false }, view)[0].lines[1]).toEqual({ label: "Tùy chỉnh quyền: Có" });
    const [emailOnly] = describeRow("account.update", { email: "old@example.com" }, { email: null });
    expect(emailOnly).toMatchObject({ hasPermissions: false, lines: [{ label: "Email cũ: old@example.com" }, { label: "Email mới: --" }] });
  });

  it("names the system, the admin, and hides the web server's own address", () => {
    expect(describeRow("account.password.reset", null, {}, { actorAccount: null })[0].actor.name).toBe("Hệ thống");
    expect(describeRow("account.password.reset", null, {}, { actorAccount: { displayName: "x", adminRole: "system_admin", employee: null } })[0].actor.name).toBe("Admin");
    expect(describeRow("account.password.reset", null, {}, { userAgent: "node", ipAddress: "172.18.0.9" })[0]).toMatchObject({ ipAddress: null, userAgent: null });
  });
});

describe("AU-04 account activity service", () => {
  function setup(logs: Array<{ id: string }>) {
    const prisma = {
      userAccount: { findUnique: jest.fn().mockResolvedValue({ employee: { id: "emp", code: "QA-1" } }) },
      permissionGroup: { findMany: jest.fn().mockResolvedValue([...groups.values()]), findUnique: jest.fn() },
      permissionDefinition: { findMany: jest.fn().mockResolvedValue([{ key: "a", scopable: true, defaultScope: "self" }, { key: "b", scopable: false, defaultScope: null }]) },
      auditLog: {
        findFirst: jest.fn().mockResolvedValue({ id: "x" }),
        findMany: jest.fn().mockImplementation(async ({ cursor, take }: { cursor?: { id: string }; take: number }) => {
          const start = cursor ? logs.findIndex(({ id }) => id === cursor.id) + 1 : 0;
          return logs.slice(start, start + take);
        })
      }
    };
    return { prisma, service: new AccountActivityService(prisma as never) };
  }
  const log = (index: number, noop = false) => ({ ...(row(noop ? "account.update" : "account.password.reset", noop ? snapshot : null, noop ? snapshot : {}) as object), id: `log-${index}` });

  it("pages through every visible entry once, reading past entries that changed nothing", async () => {
    const logs = Array.from({ length: 95 }, (_, index) => log(index, index % 5 === 1 || (index > 20 && index < 65)));
    const { service } = setup(logs);
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await service.list("acc", cursor);
      expect(page.items.length).toBeLessThanOrEqual(10);
      seen.push(...page.items.map(({ id }) => id));
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(seen).toEqual(logs.filter((entry) => (entry as unknown as { action: string }).action === "account.password.reset").map(({ id }) => id));
  });

  it("rejects a cursor from another account", async () => {
    const { service, prisma } = setup([]);
    prisma.auditLog.findFirst.mockResolvedValue(null);
    await expect(service.list("acc", "foreign")).rejects.toBeInstanceOf(NotFoundException);
  });

  it("rebuilds permissions from the group as it was, before its next change", async () => {
    const { service, prisma } = setup([]);
    prisma.auditLog.findFirst
      .mockResolvedValueOnce({ action: "account.update", createdAt: new Date(), afterValue: { ...snapshot, customPermissionsEnabled: true, customPermissions: ["b"] } })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ beforeValue: { id: "g1", status: "active", permissions: ["a"], permissionScopes: { a: "department" } } });
    expect(await service.permissionsAt("acc", "log")).toEqual({ grants: [
      { key: "a", scopable: true, scope: "department", sources: ["group"] }, { key: "b", scopable: false, scope: "company", sources: ["custom"] }
    ] });
    expect(prisma.permissionGroup.findUnique).not.toHaveBeenCalled();
  });
});

describe("browser origin forwarded by the web server", () => {
  const forwarded = { "user-agent": "node", "x-helios-client-ip": "1.2.3.4", "x-helios-client-agent": "Mozilla%2F5.0" };

  it("is used only with the service token", () => {
    const real = { ipAddress: "172.18.0.9", userAgent: "node" };
    expect(clientOrigin({ ip: "172.18.0.9", headers: { ...forwarded, "x-helios-web-token": "secret" } }, "secret")).toEqual({ ipAddress: "1.2.3.4", userAgent: "Mozilla/5.0" });
    expect(clientOrigin({ ip: "172.18.0.9", headers: { ...forwarded, "x-helios-web-token": "wrong!" } }, "secret")).toEqual(real);
    expect(clientOrigin({ ip: "172.18.0.9", headers: forwarded }, "")).toEqual(real);
    expect(clientOrigin({ ip: "172.18.0.9", headers: { ...forwarded, "x-helios-web-token": "" } }, "")).toEqual(real);
  });
});
