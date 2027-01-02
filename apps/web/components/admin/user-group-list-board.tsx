"use client";

import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AdminListFilter, nextSort, type ListSort } from "@/components/admin/admin-list-filter";
import { ConfigurableRowMenu, type RowMenuConfig } from "@/components/admin/configurable-row-menu";
import { DepartmentConfirmDialog } from "@/components/admin/department-catalog-dialog";
import { DetailLinks } from "@/components/admin/detail-links";
import { PersonPicture } from "@/components/admin/person-picture";
import { ResponsiveToolbarActionMenu, type ResponsiveToolbarAction } from "@/components/admin/responsive-toolbar-action-menu";
import { userGroupExport } from "@/components/admin/user-group-export";
import { matches, readCriteria } from "@/components/attendance/days-off-search";
import { usePayrollRowMenu } from "@/components/payroll/payroll-row-menu";
import { ContractExportMenu, type ExportSelection } from "@/components/user/contract-export-menu";
import { FormCheckbox } from "@/components/ui/form-controls";
import { ListPagination } from "@/components/ui/list-pagination";
import { PageToasts, type PageNotice } from "@/components/ui/page-toasts";
import { deletePermissionGroupsAction } from "@/lib/account-access-actions";
import type { AccountAccessData, PermissionGroup } from "@/lib/account-access-api";
import { ArrowSquareOut, Copy, Export, GearSix, PencilSimple, Trash } from "@/lib/icons";
import { hasGroupSystemPermissions } from "@/lib/user-group-permission-model";
import filterCss from "@/components/admin/admin-list-filter.module.css";
import css from "@/components/admin/user-group.module.css";

type ColumnKey = "name" | "systemAdmin" | "isDefault" | "activeAccounts" | "lockedAccounts" | "licensePlan" | "createdBy" | "updatedBy" | "createdAt" | "updatedAt";
const labels: Record<ColumnKey, string> = {
  name: "Tên nhóm", systemAdmin: "Quản trị hệ thống", isDefault: "Nhóm mặc định", activeAccounts: "Tài khoản hoạt động", lockedAccounts: "Tài khoản bị khóa",
  licensePlan: "Loại tài khoản", createdBy: "Người tạo", updatedBy: "Người sửa", createdAt: "Ngày tạo", updatedAt: "Ngày sửa"
};
const allColumns = (Object.keys(labels) as ColumnKey[]).map((key) => ({ key, label: labels[key] }));
const shownAtFirst: ColumnKey[] = ["name", "systemAdmin", "isDefault", "activeAccounts", "lockedAccounts", "licensePlan"];
// The order of 1Office's menu; it does not sort by the two counts.
const sortable: ColumnKey[] = ["licensePlan", "updatedAt", "createdAt", "updatedBy", "createdBy", "isDefault", "systemAdmin", "name"];
const centered = new Set<ColumnKey>(["activeAccounts", "lockedAccounts", "createdBy", "updatedBy", "createdAt", "updatedAt"]);
const PAGE_SIZE = 50;

const rowMenu: RowMenuConfig<"edit" | "delete" | "copy" | "detail"> = {
  title: "Nhóm người dùng", scope: "admin.user-groups.row-actions", defaults: [["edit", "delete", "copy", "detail"]],
  actions: { edit: { label: "Sửa", Icon: PencilSimple }, delete: { label: "Xóa", Icon: Trash }, copy: { label: "Nhân bản", Icon: Copy }, detail: { label: "Chi tiết", Icon: ArrowSquareOut } }
};

const zone = { timeZone: "Asia/Ho_Chi_Minh" };
const day = (value: string | null) => value ? new Date(value).toLocaleDateString("en-GB", zone) : "";
const yes = (value: boolean) => value ? "Có" : "Không";
const groupHref = (id: string) => `/admin/settings/accounts/groups/${encodeURIComponent(id)}`;

function text(key: ColumnKey, group: PermissionGroup) {
  switch (key) {
    case "name": return group.name;
    case "systemAdmin": return yes(hasGroupSystemPermissions(group.permissionKeys));
    case "isDefault": return yes(group.isDefault);
    case "activeAccounts": return String(group.activeAccounts);
    case "lockedAccounts": return String(group.lockedAccounts);
    case "licensePlan": return (group.licensePlan ?? "").toUpperCase();
    case "createdBy": return group.createdBy?.name ?? "";
    case "updatedBy": return group.updatedBy?.name ?? "";
    case "createdAt": return day(group.createdAt);
    case "updatedAt": return day(group.updatedAt);
  }
}
const sortText = (key: ColumnKey, group: PermissionGroup) => key === "createdAt" || key === "updatedAt" ? group[key] ?? "" : text(key, group);

