"use client";

import { useCallback, useEffect, useMemo, useState, useTransition, type CSSProperties } from "react";
import type { Route } from "next";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { RowActions } from "@/components/attendance/days-off-ui";
import { matches, readCriteria } from "@/components/attendance/days-off-search";
import { AdminListFilter, nextSort, type ListSort } from "@/components/admin/admin-list-filter";
import { usePayrollRowMenu } from "@/components/payroll/payroll-row-menu";
import { ConfigurableRowMenu, type RowMenuConfig } from "@/components/admin/configurable-row-menu";
import { DepartmentCatalogPanel } from "@/components/admin/department-catalog-panel";
import { DepartmentConfirmDialog } from "@/components/admin/department-catalog-dialog";
import { DepartmentDialog } from "@/components/admin/org-chart-settings-board";
import { DepartmentRestoreDialog } from "@/components/admin/department-restore-dialog";
import { DepartmentHistoryDrawer } from "@/components/admin/department-history-drawer";
import { ResponsiveToolbarActionMenu, type ResponsiveToolbarAction } from "@/components/admin/responsive-toolbar-action-menu";
import { ContractExportMenu, type ExportSelection, type ExportSource } from "@/components/user/contract-export-menu";
import { FormCheckbox } from "@/components/ui/form-controls";
import { PageToasts, type PageNotice } from "@/components/ui/page-toasts";
import { ArrowBack, ArrowDown, ArrowSquareOut, ArrowUp, Clock, Copy, Export, Eye, GearSix, Lock, Network, PencilSimple, Refresh, Trash, UploadSimple } from "@/lib/icons";
import { closeOrDeleteDepartmentsAction, moveDepartmentAction, syncDepartmentEmployeesAction } from "@/lib/department-tools-actions";
import { copyOfDepartment, directoryRows, PERMISSION_STRUCTURES, type DirectoryRow } from "@/lib/department-directory";
import type { CatalogKind, DepartmentRecord, OrgChartData } from "@/lib/org-chart-api";
import filterCss from "@/components/admin/admin-list-filter.module.css";
import css from "@/components/admin/department-tools.module.css";

type Tab = "departments" | "business" | "types" | "inactive";
// The page of a catalog row returns to its tab.
const landingTabs: Record<string, Tab> = { businessUnit: "business", departmentType: "types" };
type ColumnKey = "title" | "permissionStructure" | "departmentType" | "businessUnit" | "createdAt" | "parent" | "archivedBy" | "archivedAt";

const columnLabels: Record<ColumnKey, string> = {
  title: "Tiêu đề", permissionStructure: "Cấu trúc quyền", departmentType: "Loại phòng ban", createdAt: "Ngày tạo", parent: "Phòng ban cha",
  businessUnit: "Khối nghiệp vụ", archivedBy: "Người đóng", archivedAt: "Ngày đóng"
};
const tabColumns: Record<"departments" | "inactive", { all: ColumnKey[]; shown: ColumnKey[] }> = {
  departments: {
    all: ["title", "permissionStructure", "departmentType", "createdAt", "parent", "businessUnit"],
    shown: ["title", "permissionStructure", "departmentType", "createdAt", "parent"]
  },
  inactive: {
    all: ["title", "permissionStructure", "departmentType", "businessUnit", "archivedBy", "archivedAt", "createdAt", "parent"],
    shown: ["title", "permissionStructure", "departmentType", "businessUnit", "archivedBy", "archivedAt"]
  }
};

// 1Office lists "Xem nhanh" and "Chi tiết" (and "Sửa" of a closed department) in Tùy chỉnh, but its menu never shows them.
type RowAction = "up" | "down" | "view" | "restore" | "close" | "edit" | "delete" | "copy" | "detail";
const view = { label: "Xem nhanh", Icon: Eye }, edit = { label: "Sửa", Icon: PencilSimple }, remove = { label: "Xóa", Icon: Trash };
const detail = { label: "Chi tiết", Icon: ArrowSquareOut };
const menuOf = (scope: string, defaults: RowAction[][], actions: Partial<RowMenuConfig<RowAction>["actions"]>) =>
  ({ title: "Phòng ban, chi nhánh", scope, defaults, actions }) as RowMenuConfig<RowAction>;
