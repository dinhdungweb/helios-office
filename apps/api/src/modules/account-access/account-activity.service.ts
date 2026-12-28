import { Injectable, NotFoundException } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { groupAndCustomGrants } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";

const PAGE_SIZE = 10;
const BATCH_SIZE = 40;

// Wording follows 1Office (user detail, "Lịch sử hoạt động"). Forced sign-out and the login email are
// Helios-only actions, so they have no 1Office wording to copy.
const PASSWORD_CHANGED = "đã thay đổi mật khẩu";
const ACCOUNT_LOCKED = "đã khóa tài khoản";
const SIMPLE_ACTIONS: Record<string, string> = {
  "account.password.reset": PASSWORD_CHANGED,
  "account.password.change": PASSWORD_CHANGED,
  "account.password.change_temporary": PASSWORD_CHANGED,
  "account.invite.sent": "đã gửi email thông tin đăng nhập",
  "account.invite.resent": "đã gửi email thông tin đăng nhập",
  "account.force_logout": "đã buộc đăng xuất",
  "account.two_factor.reset": "đã đặt lại bảo mật 2 lớp",
  "employee.termination_account_locked": ACCOUNT_LOCKED,
  "employee_employment.account_closed": ACCOUNT_LOCKED
};
const EMPLOYEE_ACTIONS = ["employee.termination_account_locked", "employee_employment.account_closed"];
const ACCOUNT_ACTIONS = [
  "account.create", "account.update", "account.permission_overrides.update",
  ...Object.keys(SIMPLE_ACTIONS).filter((action) => !EMPLOYEE_ACTIONS.includes(action))
];

const auditSelect = {
  id: true, action: true, beforeValue: true, afterValue: true, ipAddress: true, userAgent: true, createdAt: true,
  actorAccount: { select: { displayName: true, adminRole: true, employee: { select: { fullName: true, avatarUrl: true } } } },
  employee: { select: { fullName: true, avatarUrl: true } }
} satisfies Prisma.AuditLogSelect;
type AuditRow = Prisma.AuditLogGetPayload<{ select: typeof auditSelect }>;
type Values = Record<string, unknown>;
type GroupInfo = { id: string; name: string; licensePlan: string };

export type ActivityLine = { label: string; strong?: string };
export type AccountActivity = {
  id: string;
  auditId: string;
  actor: { name: string; avatarUrl: string | null };
  action: string;
  createdAt: Date;
  lines: ActivityLine[];
  hasPermissions: boolean;
  ipAddress: string | null;
  userAgent: string | null;
};

function values(value: unknown): Values {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Values : {};
}

