import { getPermissionGroupHistory, type AccountPermission, type PermissionGroupSnapshot } from "@/lib/account-access-api";
import { groupChanges, permissionText } from "@/lib/permission-group-changes";
import { groupPermissionCell } from "@/lib/permission-scope-options";
import type { CategoryHistory, CategoryHistoryQuery } from "@/lib/personnel-category-types";
import { filterGroupPermissionSectionsByCatalog, groupPermissionModuleSections, hasGroupSystemPermissions } from "@/lib/user-group-permission-model";

function fieldsOf(group: PermissionGroupSnapshot, permissions: AccountPermission[]) {
  const scopable = new Set(permissions.filter((permission) => permission.scopable).map(({ key }) => key));
  const sections = filterGroupPermissionSectionsByCatalog(groupPermissionModuleSections, permissions).map(({ category, items }) => ({
    category,
    items: items.filter((item) => item.permissionKeys.some((key) => group.permissionKeys.includes(key))).map((item) => ({
      label: item.label,
      cells: (["manage", "view", "create"] as const).map((column) => groupPermissionCell(item, column, group, scopable))
        .filter((text): text is string => Boolean(text) && text !== "Không tạo mới")
    }))
  }));
  return { name: group.name, licensePlan: group.licensePlan, isDefault: group.isDefault, systemAdmin: hasGroupSystemPermissions(group.permissionKeys), permissions: permissionText(sections) };
}

export async function loadPermissionGroupHistory(groupId: string, query: CategoryHistoryQuery = {}): Promise<{ ok: true; data: CategoryHistory } | { ok: false; error: string }> {
  try {
    const params = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]));
    const { history, permissions } = await getPermissionGroupHistory(groupId, params);
    return {
      ok: true,
      data: {
        nextPage: history.nextPage,
        entries: history.entries.map(({ id, action, createdAt, actor, before, after }) => ({
          id, action, createdAt, actor: actor?.name ?? null, actorAvatarUrl: actor?.avatarUrl ?? null, changedFields: [],
          ...(action === "update" ? { verb: "đã sửa nhóm người dùng" } : {}),
          ...(action === "update" && before && after ? { details: groupChanges(fieldsOf(before, permissions), fieldsOf(after, permissions)) } : {}),
          ...(action === "create" && after ? { lines: [`Tên nhóm: ${after.name}`, `Nhóm người dùng: ${after.licensePlan.toUpperCase()}`] } : {})
        }))
      }
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Không tải được lịch sử hoạt động." };
  }
}