const rowMenus = {
  departments: menuOf("admin.departments.row-actions", [["up", "down", "view"], ["close", "edit", "delete", "copy", "detail"]], {
    up: { label: "Up", Icon: ArrowUp }, down: { label: "Down", Icon: ArrowDown }, view,
    close: { label: "Đóng", Icon: Lock }, edit, delete: remove, copy: { label: "Nhân bản", Icon: Copy }, detail
  }),
  inactive: menuOf("admin.departments-inactive.row-actions", [["restore", "view"], ["edit", "delete", "detail"]], {
    restore: { label: "Khôi phục", Icon: ArrowBack }, view, edit, delete: remove, detail
  })
};

const zone = { timeZone: "Asia/Ho_Chi_Minh" };
const day = (value?: string | null) => value ? new Date(value).toLocaleDateString("en-GB", zone) : "";
const time = (value?: string | null) => value ? `${day(value)} ${new Date(value).toLocaleTimeString("en-GB", zone)}` : "";

function columnText(key: ColumnKey, department: DepartmentRecord) {
  switch (key) {
    case "title": return department.name;
    case "permissionStructure": return PERMISSION_STRUCTURES[department.permissionStructure];
    case "departmentType": return department.departmentTypeName ?? "";
    case "businessUnit": return department.businessUnitName ?? "";
    case "createdAt": return day(department.createdAt);
    case "parent": return department.parentName ?? "";
    case "archivedBy": return department.archivedByName ?? "";
    case "archivedAt": return time(department.archivedAt);
  }
}
const sortText = (key: ColumnKey, department: DepartmentRecord) =>
  key === "createdAt" ? department.createdAt ?? "" : key === "archivedAt" ? department.archivedAt ?? "" : columnText(key, department);

const exportsHref = "/admin/settings/org-chart/exports";
const exportFields = [
  ["code", "Mã", "char"], ["name", "Tiêu đề", "char"], ["management", "Đơn vị quản lý", "enum"], ["createdAt", "Ngày tạo", "date"],
  ["parent", "Phòng ban cha", "department"], ["businessUnit", "Khối nghiệp vụ", "option"], ["departmentType", "Loại phòng ban", "option"],
  ["description", "Mô tả", "text"], ["structure", "Cấu trúc quyền", "enum"], ["level", "Cấp của phòng ban", "integer"], ["id", "ID", "char"], ["parentId", "ID phòng ban cha", "char"]
].map(([key, header, kind]) => ({ key, header, kind }));
const unitExportFields = [
  ["name", "Tên nghiệp vụ", "char"], ["departments", "Phòng ban", "text"], ["status", "Trạng thái", "enum"], ["createdAt", "Ngày tạo", "date"], ["createdBy", "Người tạo", "char"]
].map(([key, header, kind]) => ({ key, header, kind }));
const typeExportFields = [
  ["name", "Tiêu đề", "char"], ["status", "Trạng thái", "enum"], ["createdBy", "Người tạo", "char"], ["createdAt", "Ngày tạo", "date"], ["updatedBy", "Người sửa", "char"], ["updatedAt", "Ngày sửa", "date"]
].map(([key, header, kind]) => ({ key, header, kind }));
const exportSource = (type: string, title: string, fields: typeof exportFields): ExportSource => ({
  type, label: title.toLocaleLowerCase("vi"), historyLabel: `Lịch sử export ${title}`, historyHref: `${exportsHref}?type=${type}` as Route,
  progressHref: (job) => `${exportsHref}?type=${type}&ids=${encodeURIComponent(job)}` as Route,
  preference: `/api/user-preferences/${type}.export-fields`, allParams: {}, needsIds: false,
  loadFields: async () => ({ ok: true, data: fields }), fieldParam: (keys) => keys.join(",")
});
const departmentExport = exportSource("departments", "Phòng ban, chi nhánh", exportFields);
const exportSources: Record<Tab, ExportSource> = {
  departments: departmentExport, inactive: departmentExport,
  business: exportSource("department-units", "Khối nghiệp vụ", unitExportFields), types: exportSource("department-types", "Loại phòng ban", typeExportFields)
};
// 1Office shows the same words for one row and for a selection.
const CONFIRM_NOTES = {
  archive: "Phòng ban sẽ được chuyển sang trạng thái không hoạt động và có thể khôi phục. Bạn có chắc chắn muốn đóng bản ghi này?",
  delete: "Phòng ban sẽ bị xóa vĩnh viễn và không thể khôi phục. Bạn có chắc chắn muốn xóa bản ghi này?"
};
const SYNC_NOTE = "Tính lại các trường tùy biến 'Tự lấy theo phòng ban của nhân sự' trên hồ sơ của toàn bộ nhân sự theo cơ cấu phòng ban hiện tại. Nên dùng sau khi thay đổi cơ cấu phòng ban. Tác vụ chạy nền, có thể mất vài phút. Bạn có muốn tiếp tục?";

