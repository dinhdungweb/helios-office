import { Fragment } from "react";
import { FormCheckbox } from "@/components/ui/form-controls";
import type { AccountPermission, EffectivePermissionGrant } from "@/lib/account-access-api";
import { isDataScopeLevel } from "@/lib/data-scope";
import { scopeOptionLabels } from "@/lib/permission-scope-options";
import {
  filterGroupPermissionSectionsByCatalog,
  getGroupPermissionActionKeys,
  groupPermissionModuleSections,
  type GroupPermissionActionColumn,
  type GroupPermissionItem
} from "@/lib/user-group-permission-model";

function PermissionCheckbox({ checked }: { checked: boolean }) {
  return (
    <FormCheckbox
      checked={checked}
      className="admin-account-permission-checkbox"
      label={<span className="sr-only">{checked ? "Được cấp quyền" : "Không được cấp quyền"}</span>}
      readOnly
    />
  );
}

function isPermissionModuleSelected(item: GroupPermissionItem, allowedKeys: Set<string>) {
  return item.permissionKeys.some((permissionKey) => allowedKeys.has(permissionKey));
}

// For catalogue items without their own wording for a column the account does hold.
const DEFAULT_COLUMN_LABELS: Record<GroupPermissionActionColumn, string> = {
  manage: "Được quản lý",
  view: "Được xem",
  create: "Được tạo mới"
};

const GRANT_SOURCE_LABELS: Record<EffectivePermissionGrant["sources"][number], string> = {
  group: "Theo nhóm",
  custom: "Cấp riêng",
  system_admin: "Quản trị hệ thống"
};

// AU-12: the real scope and where the grant comes from, rather than the catalogue's generic label.
function PermissionCell({
  column,
  grantsByKey,
  item,
  allowedKeys
}: {
  column: GroupPermissionActionColumn;
  grantsByKey: Map<string, EffectivePermissionGrant>;
  item: GroupPermissionItem;
  allowedKeys: Set<string>;
}) {
  const keys = getGroupPermissionActionKeys(item, column).filter((key) => allowedKeys.has(key));
  if (keys.length === 0) return <>--</>;

  const grant = keys.map((key) => grantsByKey.get(key)).find(Boolean);
  const scopeLabel =
    grant?.scopable && column !== "create" && isDataScopeLevel(grant.scope)
      ? scopeOptionLabels[column][grant.scope]
      : item[column] ?? DEFAULT_COLUMN_LABELS[column];

  return (
    <span className="admin-account-permission-grant">
      {scopeLabel}
      {grant ? <small>{grant.sources.map((source) => GRANT_SOURCE_LABELS[source]).join(" + ")}</small> : null}
    </span>
  );
}

export function AccountPermissionTable({
  allowedKeys: fallbackKeys = [],
  grants,
  permissions
}: {
  allowedKeys?: string[];
  grants: EffectivePermissionGrant[] | null;
  permissions: AccountPermission[];
}) {
  // Prefer what the API resolved (it applies revokes and scopes); fall back to the account list.
  const allowedKeys = new Set(grants ? grants.map((grant) => grant.key) : fallbackKeys);
  const grantsByKey = new Map((grants ?? []).map((grant) => [grant.key, grant]));
  const sections = filterGroupPermissionSectionsByCatalog(groupPermissionModuleSections, permissions)
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => isPermissionModuleSelected(item, allowedKeys))
    }))
    .filter((section) => section.items.length > 0);

  return (
    <div className="admin-account-permission-shell" tabIndex={0} aria-label="Bảng chi tiết quyền có thể cuộn ngang">
      <table className="admin-account-permission-table">
        <thead>
          <tr>
            <th scope="col">Đối tượng</th>
            <th scope="col">Quản lý</th>
            <th scope="col">Xem</th>
            <th scope="col">Tạo mới</th>
          </tr>
        </thead>
        <tbody>
          {sections.map((section) => (
            <Fragment key={section.category}>
              <tr className="is-category">
                <th scope="row">
                  <PermissionCheckbox checked />
                  <strong>{section.category}</strong>
                </th>
                <td>--</td>
                <td>--</td>
                <td>--</td>
              </tr>
              {section.items.map((item) => (
                <tr key={item.id}>
                  <th scope="row">
                    <PermissionCheckbox checked />
                    <span>{item.label}</span>
                  </th>
                  <td><PermissionCell allowedKeys={allowedKeys} column="manage" grantsByKey={grantsByKey} item={item} /></td>
                  <td><PermissionCell allowedKeys={allowedKeys} column="view" grantsByKey={grantsByKey} item={item} /></td>
                  <td><PermissionCell allowedKeys={allowedKeys} column="create" grantsByKey={grantsByKey} item={item} /></td>
                </tr>
              ))}
            </Fragment>
          ))}
          {sections.length === 0 ? (
            <tr>
              <td colSpan={4}>
                <span className="account-empty-state">Chưa có dữ liệu phân quyền.</span>
              </td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