function strings(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

// Before the web server forwarded the browser's origin, entries recorded the web server itself.
function clientOrigin(row: Pick<AuditRow, "ipAddress" | "userAgent">) {
  const fromServer = !row.userAgent || row.userAgent === "node";
  return { ipAddress: fromServer ? null : row.ipAddress, userAgent: fromServer ? null : row.userAgent };
}

function actorOf(row: AuditRow) {
  const account = row.actorAccount;
  const employee = account?.employee ?? row.employee;
  if (account?.adminRole === "system_admin") return { name: "Admin", avatarUrl: null };
  return { name: employee?.fullName ?? account?.displayName ?? "Hệ thống", avatarUrl: employee?.avatarUrl ?? null };
}

const TRACKED_FIELDS = ["displayName", "adminRole", "customPermissionsEnabled", "customPermissions", "customRevokedPermissions", "customPermissionScopes"];

// One audit entry becomes the entries 1Office would list: usually one, two for an account created
// active (created + activated), none when a save changed nothing.
export function describeAccountActivity(row: AuditRow, groups: Map<string, GroupInfo>, employeeCode?: string | null): AccountActivity[] {
  const before = values(row.beforeValue);
  const after = values(row.afterValue);
  const base = { auditId: row.id, actor: actorOf(row), createdAt: row.createdAt, ...clientOrigin(row) };
  const item = (action: string, lines: ActivityLine[] = [], hasPermissions = false, suffix = ""): AccountActivity =>
    ({ ...base, id: row.id + suffix, action, lines, hasPermissions });

  if (SIMPLE_ACTIONS[row.action]) return [item(SIMPLE_ACTIONS[row.action])];

  const groupOf = (id: unknown) => typeof id === "string" ? groups.get(id) : undefined;
  const plan = (group?: GroupInfo) => group?.licensePlan.toUpperCase() ?? "--";
  const customLine = (enabled: unknown, groupName: string | undefined): ActivityLine => enabled
    ? { label: "Tùy chỉnh quyền: Có" }
    : { label: "Tùy chỉnh quyền: Không. Kế thừa quyền và loại tài khoản của nhóm ", strong: groupName ?? "--" };

  if (row.action === "account.permission_overrides.update") {
    const same = JSON.stringify([before.enabled, before.overrides]) === JSON.stringify([after.enabled, after.overrides]);
    if (same) return [];
    const group = values(after.group);
    return [item("đã sửa tài khoản", [
      { label: "Không thay đổi nhóm người dùng" },
      customLine(after.enabled, typeof group.name === "string" ? group.name : undefined),
      { label: `Loại tài khoản: ${plan(groupOf(group.id))}` }
    ], true)];
  }

  const group = groupOf(after.permissionGroupId);

  if (row.action === "account.create") {
    const created = item("đã tạo mới", employeeCode ? [{ label: `Mã NS: ${employeeCode}` }] : [], false, ":created");
    if (after.accountStatus !== "active") return [created];
    return [item("đã kích hoạt tài khoản", [{ label: `Nhóm: ${group?.name ?? "--"}, Loại tài khoản: ${plan(group)}` }], true), created];
  }

  const statusChanged = before.accountStatus !== after.accountStatus;
  const groupChanged = before.permissionGroupId !== after.permissionGroupId;
  if (statusChanged && after.accountStatus === "closed") return [item(ACCOUNT_LOCKED)];
  if (statusChanged && after.accountStatus === "active") {
    return before.accountStatus === "closed"
      ? [item("đã mở khóa tài khoản", [
          { label: groupChanged ? `Nhóm mới: ${group?.name ?? "--"}` : "Không thay đổi nhóm người dùng" },
          customLine(after.customPermissionsEnabled, group?.name)
        ])]
      : [item("đã kích hoạt tài khoản", [{ label: `Nhóm: ${group?.name ?? "--"}, Loại tài khoản: ${plan(group)}` }], true)];
  }
  if (groupChanged) {
    const previous = groupOf(before.permissionGroupId);
    return [item("đã cập nhật nhóm người dùng", [
      { label: `Nhóm cũ: ${previous?.name ?? "--"}` }, { label: `Loại tài khoản cũ: ${plan(previous)}` },
      { label: `Nhóm mới: ${group?.name ?? "--"}` }, { label: `Loại tài khoản mới: ${plan(group)}` }
    ], true)];
  }

  const emailChanged = (before.email ?? null) !== (after.email ?? null);
  const changed = statusChanged || emailChanged || TRACKED_FIELDS.some((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]));
  if (!changed) return [];
  const full = "permissionGroupId" in after;
  return [item("đã sửa tài khoản", [
    ...(emailChanged ? [{ label: `Email cũ: ${before.email ?? "--"}` }, { label: `Email mới: ${after.email ?? "--"}` }] : []),
    ...(full ? [{ label: "Không thay đổi nhóm người dùng" }, customLine(after.customPermissionsEnabled, group?.name)] : [])
  ], full)];
}

@Injectable()
export class AccountActivityService {
  constructor(private readonly prisma: PrismaService) {}