function removeQueryParam(pathname: string, params: URLSearchParams, key: string) {
  const nextParams = new URLSearchParams(params);
  nextParams.delete(key);
  const query = nextParams.toString();

  return query ? `${pathname}?${query}` : pathname;
}

export function DepartmentDirectoryBoard({ data }: { data: OrgChartData }) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const context = usePayrollRowMenu<DirectoryRow>();
  const [tab, setTab] = useState<Tab>(() => landingTabs[searchParams.get("tab") ?? ""] ?? "departments");
  const [sort, setSort] = useState<ListSort<ColumnKey>>(null);
  const [visible, setVisible] = useState({ departments: new Set(tabColumns.departments.shown), inactive: new Set(tabColumns.inactive.shown) });
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<DirectoryRow | null>(null);
  const [copying, setCopying] = useState<DepartmentRecord | null>(null);
  const [restoring, setRestoring] = useState<DepartmentRecord | null>(null);
  const [confirming, setConfirming] = useState<{ mode: "archive" | "delete"; ids: string[] } | null>(null);
  const [changing, startChange] = useTransition();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [exporting, setExporting] = useState<ExportSelection | null>(null);
  const [importMenu, setImportMenu] = useState<{ x: number; y: number } | null>(null);
  const [confirmSync, setConfirmSync] = useState(false);
  const [syncing, startSync] = useTransition();
  const [notice, setNotice] = useState<PageNotice | null>(() => searchParams.get("deleted") ? { id: "deleted", tone: "success", text: "Xóa thành công 1 bản ghi" } : null);
  const isCreating = searchParams.get("create") === "department";

  const query = searchParams.get("q") ?? "";
  const filter = searchParams.get("filter") ?? "";
  // The search box covers every tab, and the counts follow it, as on 1Office.
  const found = useMemo(() => {
    const criteria = readCriteria(filter);
    return data.departments.filter((department) => matches(criteria, {
      search: `${department.code} ${department.name}`,
      managementUnit: department.isManagementUnit ? "Có" : "Không",
      // `matches` compares the key "end" as a whole day.
      end: department.createdAt ? new Date(department.createdAt).toLocaleDateString("en-CA", zone) : "",
      parent: department.parentName ?? "",
      businessUnit: columnText("businessUnit", department),
      departmentType: columnText("departmentType", department),
      permissionStructure: columnText("permissionStructure", department)
    }, query));
  }, [data.departments, filter, query]);
  const lists = useMemo(() => {
    // Sorting orders siblings, so the tree stays readable.
    const ordered = sort ? [...found].sort((left, right) =>
      sortText(sort.key, left).localeCompare(sortText(sort.key, right), "vi", { numeric: true, sensitivity: "base" }) * (sort.direction === "asc" ? 1 : -1)) : found;
    const active = ordered.filter(({ status }) => status === "active");
    const inactive = ordered.filter(({ status }) => status !== "active");
    return { active: directoryRows(active), inactive: inactive.map((department): DirectoryRow => ({ ...department, depth: 0, displayTitle: department.name, isRoot: false, hasChildren: false })) };
  }, [found, sort]);
  const catalogs = useMemo(() => {
    const wanted = query.trim().toLocaleLowerCase("vi");
    const rows = (kind: CatalogKind) => data.catalogs.filter((item) => item.kind === kind && item.name.toLocaleLowerCase("vi").includes(wanted));
    return { business: rows("businessUnit"), types: rows("departmentType") };
  }, [data.catalogs, query]);

  const listed = tab === "departments" || tab === "inactive";
  const listTab = tab === "inactive" ? "inactive" : "departments";
  const rows = tab === "inactive" ? lists.inactive : lists.active;
  const columns = tabColumns[listTab].all.filter((key) => visible[listTab].has(key));
  const selectable = rows.filter((department) => department.permissionStructure !== "company").map(({ id }) => id);
  const chosen = selectable.filter((id) => selected.has(id));
  const allChosen = selectable.length > 0 && chosen.length === selectable.length;
  const hasSelection = chosen.length > 0;
  const tabs: { count: number; key: Tab; label: string }[] = [
    { key: "departments", label: "Phòng ban, chi nhánh", count: lists.active.length },
    { key: "business", label: "Khối nghiệp vụ", count: catalogs.business.length },
    { key: "types", label: "Loại phòng ban", count: catalogs.types.length },
    { key: "inactive", label: "Phòng ban không hoạt động", count: lists.inactive.length }
  ];

  // A row hidden by a search or tab change must not stay selected for Đóng or Xóa.
  useEffect(() => { setSelected(new Set()); }, [tab, query, filter]);

  // A reload must not announce the same deletion again.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("deleted")) return;
    url.searchParams.delete("deleted");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  const say = useCallback((tone: PageNotice["tone"], text: string) => setNotice({ id: crypto.randomUUID(), tone, text }), []);
  const closeOrDelete = ({ mode, ids }: { mode: "archive" | "delete"; ids: string[] }) => startChange(async () => {
    const { done, errors } = await closeOrDeleteDepartmentsAction(ids, mode);
    setConfirming(null);
    if (done) setSelected(new Set());
    const success = mode === "archive" ? `Đã đóng ${done} phòng ban` : `Xóa thành công ${done} bản ghi`;
    if (errors.length) say("error", [done ? success + "." : "", ...new Set(errors)].filter(Boolean).join(" "));
    else say("success", success);
    router.refresh();
  });
  const move = (id: string, direction: "up" | "down") => startChange(async () => {
    const result = await moveDepartmentAction(id, direction);
    if (!result.ok) return say("error", result.error);
    // A sorted column would hide the new order.
    setSort(null);
    router.refresh();
  });
  const closeCreateDialog = () => {
    router.replace(removeQueryParam(pathname, searchParams, "create") as Route, { scroll: false });
    router.refresh();
  };
  const toggle = (id: string) => setSelected((current) => {
    const next = new Set(current);
    if (!next.delete(id)) next.add(id);
    return next;
  });
  const openExport = (anchor: HTMLElement) => {
    const { left, bottom } = anchor.getBoundingClientRect();
    // A search or a selection narrows the file to what the list shows.
    const ids = chosen.length ? chosen : query || filter ? rows.map(({ id }) => id) : [];
    if (!rows.length) return say("error", "Không có phòng ban để export.");
    setExporting({ left, top: bottom, params: { status: tab === "inactive" ? "archived" : "active", ...(ids.length ? { ids: ids.join(",") } : {}) } });
  };

  const sync = () => startSync(async () => {
    const result = await syncDepartmentEmployeesAction();
    setConfirmSync(false);
    if (!result.ok) say("error", result.error);
    else if (result.data.fields) say("success", "Đang đồng bộ nhân sự. Tác vụ chạy nền, có thể mất vài phút.");
    else say("info", "Chưa có trường tùy biến nào bật 'Tự lấy theo phòng ban của nhân sự' nên không có gì để đồng bộ.");
  });

  const icon = { size: 16, weight: "duotone", "aria-hidden": true } as const;
  const actions: ResponsiveToolbarAction[] = [
    { key: "chart", href: "/admin/settings/org-chart?view=chart", icon: <Network {...icon} />, label: "Sơ đồ" },
    { key: "sync", onClick: () => setConfirmSync(true), icon: <Refresh {...icon} />, label: "Đồng bộ nhân sự" },
    { key: "history", onClick: () => setHistoryOpen(true), icon: <Clock {...icon} />, label: "Lịch sử" },
    { key: "export", onClick: openExport, icon: <Export {...icon} />, label: "Export" },
    {
      key: "import", icon: <UploadSimple {...icon} />, label: "Import",
      onClick: (anchor: HTMLElement) => { const { left, bottom } = anchor.getBoundingClientRect(); setImportMenu({ x: left, y: bottom }); }
    },
    { key: "settings", href: "/admin/settings/system", icon: <GearSix {...icon} />, label: "Cài đặt" }
  ].filter(({ key }) => tab === "departments" || key === "settings" || (key === "export" && tab === "inactive"));

  const tabList = <nav className="department-directory-tabs" aria-label="Nhóm danh sách phòng ban">
    {tabs.map(({ key, label, count }) => (
      <button className={tab === key ? "is-active" : undefined} key={key} type="button" onClick={() => { setTab(key); setSort(null); }}>
        {label} ({count})
      </button>
    ))}
  </nav>;

  return (
    <main className="admin-user-list-page department-directory-page" aria-label="Danh sách phòng ban">
      <PageToasts items={[
        ...(data.source === "unavailable" ? [{ id: "api", tone: "error" as const, title: "Chưa kết nối được API phòng ban", text: data.error ?? "Hãy tải lại trang." }] : []),
        ...(notice ? [notice] : [])
      ]} />

      {tab === "business" || tab === "types" ? <DepartmentCatalogPanel key={tab} kind={tab === "business" ? "businessUnit" : "departmentType"}
        items={catalogs[tab]} searching={Boolean(query)} tabs={tabList} say={say}
        onExport={(anchor, ids) => {
          const { left, bottom } = anchor.getBoundingClientRect();
          setExporting({ left, top: bottom, params: ids.length ? { ids: ids.join(",") } : {} });
        }} /> : <>
      {hasSelection ? (
        <section className="department-directory-bulk-actions personnel-contract-bulk-actions" aria-label="Thao tác với phòng ban đã chọn">
          <button type="button" onClick={(event) => openExport(event.currentTarget)}>
            <Export size={16} weight="duotone" aria-hidden="true" />
            <span>Export</span>
          </button>
          {tab === "departments" ? <button type="button" onClick={() => setConfirming({ mode: "archive", ids: chosen })}>
            <Lock size={16} weight="duotone" aria-hidden="true" /><span>Đóng</span>
          </button> : null}
          <button type="button" onClick={() => setConfirming({ mode: "delete", ids: chosen })}>
            <Trash size={16} weight="duotone" aria-hidden="true" /><span>Xóa</span>
          </button>
        </section>
      ) : tabList}

      <section className="admin-user-toolbar department-directory-toolbar has-responsive-actions" aria-label="Công cụ danh sách phòng ban">
        <div className="admin-user-toolbar-left">
          <AdminListFilter label="Bộ lọc danh sách phòng ban" sort={sort} onSort={setSort}
            columns={tabColumns[listTab].all.map((key) => ({ key, label: columnLabels[key] }))}
            sortColumns={tabColumns[listTab].all.map((key) => ({ key, label: columnLabels[key] }))}
            visible={visible[listTab]} defaultVisible={tabColumns[listTab].shown}
            onVisible={(next) => setVisible({ ...visible, [listTab]: next })} />
          {hasSelection ? <span>Đã chọn <strong>{chosen.length}</strong> bản ghi</span>
            : <ShownCount count={rows.length} />}
        </div>
        {hasSelection ? null : <ResponsiveToolbarActionMenu ariaLabel="Mở menu thao tác phòng ban" actions={actions} />}
      </section>

      <div className="admin-user-table-shell department-directory-table-shell" tabIndex={0} aria-label="Bảng danh sách phòng ban có thể cuộn ngang">
        <table className={`admin-user-table department-directory-table ${css.directory}`}>
          <thead>
            <tr>
              <th scope="col">
                <FormCheckbox checked={allChosen} className="admin-user-table-checkbox" disabled={!selectable.length}
                  label={<span className="sr-only">Chọn tất cả phòng ban</span>} aria-checked={chosen.length > 0 && !allChosen ? "mixed" : allChosen}
                  onChange={() => setSelected(allChosen ? new Set() : new Set(selectable))} />
              </th>
              {columns.map((key) => (
                <th scope="col" key={key} aria-sort={sort?.key === key ? sort.direction === "asc" ? "ascending" : "descending" : undefined}>
                  <button type="button" className={filterCss.sort} onClick={() => setSort(nextSort(sort, key))}>
                    {columnLabels[key]}{sort?.key === key ? <span aria-hidden="true">{sort.direction === "asc" ? "↑" : "↓"}</span> : null}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((department) => {
              const editable = tab === "departments";
              return <tr key={department.id}
                onContextMenu={(event) => context.open(event, department, true)}
                onDoubleClick={editable ? (event) => {
                  if (!(event.target as HTMLElement).closest("label, input, button")) setEditing(department);
                } : undefined}
              >
                <td>
                  <FormCheckbox checked={selected.has(department.id)} className="admin-user-table-checkbox" disabled={department.permissionStructure === "company"}
                    label={<span className="sr-only">Chọn {department.name}</span>} onChange={() => toggle(department.id)} />
                </td>
                {columns.map((key) => key === "title" ? (
                  <th scope="row" key={key} tabIndex={editable ? 0 : undefined}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" && editable) {
                        event.preventDefault();
                        setEditing(department);
                      }
                    }}
                  >
                    <span className={department.isRoot ? "department-directory-title is-company-root" : "department-directory-title"}
                      style={{ "--department-depth": department.depth } as CSSProperties}>
                      {department.hasChildren ? <Network size={15} weight="duotone" aria-hidden="true" /> : null}
                      {department.displayTitle}
                    </span>
                  </th>
                ) : <td key={key}>{columnText(key, department) || "--"}</td>)}
              </tr>;
            })}
            {rows.length === 0 ? <EmptyRow span={columns.length + 1} /> : null}
          </tbody>
        </table>
      </div>
      </>}

      {historyOpen ? <DepartmentHistoryDrawer close={() => setHistoryOpen(false)} /> : null}
      {exporting ? <ContractExportMenu source={exportSources[tab]} selection={exporting} close={() => setExporting(null)} /> : null}
      {confirmSync ? <DepartmentConfirmDialog pending={syncing} onClose={() => setConfirmSync(false)} onConfirm={sync}>{SYNC_NOTE}</DepartmentConfirmDialog> : null}
      {importMenu ? <RowActions {...importMenu} close={() => setImportMenu(null)}>
        <Link href={"/admin/settings/org-chart/import" as Route}>Import phòng ban, chi nhánh</Link>
        <Link href={"/admin/settings/org-chart/import?history=1" as Route}>Xem lịch sử import phòng ban, chi nhánh</Link>
      </RowActions> : null}
      {listed ? <ConfigurableRowMenu controller={context} label="Thao tác phòng ban" config={rowMenus[listTab]} commands={(department) => {
        // The company itself holds the whole tree, so it cannot be closed or deleted.
        const locked = department.permissionStructure === "company" || changing;
        const remove = { run: () => setConfirming({ mode: "delete", ids: [department.id] }), disabled: locked };
        if (tab === "inactive") return { restore: { run: () => setRestoring(department) }, delete: remove };
        return {
          up: { run: () => move(department.id, "up"), disabled: changing },
          down: { run: () => move(department.id, "down"), disabled: changing },
          close: { run: () => setConfirming({ mode: "archive", ids: [department.id] }), disabled: locked },
          edit: { run: () => setEditing(department) },
          delete: remove,
          copy: { run: () => setCopying(copyOfDepartment(department)) }
        };
      }} /> : null}
      {confirming ? <DepartmentConfirmDialog pending={changing} onClose={() => setConfirming(null)} onConfirm={() => closeOrDelete(confirming)}>{CONFIRM_NOTES[confirming.mode]}</DepartmentConfirmDialog> : null}
      {restoring ? <DepartmentRestoreDialog key={restoring.id} department={restoring} departments={data.departments} onClose={() => setRestoring(null)}
        onRestored={() => { setRestoring(null); say("success", "Khôi phục phòng ban thành công"); router.refresh(); }} /> : null}
      {copying ? <DepartmentDialog key={"copy-" + copying.id} department={copying} departments={data.departments} catalogs={data.catalogs} employees={data.employees}
        mode="create" directory onClose={() => { setCopying(null); router.refresh(); }} /> : null}
      {editing && <DepartmentDialog
        key={editing.id}
        department={editing}
        departments={data.departments}
        catalogs={data.catalogs}
        employees={data.employees}
        mode="edit"
        directory
        onClose={() => {setEditing(null);router.refresh();}}
      />}
      {isCreating ? (
        <DepartmentDialog
          departments={data.departments}
          catalogs={data.catalogs}
          employees={data.employees}
          mode="create"
          onClose={closeCreateDialog}
        />
      ) : null}
    </main>
  );
}

function ShownCount({ count }: { count: number }) {
  return <span>Hiển thị {count ? 1 : 0} - {count} / {count} bản ghi</span>;
}

function EmptyRow({ span }: { span: number }) {
  return <tr><td colSpan={span}><span className="account-empty-state">Không tìm thấy kết quả nào</span></td></tr>;
}