// AU-08: "Danh sách nhóm".
export function UserGroupListBoard({ data }: { data: AccountAccessData }) {
  const router = useRouter();
  const params = useSearchParams();
  const query = params.get("q") ?? "";
  const filter = params.get("filter") ?? "";
  const context = usePayrollRowMenu<PermissionGroup>();
  const [sort, setSort] = useState<ListSort<ColumnKey>>({ key: "createdAt", direction: "desc" });
  const [visible, setVisible] = useState(() => new Set(shownAtFirst));
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState<string[] | null>(null);
  const [pending, start] = useTransition();
  const [exporting, setExporting] = useState<ExportSelection | null>(null);
  const [notice, setNotice] = useState<PageNotice | null>(() => params.get("deleted") ? { id: "deleted", tone: "success", text: "Xóa thành công 1 bản ghi" } : null);
  const say = useCallback((tone: PageNotice["tone"], words: string) => setNotice({ id: crypto.randomUUID(), tone, text: words }), []);

  const rows = useMemo(() => {
    const criteria = readCriteria(filter);
    const found = data.groups.filter((group) => matches(criteria, {
      search: group.name, name: group.name, systemAdmin: text("systemAdmin", group),
      // `matches` compares the key "end" as a whole day.
      end: group.createdAt ? new Date(group.createdAt).toLocaleDateString("en-CA", zone) : ""
    }, query));
    return sort ? found.sort((left, right) =>
      sortText(sort.key, left).localeCompare(sortText(sort.key, right), "vi", { numeric: true, sensitivity: "base" }) * (sort.direction === "asc" ? 1 : -1)) : found;
  }, [data.groups, filter, query, sort]);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const shown = rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const columns = allColumns.filter(({ key }) => visible.has(key));
  const chosen = rows.filter(({ id }) => selected.has(id));
  const allChosen = shown.length > 0 && shown.every(({ id }) => selected.has(id));

  // A row hidden by a search must not stay selected for Xóa.
  useEffect(() => { setSelected(new Set()); setPage(1); }, [query, filter]);
  // A reload must not announce the same deletion again.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("deleted")) return;
    url.searchParams.delete("deleted");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  const toggle = (ids: string[], on: boolean) => setSelected((before) => {
    const next = new Set(before);
    for (const id of ids) if (on) next.add(id); else next.delete(id);
    return next;
  });
  const remove = (ids: string[]) => start(async () => {
    const { deleted, errors } = await deletePermissionGroupsAction(ids);
    setDeleting(null);
    if (deleted) setSelected(new Set());
    const done = `Xóa thành công ${deleted} bản ghi`;
    if (errors.length) say("error", [deleted ? `${done}.` : "", ...errors].filter(Boolean).join(" "));
    else say("success", done);
    router.refresh();
  });
  const openExport = (anchor: HTMLElement) => {
    if (!rows.length) return say("error", "Không có bản ghi để export.");
    const { left, bottom } = anchor.getBoundingClientRect();
    const ids = chosen.length ? chosen : query || filter ? rows : [];
    setExporting({ left, top: bottom, params: ids.length ? { ids: ids.map(({ id }) => id).join(",") } : {} });
  };

  const icon = { size: 16, weight: "duotone", "aria-hidden": true } as const;
  const exportAction: ResponsiveToolbarAction = { key: "export", onClick: openExport, icon: <Export {...icon} />, label: "Export" };
  const actions: ResponsiveToolbarAction[] = chosen.length ? [
    // Like 1Office, offered only when every chosen group can go.
    ...(chosen.every(({ deletable }) => deletable) ? [{ key: "delete", onClick: () => setDeleting(chosen.map(({ id }) => id)), icon: <Trash {...icon} />, label: "Xóa" }] : []),
    exportAction
  ] : [exportAction, { key: "settings", href: "/admin/settings/system", icon: <GearSix {...icon} />, label: "Cài đặt" }];

  return <main className={`admin-user-list-page admin-group-list-page ${css.page}`} aria-label="Danh sách nhóm">
    <PageToasts items={[
      ...(data.source === "unavailable" ? [{ id: "api", tone: "error" as const, title: "Chưa kết nối được máy chủ", text: data.error ?? "Hãy tải lại trang." }] : []),
      ...(notice ? [notice] : [])
    ]} />

    <section className="admin-user-toolbar admin-group-toolbar has-responsive-actions" aria-label="Công cụ danh sách nhóm">
      <div className="admin-user-toolbar-left">
        <AdminListFilter label="Bộ lọc danh sách nhóm" sort={sort} onSort={setSort} columns={allColumns} sortColumns={sortable.map((key) => ({ key, label: labels[key] }))}
          visible={visible} defaultVisible={shownAtFirst} onVisible={setVisible} />
        {chosen.length ? <span>Đã chọn <strong>{chosen.length}</strong> bản ghi</span>
          : <span>Hiển thị {shown.length ? (current - 1) * PAGE_SIZE + 1 : 0} - {(current - 1) * PAGE_SIZE + shown.length} / {rows.length} bản ghi</span>}
        <ListPagination ariaLabel="Chọn trang nhóm" currentPage={current} pageCount={pageCount} onPageChange={setPage} />
      </div>
      <ResponsiveToolbarActionMenu ariaLabel="Mở menu thao tác nhóm" actions={actions} />
    </section>

    <div className="admin-user-table-shell" tabIndex={0} aria-label="Bảng danh sách nhóm có thể cuộn ngang">
      <table className={`admin-user-table ${css.table}`}>
        <thead><tr>
          <th scope="col"><FormCheckbox checked={allChosen} className="admin-user-table-checkbox" disabled={!shown.length}
            label={<span className="sr-only">Chọn tất cả nhóm</span>} aria-checked={chosen.length > 0 && !allChosen ? "mixed" : allChosen}
            onChange={() => toggle(shown.map(({ id }) => id), !allChosen)} /></th>
          {columns.map(({ key, label }) => <th scope="col" key={key} className={centered.has(key) ? css.middle : undefined}
            aria-sort={sort?.key === key ? sort.direction === "asc" ? "ascending" : "descending" : undefined}>
            {sortable.includes(key) ? <button type="button" className={filterCss.sort} onClick={() => setSort(nextSort(sort, key))}>
              {label}{sort?.key === key ? <span aria-hidden="true">{sort.direction === "asc" ? "↑" : "↓"}</span> : null}
            </button> : label}
          </th>)}
        </tr></thead>
        <tbody>
          {shown.map((group) => <tr key={group.id} className={css.row} onContextMenu={(event) => context.open(event, group, true)}
            onClick={(event) => { if (!(event.target as HTMLElement).closest("a, button, input, label")) router.push(groupHref(group.id) as Route); }}>
            <td><FormCheckbox checked={selected.has(group.id)} className="admin-user-table-checkbox"
              label={<span className="sr-only">Chọn {group.name}</span>} onChange={() => toggle([group.id], !selected.has(group.id))} /></td>
            {columns.map(({ key }) => key === "name"
              ? <th scope="row" key={key}><Link href={groupHref(group.id) as Route}>{group.name}</Link></th>
              : <td key={key} className={centered.has(key) ? css.middle : undefined}>{key === "createdBy" || key === "updatedBy"
                ? <PersonPicture {...group[key]} /> : text(key, group) || "--"}</td>)}
          </tr>)}
          {shown.length === 0 ? <tr><td colSpan={columns.length + 1}><span className="account-empty-state">Không tìm thấy kết quả nào</span></td></tr> : null}
        </tbody>
      </table>
    </div>

    <ConfigurableRowMenu controller={context} label="Thao tác nhóm" config={rowMenu} commands={(group) => ({
      edit: { run: () => router.push(`${groupHref(group.id)}/edit` as Route) },
      ...(group.deletable ? { delete: { run: () => setDeleting([group.id]) } } : {}),
      copy: { run: () => router.push(`/admin/settings/accounts/groups/new?copy=${encodeURIComponent(group.id)}` as Route) },
      detail: { submenu: (close) => <DetailLinks href={groupHref(group.id) as Route} close={close} say={say} /> }
    })} />
    {exporting ? <ContractExportMenu source={userGroupExport} selection={exporting} close={() => setExporting(null)} /> : null}
    {deleting ? <DepartmentConfirmDialog pending={pending} onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}>
      {deleting.length > 1 ? `Bạn có chắc muốn xóa ${deleting.length} bản ghi này` : "Bạn có chắc muốn xóa bản ghi này"}
    </DepartmentConfirmDialog> : null}
  </main>;
}
