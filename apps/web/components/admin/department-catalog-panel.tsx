"use client";

import { useMemo, useState, useTransition, type ReactNode } from "react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AdminListFilter, nextSort, type ListSort } from "@/components/admin/admin-list-filter";
import { ConfigurableRowMenu, type RowMenuConfig } from "@/components/admin/configurable-row-menu";
import { DepartmentCatalogDialog, DepartmentConfirmDialog } from "@/components/admin/department-catalog-dialog";
import { ResponsiveToolbarActionMenu, type ResponsiveToolbarAction } from "@/components/admin/responsive-toolbar-action-menu";
import { usePayrollRowMenu } from "@/components/payroll/payroll-row-menu";
import { PersonPicture } from "@/components/admin/person-picture";
import { Badge } from "@/components/ui/badge";
import { FormCheckbox } from "@/components/ui/form-controls";
import type { PageNotice } from "@/components/ui/page-toasts";
import { ArrowSquareOut, Copy, Export, GearSix, LinkSimple, PencilSimple, Trash } from "@/lib/icons";
import { deleteDepartmentCatalogsAction } from "@/lib/department-tools-actions";
import type { CatalogKind, DepartmentCatalogItem } from "@/lib/org-chart-api";
import filterCss from "@/components/admin/admin-list-filter.module.css";
import css from "@/components/admin/department-tools.module.css";

type ColumnKey = "name" | "departments" | "status" | "createdAt" | "createdBy" | "updatedBy" | "updatedAt";

const columnsOf: Record<CatalogKind, { key: ColumnKey; label: string }[]> = {
  businessUnit: [
    { key: "name", label: "Tên nghiệp vụ" }, { key: "departments", label: "Phòng ban" }, { key: "status", label: "Trạng thái" },
    { key: "createdAt", label: "Ngày tạo" }, { key: "createdBy", label: "Người tạo" }
  ],
  departmentType: [
    { key: "name", label: "Tiêu đề" }, { key: "status", label: "Trạng thái" }, { key: "createdBy", label: "Người tạo" },
    { key: "createdAt", label: "Ngày tạo" }, { key: "updatedBy", label: "Người sửa" }, { key: "updatedAt", label: "Ngày sửa" }
  ]
};
const menuOf = (title: string, scope: string): RowMenuConfig<"edit" | "delete" | "copy" | "detail"> => ({
  title, scope, defaults: [["edit", "delete", "copy", "detail"]],
  actions: { edit: { label: "Sửa", Icon: PencilSimple }, delete: { label: "Xóa", Icon: Trash }, copy: { label: "Nhân bản", Icon: Copy }, detail: { label: "Chi tiết", Icon: ArrowSquareOut } }
});
const rowMenus: Record<CatalogKind, ReturnType<typeof menuOf>> = {
  businessUnit: menuOf("Khối nghiệp vụ", "admin.department-units.row-actions"),
  departmentType: menuOf("Loại phòng ban", "admin.department-types.row-actions")
};
const LONG_LIST = 5;
const day = (value: string | null) => value ? new Date(value).toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" }) : "";

function text(key: ColumnKey, item: DepartmentCatalogItem) {
  switch (key) {
    case "name": return item.name;
    case "departments": return item.departments.join(", ");
    case "status": return item.active ? "Hoạt động" : "Không hoạt động";
    case "createdAt": return day(item.createdAt);
    case "createdBy": return item.createdByName ?? "";
    case "updatedBy": return item.updatedByName ?? "";
    case "updatedAt": return day(item.updatedAt);
  }
}
const sortText = (key: ColumnKey, item: DepartmentCatalogItem) => key === "createdAt" ? item.createdAt : key === "updatedAt" ? item.updatedAt ?? "" : text(key, item);

