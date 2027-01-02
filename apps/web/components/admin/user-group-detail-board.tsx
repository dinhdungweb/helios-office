"use client";

import { Fragment, useCallback, useState, useTransition, type ComponentType } from "react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChangedFieldsDetail } from "@/components/admin/contract-history-detail";
import { DepartmentConfirmDialog } from "@/components/admin/department-catalog-dialog";
import { PersonnelCategoryHistoryDialog } from "@/components/admin/personnel-category-history";
import { ResponsiveToolbarActionMenu, type ResponsiveToolbarAction } from "@/components/admin/responsive-toolbar-action-menu";
import { RequestPersonAvatar } from "@/components/user/request-person-avatar";
import { Badge } from "@/components/ui/badge";
import { FormCheckbox } from "@/components/ui/form-controls";
import { PageToasts, type PageNotice } from "@/components/ui/page-toasts";
import { RowActionConfiguration } from "@/components/ui/row-action-configuration";
import { useActionGroups } from "@/components/ui/use-action-groups";
import { deletePermissionGroupsAction, getPermissionGroupHistoryAction } from "@/lib/account-access-actions";
import type { AccountLifecycleStatus, AccountPermission, ManagedUserAccount, PermissionGroup } from "@/lib/account-access-api";
import { ArrowSquareOut, Clock, Copy, MagicWand, PencilSimple, Plus, Trash } from "@/lib/icons";
import { groupPermissionCell } from "@/lib/permission-scope-options";
import type { CategoryHistory, CategoryHistoryQuery } from "@/lib/personnel-category-types";
import { filterGroupPermissionSectionsByCatalog, groupPermissionModuleSections, hasGroupSystemPermissions } from "@/lib/user-group-permission-model";
import css from "@/components/admin/user-group.module.css";

const LIST = "/admin/settings/accounts/groups";
type Action = "edit" | "delete" | "copy" | "history";
const definitions: Record<Action, { label: string; Icon: ComponentType<{ size?: number; "aria-hidden"?: "true" }> }> = {
  edit: { label: "Sửa", Icon: PencilSimple }, delete: { label: "Xóa", Icon: Trash }, copy: { label: "Nhân bản", Icon: Copy }, history: { label: "Lịch sử hoạt động", Icon: Clock }
};
const defaults: Action[][] = [["edit", "delete", "copy", "history"]];
const yes = (value: boolean) => value ? "Có" : "Không";

