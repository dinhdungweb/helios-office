import { Injectable, NotFoundException } from "@nestjs/common";
import { ApiPropertyOptional } from "@nestjs/swagger";
import type { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from "class-validator";
import { PrismaService } from "../../common/prisma/prisma.service";
import { CATALOG_HISTORY_ACTIONS, catalogHistoryWhere, type CatalogHistoryQuery } from "../employee-records/personnel-catalog";
import { AccountAccessService, protectedPermissionGroupIds } from "./account-access.service";

const ENTITY = "PermissionGroup";
const PREFIX = "permission_group.";
const PAGE_SIZE = 50;

// The keys behind "Cho phép quản trị hệ thống"; the same list as groupSystemPermissionKeys of the web app.
const SYSTEM_KEYS = ["system.organization.manage", "system.accounts.manage", "system.approval_flow.manage", "system.open_api.manage", "system.branding.manage"];
export const isSystemGroup = (permissions: string[]) => SYSTEM_KEYS.every((key) => permissions.includes(key));

export class PermissionGroupHistoryQueryDto implements CatalogHistoryQuery {
  @ApiPropertyOptional() @IsOptional() @IsString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() to?: string;
  @ApiPropertyOptional({ enum: CATALOG_HISTORY_ACTIONS }) @IsOptional() @IsIn(CATALOG_HISTORY_ACTIONS) action?: CatalogHistoryQuery["action"];
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(10_000) page?: number;
}

const actorSelect = {
  actorAccountId: true,
  actorAccount: { select: { displayName: true, adminRole: true, employee: { select: { avatarUrl: true } } } },
  employee: { select: { fullName: true, avatarUrl: true } }
} satisfies Prisma.AuditLogSelect;
type Actor = Prisma.AuditLogGetPayload<{ select: typeof actorSelect }>;

function person({ actorAccountId, actorAccount, employee }: Actor) {
  const name = actorAccount?.adminRole === "system_admin" ? "Admin" : actorAccount?.displayName ?? employee?.fullName;
  return name ? { accountId: actorAccount ? actorAccountId : null, name, avatarUrl: actorAccount?.employee?.avatarUrl ?? employee?.avatarUrl ?? null } : null;
}

// Only what the page compares, never the whole audit payload.
function snapshot(value: Prisma.JsonValue | null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return {
    name: String(value.name ?? ""), licensePlan: String(value.licensePlan ?? ""), isDefault: value.isDefault === true,
    permissionKeys: Array.isArray(value.permissions) ? value.permissions.map(String) : [], permissionScopes: value.permissionScopes ?? {}
  };
}

// AU-08: the group list and the history of a group. Who created and last changed a group is read from the audit log.
@Injectable()
export class PermissionGroupsService {
  constructor(private readonly prisma: PrismaService, private readonly access: AccountAccessService) {}

  async list() {
    const [groups, entries, accounts] = await Promise.all([
      this.access.findGroups(),
      this.prisma.auditLog.findMany({
        where: { entityType: ENTITY, action: { in: [PREFIX + "create", PREFIX + "update"] } },
        select: { entityId: true, action: true, createdAt: true, ...actorSelect }, orderBy: [{ createdAt: "asc" }, { id: "asc" }]
      }),
      this.prisma.userAccount.groupBy({ by: ["permissionGroupId", "accountStatus"], where: { adminRole: "user", permissionGroupId: { not: null } }, _count: true })
    ]);
    const created = new Map<string, (typeof entries)[number]>();
    const updated = new Map<string, (typeof entries)[number]>();
    // A deleted group leaves its entries behind, and a new group of the same name gets the same id.
    const since = new Map(groups.map((group) => [group.id, group.createdAt]));
    for (const entry of entries) if (entry.createdAt >= (since.get(entry.entityId) ?? entry.createdAt)) (entry.action === PREFIX + "create" ? created : updated).set(entry.entityId, entry);
    const count = (id: string, status: string) => accounts.find((row) => row.permissionGroupId === id && row.accountStatus === status)?._count ?? 0;

    return groups.map((group) => {
      const [first, last] = [created.get(group.id), updated.get(group.id)];
      return {
        ...group,
        createdBy: first ? person(first) : null,
        updatedBy: last ? person(last) : null,
        // The row's own updatedAt also moves with changes nobody made on this page.
        updatedAt: last?.createdAt ?? null,
        activeAccounts: count(group.id, "active"),
        lockedAccounts: count(group.id, "closed"),
        // 1Office offers Xóa only for a group without accounts.
        deletable: group.memberCount === 0 && !protectedPermissionGroupIds.has(group.id)
      };
    });
  }

  async history(id: string, query: CatalogHistoryQuery) {
    const group = await this.prisma.permissionGroup.findUnique({ where: { id }, select: { createdAt: true } });
    if (!group) throw new NotFoundException("Nhóm không còn tồn tại.");
    const where = catalogHistoryWhere(ENTITY, PREFIX, id, query);
    // Closing and reopening a group is what the filter calls "Chuyển trạng thái".
    const status = ["archive", "restore"];
    const actions = query.action === "status" ? status : query.action ? [query.action] : ["create", "update", "delete", ...status];
    const page = query.page ?? 1;
    const rows = await this.prisma.auditLog.findMany({
      where: { ...where, action: { in: actions.map((action) => PREFIX + action) }, AND: { createdAt: { gte: group.createdAt } } },
      select: { id: true, action: true, createdAt: true, beforeValue: true, afterValue: true, ...actorSelect },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE + 1
    });
    return {
      entries: rows.slice(0, PAGE_SIZE).map((row) => {
        const action = row.action.slice(PREFIX.length);
        return { id: row.id, action: status.includes(action) ? "status" : action, createdAt: row.createdAt, actor: person(row), before: snapshot(row.beforeValue), after: snapshot(row.afterValue) };
      }),
      nextPage: rows.length > PAGE_SIZE ? page + 1 : null
    };
  }
}