  async list(accountId: string, before?: string) {
    const account = await this.account(accountId);
    const where = this.where(accountId, account.employee?.id);
    if (before && !(await this.prisma.auditLog.findFirst({ where: { ...where, id: before }, select: { id: true } }))) {
      throw new NotFoundException("Không tìm thấy vị trí tiếp theo trong lịch sử. Tải lại trang.");
    }
    const groups = new Map((await this.prisma.permissionGroup.findMany({ select: { id: true, name: true, licensePlan: true } }))
      .map((group) => [group.id, { ...group, licensePlan: String(group.licensePlan) }]));

    // Entries that changed nothing are skipped, so read on until one page is full.
    const items: AccountActivity[] = [];
    let cursor = before;
    let last = before;
    for (;;) {
      const rows = await this.prisma.auditLog.findMany({
        where, select: auditSelect, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: BATCH_SIZE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {})
      });
      for (const row of rows) {
        const entries = describeAccountActivity(row, groups, account.employee?.code);
        if (entries.length && items.length >= PAGE_SIZE) return { items, nextCursor: last ?? null };
        items.push(...entries);
        last = row.id;
      }
      if (rows.length < BATCH_SIZE) return { items, nextCursor: null };
      cursor = rows[rows.length - 1].id;
    }
  }

  // "Phân quyền: Chi tiết": what the account held right after that entry.
  async permissionsAt(accountId: string, auditId: string) {
    const account = await this.account(accountId);
    const entry = await this.prisma.auditLog.findFirst({
      where: { ...this.where(accountId, account.employee?.id), id: auditId, action: { startsWith: "account." } },
      select: { action: true, afterValue: true, createdAt: true }
    });
    const after = values(entry?.afterValue);
    const isOverrides = entry?.action === "account.permission_overrides.update";
    if (!entry || (!isOverrides && !("permissionGroupId" in after))) throw new NotFoundException("Không có thông tin phân quyền cho hoạt động này.");

    const definitions = await this.prisma.permissionDefinition.findMany({
      select: { key: true, scopable: true, defaultScope: true }, orderBy: { sortOrder: "asc" }
    });
    if (after.adminRole === "system_admin") {
      return { grants: definitions.map(({ key, scopable }) => ({ key, scopable, scope: "company", sources: ["system_admin"] })) };
    }

    const overrides = Array.isArray(after.overrides) ? after.overrides.map(values) : [];
    const keysOf = (mode: string) => overrides.filter((item) => item.mode === mode).map((item) => String(item.key));
    const group = isOverrides ? values(after.group) : await this.groupAt(after.permissionGroupId, entry.createdAt);
    return {
      grants: groupAndCustomGrants({
        customPermissionsEnabled: Boolean(isOverrides ? after.enabled : after.customPermissionsEnabled),
        customPermissions: isOverrides ? keysOf("grant") : strings(after.customPermissions),
        customRevokedPermissions: isOverrides ? keysOf("revoke") : strings(after.customRevokedPermissions),
        customPermissionScopes: (isOverrides
          ? Object.fromEntries(overrides.flatMap((item) => item.scope ? [[String(item.key), item.scope]] : []))
          : after.customPermissionScopes ?? {}) as Prisma.JsonValue,
        permissionGroup: group && group.id ? {
          status: String(group.status), permissions: strings(group.permissions), permissionScopes: (group.permissionScopes ?? {}) as Prisma.JsonValue
        } : null
      }, definitions)
    };
  }

  // The group as it was: its last change up to then, else the state before its first change after,
  // else (never changed since) the group today.
  private async groupAt(groupId: unknown, at: Date): Promise<Values | null> {
    if (typeof groupId !== "string") return null;
    const where = { entityType: "PermissionGroup", entityId: groupId };
    const earlier = await this.prisma.auditLog.findFirst({
      where: { ...where, createdAt: { lte: at } }, orderBy: { createdAt: "desc" }, select: { afterValue: true }
    });
    if (Array.isArray(values(earlier?.afterValue).permissions)) return values(earlier?.afterValue);
    const later = await this.prisma.auditLog.findFirst({
      where: { ...where, createdAt: { gt: at } }, orderBy: { createdAt: "asc" }, select: { beforeValue: true }
    });
    if (Array.isArray(values(later?.beforeValue).permissions)) return values(later?.beforeValue);
    return this.prisma.permissionGroup.findUnique({
      where: { id: groupId }, select: { id: true, status: true, permissions: true, permissionScopes: true }
    });
  }

  private async account(id: string) {
    const account = await this.prisma.userAccount.findUnique({ where: { id }, select: { employee: { select: { id: true, code: true } } } });
    if (!account) throw new NotFoundException(`Account ${id} was not found`);
    return account;
  }

  // HR locks the account when an employee leaves and records it on the employee.
  private where(accountId: string, employeeId?: string): Prisma.AuditLogWhereInput {
    return { OR: [
      { entityType: "UserAccount", entityId: accountId, action: { in: ACCOUNT_ACTIONS } },
      ...(employeeId ? [{ entityType: "Employee", entityId: employeeId, action: { in: EMPLOYEE_ACTIONS } }] : [])
    ] };
  }
}