// AU-08: page of one group.
export function UserGroupDetailBoard({ group, accounts, permissions, history }: {
  group: PermissionGroup;
  accounts: ManagedUserAccount[];
  permissions: AccountPermission[];
  history: CategoryHistory | null;
}) {
  const router = useRouter();
  const tab = useSearchParams().get("tab") === "accounts" ? "accounts" : "detail";
  const [open, setOpen] = useState<"delete" | "history" | null>(null);
  const [notice, setNotice] = useState<PageNotice | null>(null);
  const [deleting, remove] = useTransition();
  const { groups, ready, setGroups, configuring, setConfiguring, endpoint } = useActionGroups("admin.user-groups.detail-actions", defaults);
  const loadHistory = useCallback((query: CategoryHistoryQuery) => getPermissionGroupHistoryAction(group.id, query), [group.id]);
  const href = `${LIST}/${encodeURIComponent(group.id)}`;
  const run: Record<Action, () => void> = {
    edit: () => router.push(`${href}/edit` as Route),
    delete: () => setOpen("delete"),
    copy: () => router.push(`${LIST}/new?copy=${encodeURIComponent(group.id)}` as Route),
    history: () => setOpen("history")
  };
  const actions: ResponsiveToolbarAction[] = [
    ...groups.flat().filter((key) => key !== "delete" || group.deletable).map((key) => {
      const { label, Icon } = definitions[key];
      return { key, icon: <Icon size={16} aria-hidden="true" />, label: key === "history" ? "Lịch sử" : label, onClick: run[key] };
    }),
    { key: "customize", icon: <MagicWand size={16} aria-hidden="true" />, label: "Tùy chỉnh", disabled: !ready, onClick: () => setConfiguring(true) }
  ];
  const fields = [
    ["Tên nhóm", group.name], ["Nhóm người dùng", (group.licensePlan ?? "--").toUpperCase()], ["Quản trị hệ thống", yes(hasGroupSystemPermissions(group.permissionKeys))],
    ["Nhóm mặc định", yes(group.isDefault)], ["Tài khoản hoạt động", group.activeAccounts]
  ];

  return <main className="admin-group-detail-page" aria-label={`Chi tiết nhóm ${group.name}`}>
    <PageToasts items={notice ? [notice] : []} />
    <section className={`admin-user-toolbar has-responsive-actions ${css.bar}`} aria-label="Thao tác nhóm">
      <nav className={css.tabs} aria-label="Nội dung nhóm">
        <Link href={href as Route} replace aria-current={tab === "detail" ? "page" : undefined}>Chi tiết</Link>
        <Link href={`${href}?tab=accounts` as Route} replace aria-current={tab === "accounts" ? "page" : undefined}>Danh sách tài khoản ({accounts.length})</Link>
      </nav>
      <ResponsiveToolbarActionMenu ariaLabel="Mở menu thao tác" actions={actions} />
    </section>

    {tab === "accounts" ? <AccountTable accounts={accounts} plan={(group.licensePlan ?? "--").toUpperCase()} /> : <div className="admin-group-detail-layout">
      <div className="admin-group-detail-main">
        <section className="admin-account-detail-panel" aria-labelledby="group-info">
          <header className="admin-account-detail-panel-header"><h2 id="group-info">Thông tin chung</h2></header>
          <dl className="admin-account-field-grid admin-group-detail-field-grid">
            {fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
          </dl>
        </section>
        <section className="admin-account-detail-panel admin-group-detail-permission-panel" aria-labelledby="group-permissions">
          <header className="admin-account-detail-panel-header"><h2 id="group-permissions">Chi tiết quyền</h2></header>
          <PermissionTable group={group} permissions={permissions} />
        </section>
      </div>
      <aside className="admin-group-detail-side">
        <section className="admin-account-detail-panel admin-account-activity-panel" aria-labelledby="group-history">
          <header className="admin-account-detail-panel-header"><h2 id="group-history">Lịch sử hoạt động</h2></header>
          <HistoryPanel key={history?.entries[0]?.id ?? "none"} first={history} load={loadHistory} />
        </section>
      </aside>
    </div>}

    {open === "delete" ? <DepartmentConfirmDialog pending={deleting} onClose={() => setOpen(null)} onConfirm={() => remove(async () => {
      const { deleted, errors } = await deletePermissionGroupsAction([group.id]);
      if (deleted) return router.replace(`${LIST}?deleted=1` as Route);
      setOpen(null);
      setNotice({ id: crypto.randomUUID(), tone: "error", text: errors.join(" ") });
    })}>Bạn có chắc muốn xóa bản ghi này</DepartmentConfirmDialog> : null}
    {open === "history" ? <PersonnelCategoryHistoryDialog item={group} loadHistory={loadHistory} changesOnly onClose={() => setOpen(null)} /> : null}
    {configuring ? <RowActionConfiguration title="Tùy chỉnh tác vụ chi tiết Nhóm người dùng" groups={groups} defaults={defaults} actions={definitions}
      endpoint={endpoint} onDone={setGroups} onClose={() => setConfiguring(false)} /> : null}
  </main>;
}

// Every module, ticked or not, so what the group lacks is visible too.
function PermissionTable({ group, permissions }: { group: PermissionGroup; permissions: AccountPermission[] }) {
  const scopable = new Set(permissions.filter((permission) => permission.scopable).map(({ key }) => key));
  const held = (keys: string[]) => keys.some((key) => group.permissionKeys.includes(key));
  const tick = (checked: boolean, label: string) => <FormCheckbox checked={checked} disabled readOnly className="admin-group-detail-permission-checkbox" label={<span className="sr-only">{label}</span>} />;
  return <div className="admin-account-permission-shell" tabIndex={0} aria-label="Bảng chi tiết quyền nhóm có thể cuộn ngang">
    <table className="admin-account-permission-table admin-group-detail-permission-table">
      <thead><tr>{["Đối tượng", "Quản lý", "Xem", "Tạo mới"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>
        {filterGroupPermissionSectionsByCatalog(groupPermissionModuleSections, permissions).map(({ category, items }) => <Fragment key={category}>
          <tr className="is-category">
            <th scope="row">{tick(items.some((item) => held(item.permissionKeys)), category)}<strong>{category}</strong></th><td>--</td><td>--</td><td>--</td>
          </tr>
          {items.map((item) => <tr key={item.id}>
            <th scope="row">{tick(held(item.permissionKeys), item.label)}<span>{item.label}</span></th>
            {(["manage", "view", "create"] as const).map((column) => <td key={column}>{groupPermissionCell(item, column, group, scopable) ?? "--"}</td>)}
          </tr>)}
        </Fragment>)}
      </tbody>
    </table>
  </div>;
}

const verbs: Record<string, string> = { create: "đã tạo mới", status: "đã chuyển trạng thái" };
const stamp = (value: string) => {
  const date = new Date(value), timeZone = "Asia/Ho_Chi_Minh";
  return `${date.toLocaleTimeString("en-GB", { timeZone, hour: "2-digit", minute: "2-digit" })} ng ${date.toLocaleDateString("en-GB", { timeZone })}`;
};

function HistoryPanel({ first, load }: { first: CategoryHistory | null; load: (query: CategoryHistoryQuery) => ReturnType<typeof getPermissionGroupHistoryAction> }) {
  const [data, setData] = useState(first);
  const [detail, setDetail] = useState<CategoryHistory["entries"][number] | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const fetchPage = (page: number) => start(async () => {
    const result = await load({ page });
    if (!result.ok) return setError(result.error);
    setError("");
    setData((shown) => ({ entries: [...(shown?.entries ?? []), ...result.data.entries], nextPage: result.data.nextPage }));
  });
  if (!data) return <p className="login-activity-empty" role="alert">{error || "Không tải được lịch sử hoạt động."} <button type="button" className="text-button" disabled={pending} onClick={() => fetchPage(1)}>Thử lại</button></p>;
  if (!data.entries.length) return <p className="login-activity-empty">Không có lịch sử hoạt động nào</p>;
  return <div className="admin-account-activity-list">
    {data.entries.map((entry) => <article className="admin-account-activity-item" key={entry.id}>
      <span className={`admin-account-activity-marker ${entry.action === "create" ? "is-green" : ""}`} aria-hidden="true">{entry.action === "create" ? <Plus size={12} /> : <PencilSimple size={12} />}</span>
      <section>
        <header>
          <h3><strong>{entry.actor ?? "Hệ thống"}</strong> {entry.verb ?? verbs[entry.action] ?? "đã cập nhật"}
            {entry.details?.length ? <button type="button" className={css.open} title="Chi tiết" aria-label="Chi tiết thay đổi" onClick={() => setDetail(entry)}><ArrowSquareOut size={14} aria-hidden="true" /></button> : null}</h3>
          <RequestPersonAvatar person={{ fullName: entry.actor ?? "Hệ thống", avatarUrl: entry.actorAvatarUrl ?? null }} />
        </header>
        <p><Clock size={13} aria-hidden="true" /><time dateTime={entry.createdAt}>{stamp(entry.createdAt)}</time></p>
        {entry.lines?.length ? <div>{entry.lines.map((line) => <span key={line}>{line}</span>)}</div> : null}
      </section>
    </article>)}
    {error ? <p className="login-activity-empty" role="alert">{error}</p> : null}
    {data.nextPage ? <button className="admin-account-activity-more" type="button" disabled={pending} onClick={() => fetchPage(data.nextPage!)}>{pending ? "Đang tải…" : "Xem thêm"}</button> : null}
    {detail ? <ChangedFieldsDetail fields={detail.details ?? []} close={() => setDetail(null)} /> : null}
  </div>;
}

const statuses: Record<AccountLifecycleStatus, { label: string; tone: "success" | "warning" | "danger" }> = {
  active: { label: "Kích hoạt", tone: "success" }, pending_activation: { label: "Chờ kích hoạt", tone: "warning" }, closed: { label: "Đã khóa", tone: "danger" }
};

function AccountTable({ accounts, plan }: { accounts: ManagedUserAccount[]; plan: string }) {
  return <div className={css.accounts}>
    <p>Hiển thị {accounts.length ? 1 : 0} - {accounts.length} / {accounts.length} bản ghi</p>
    <div className="admin-user-table-shell" tabIndex={0} aria-label="Danh sách tài khoản có thể cuộn ngang">
      <table className={`admin-user-table ${css.table} ${css.members}`}>
        <thead><tr>{["Tài khoản", "Mã NS", "Họ tên", "Phòng ban", "Trạng thái", "Ngày tạo", "Ngày kích hoạt", "Loại tài khoản"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>
          {accounts.map((account) => <tr key={account.id}>
            <th scope="row"><Link href={`/admin/settings/accounts/${encodeURIComponent(account.id)}` as Route}>{account.username || account.email || "--"}</Link></th>
            <td>{account.employeeCode ?? "--"}</td><td>{account.name}</td><td>{account.employeeCode ? account.department : "--"}</td>
            <td><Badge tone={statuses[account.status].tone}>{statuses[account.status].label}</Badge></td>
            <td>{account.createdAt ?? "--"}</td><td>{account.activatedAt ?? "--"}</td><td>{plan}</td>
          </tr>)}
          {accounts.length === 0 ? <tr><td colSpan={8}><span className="account-empty-state">Không tìm thấy kết quả nào</span></td></tr> : null}
        </tbody>
      </table>
    </div>
  </div>;
}