// HR-09: the tabs "Khối nghiệp vụ" and "Loại phòng ban" of the Phòng ban page. Mounted per tab, so each starts clean.
export function DepartmentCatalogPanel({ kind, items, searching, tabs, say, onExport }: {
  kind: CatalogKind;
  items: DepartmentCatalogItem[];
  searching: boolean;
  tabs: ReactNode;
  say: (tone: PageNotice["tone"], text: string) => void;
  onExport: (anchor: HTMLElement, ids: string[]) => void;
}) {
  const router = useRouter();
  const context = usePayrollRowMenu<DepartmentCatalogItem>();
  const all = columnsOf[kind];
  const [sort, setSort] = useState<ListSort<ColumnKey>>(null);
  const [visible, setVisible] = useState(() => new Set(all.map(({ key }) => key)));
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<{ id?: string; name: string; active: boolean } | null>(null);
  const [deleting, setDeleting] = useState<string[] | null>(null);
  const [pending, start] = useTransition();

  const rows = useMemo(() => sort ? [...items].sort((left, right) =>
    sortText(sort.key, left).localeCompare(sortText(sort.key, right), "vi", { numeric: true, sensitivity: "base" }) * (sort.direction === "asc" ? 1 : -1)) : items, [items, sort]);
  const columns = all.filter(({ key }) => visible.has(key));
  // A row hidden by a search must not be deleted with the ticked ones.
  const chosen = rows.filter(({ id }) => selected.has(id)).map(({ id }) => id);
  const allChosen = rows.length > 0 && chosen.length === rows.length;
  const flip = (set: ReadonlySet<string>, id: string) => {
    const next = new Set(set);
    if (!next.delete(id)) next.add(id);
    return next;
  };
  const exportRows = (anchor: HTMLElement) => rows.length
    ? onExport(anchor, chosen.length ? chosen : searching ? rows.map(({ id }) => id) : [])
    : say("error", "Không có bản ghi để export.");
  const remove = (ids: string[]) => start(async () => {
    const result = await deleteDepartmentCatalogsAction(ids);
    setDeleting(null);
    if (!result.ok) return say("error", result.error);
    setSelected(new Set());
    say("success", `Xóa thành công ${result.data.deleted} bản ghi`);
    router.refresh();
  });

  const icon = { size: 16, weight: "duotone", "aria-hidden": true } as const;
  const actions: ResponsiveToolbarAction[] = [
    { key: "export", onClick: exportRows, icon: <Export {...icon} />, label: "Export" },
    { key: "settings", href: "/admin/settings/system", icon: <GearSix {...icon} />, label: "Cài đặt" }
  ];
  const cell = (key: ColumnKey, item: DepartmentCatalogItem) => {
    if (key === "status") return <Badge tone={item.active ? "success" : "danger"}>{text(key, item)}</Badge>;
    if (key === "createdBy") return <PersonPicture accountId={item.createdById} name={item.createdByName} avatarUrl={item.createdByAvatarUrl} />;
    if (key === "updatedBy") return <PersonPicture accountId={item.updatedById} name={item.updatedByName} avatarUrl={item.updatedByAvatarUrl} />;
    if (key !== "departments" || item.departments.length <= LONG_LIST) return text(key, item) || "--";
    const shown = open.has(item.id);
    return <>{(shown ? item.departments : item.departments.slice(0, LONG_LIST)).join(", ")}{shown ? " " : "… "}
      <button type="button" className={css.more} aria-expanded={shown} onClick={() => setOpen(flip(open, item.id))}>{shown ? "Thu gọn" : "Xem thêm"}</button></>;
  };

  return <>
    {chosen.length ? <section className="department-directory-bulk-actions personnel-contract-bulk-actions" aria-label="Thao tác với bản ghi đã chọn">
      <button type="button" onClick={() => setDeleting(chosen)}><Trash {...icon} /><span>Xóa</span></button>
      <button type="button" onClick={(event) => exportRows(event.currentTarget)}><Export {...icon} /><span>Export</span></button>
    </section> : tabs}

    <section className="admin-user-toolbar department-directory-toolbar has-responsive-actions" aria-label="Công cụ danh mục phòng ban">
      <div className="admin-user-toolbar-left">
        <AdminListFilter label="Bộ lọc danh mục phòng ban" sort={sort} onSort={setSort} columns={all} sortColumns={all}
          visible={visible} defaultVisible={all.map(({ key }) => key)} onVisible={setVisible} />
        {chosen.length ? <span>Đã chọn <strong>{chosen.length}</strong> bản ghi</span>
          : <span>Hiển thị {rows.length ? 1 : 0} - {rows.length} / {rows.length} bản ghi</span>}
      </div>
      {chosen.length ? null : <ResponsiveToolbarActionMenu ariaLabel="Mở menu thao tác danh mục" actions={actions} />}
    </section>

    <div className="admin-user-table-shell department-directory-table-shell" tabIndex={0} aria-label="Bảng danh mục phòng ban có thể cuộn ngang">
      <table className={`admin-user-table department-directory-table ${css.catalog}`}>
        <thead><tr>
          <th scope="col"><FormCheckbox checked={allChosen} className="admin-user-table-checkbox" disabled={!rows.length}
            label={<span className="sr-only">Chọn tất cả</span>} aria-checked={chosen.length > 0 && !allChosen ? "mixed" : allChosen}
            onChange={() => setSelected(allChosen ? new Set() : new Set(rows.map(({ id }) => id)))} /></th>
          {columns.map(({ key, label }) => <th scope="col" key={key} className={key === "name" || key === "departments" ? undefined : css.middle} aria-sort={sort?.key === key ? sort.direction === "asc" ? "ascending" : "descending" : undefined}>
            <button type="button" className={filterCss.sort} onClick={() => setSort(nextSort(sort, key))}>
              {label}{sort?.key === key ? <span aria-hidden="true">{sort.direction === "asc" ? "↑" : "↓"}</span> : null}
            </button>
          </th>)}
        </tr></thead>
        <tbody>
          {rows.map((item) => <tr key={item.id} onContextMenu={(event) => context.open(event, item, true)}
            onDoubleClick={(event) => { if (!(event.target as HTMLElement).closest("label, input, button")) setEditing(item); }}>
            <td><FormCheckbox checked={selected.has(item.id)} className="admin-user-table-checkbox"
              label={<span className="sr-only">Chọn {item.name}</span>} onChange={() => setSelected(flip(selected, item.id))} /></td>
            {columns.map(({ key }) => key === "name"
              ? <th scope="row" key={key} tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); setEditing(item); } }}>{item.name}</th>
              : <td key={key} className={key === "departments" ? css.names : css.middle}>{cell(key, item)}</td>)}
          </tr>)}
          {rows.length === 0 ? <tr><td colSpan={columns.length + 1}><span className="account-empty-state">Không tìm thấy kết quả nào</span></td></tr> : null}
        </tbody>
      </table>
    </div>

    <ConfigurableRowMenu controller={context} label="Thao tác danh mục" config={rowMenus[kind]} commands={(item) => ({
      edit: { run: () => setEditing(item) },
      delete: { run: () => setDeleting([item.id]) },
      // 1Office shows it for units too, but switched off.
      copy: { run: () => setEditing({ name: item.name, active: item.active }), disabled: kind === "businessUnit" },
      detail: { submenu: (close) => <DetailLinks href={`/admin/settings/org-chart/catalogs/${encodeURIComponent(item.id)}` as Route} close={close} say={say} /> }
    })} />
    {editing ? <DepartmentCatalogDialog kind={kind} item={editing} onClose={() => setEditing(null)} onSaved={() => {
      say("success", editing.id ? "Đã cập nhật thành công" : "Đã tạo mới thành công");
      setEditing(null);
      router.refresh();
    }} /> : null}
    {deleting ? <DepartmentConfirmDialog pending={pending} onClose={() => setDeleting(null)} onConfirm={() => remove(deleting)}>
      {deleting.length > 1 ? `Bạn có chắc muốn xóa ${deleting.length} bản ghi này` : "Bạn có chắc muốn xóa bản ghi này"}
    </DepartmentConfirmDialog> : null}
  </>;
}

function DetailLinks({ href, close, say }: { href: Route; close: () => void; say: (tone: PageNotice["tone"], text: string) => void }) {
  return <>
    <Link className="org-directory-edit" href={href} onClick={close}><ArrowSquareOut size={16} aria-hidden="true" />Xem chi tiết</Link>
    <button className="org-directory-edit" type="button" onClick={() => {
      close();
      void navigator.clipboard.writeText(new URL(href, window.location.origin).href)
        .then(() => say("success", "Sao chép đường dẫn thành công."), () => say("error", "Trình duyệt không cho sao chép đường dẫn."));
    }}><LinkSimple size={16} aria-hidden="true" />Sao chép đường dẫn</button>
    <a className="org-directory-edit" href={href} target="_blank" rel="noreferrer" onClick={close}><Copy size={16} aria-hidden="true" />Mở tab mới</a>
  </>;
}
