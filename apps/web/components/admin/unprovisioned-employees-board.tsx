"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AccountActivationModal } from "./account-provision-dialog";
import { AdminListFilter, nextSort, type ListSort } from "./admin-list-filter";
import filterCss from "./admin-list-filter.module.css";
import { ResponsiveToolbarActionMenu } from "./responsive-toolbar-action-menu";
import { matches, readCriteria } from "@/components/attendance/days-off-search";
import { FormCheckbox } from "@/components/ui/form-controls";
import { ListPagination } from "@/components/ui/list-pagination";
import { PageToasts, type PageNotice } from "@/components/ui/page-toasts";
import { CheckCircle, GearSix, UploadSimple } from "@/lib/icons";
import type { AccountAccessData, AccountProvisionEmployee } from "@/lib/account-access-api";

type ColumnKey = "code" | "name" | "department" | "title" | "email" | "createdAt";
const columns: { key: ColumnKey; label: string }[] = [
  { key: "code", label: "Mã NS" }, { key: "name", label: "Họ tên" }, { key: "department", label: "Phòng ban" },
  { key: "title", label: "Chức vụ" }, { key: "email", label: "Email" }, { key: "createdAt", label: "Ngày tạo" }
];
const columnKeys = columns.map(({ key }) => key);
const sortColumns = (["title", "email", "name", "code", "createdAt", "department"] as const).map((key) => columns.find((column) => column.key === key)!);
const pageSize = 50;

export function UnprovisionedEmployeesBoard({ data, onSelecting }: {
  data: AccountAccessData;
  // The actions take the place of the tabs while people are selected.
  onSelecting: (selecting: boolean) => void;
}) {
  const params = useSearchParams();
  const [notice, setNotice] = useState<PageNotice | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [activating, setActivating] = useState<AccountProvisionEmployee[] | null>(null);
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<ListSort<ColumnKey>>({ key: "createdAt", direction: "desc" });
  const [visibleKeys, setVisibleKeys] = useState<Set<ColumnKey>>(() => new Set(columnKeys));

  const query = params.get("q") ?? "";
  const criteria = readCriteria(params.get("filter") ?? "");
  const employees = data.availableEmployees.filter(({ code, name, department, title, email }) =>
    matches(criteria, { department, title, search: `${code} ${name} ${department} ${title} ${email ?? ""}` }, query));
  if (sort) employees.sort((left, right) => {
    const result = (left[sort.key] ?? "").localeCompare(right[sort.key] ?? "", "vi", { numeric: true, sensitivity: "base" });
    return sort.direction === "asc" ? result : -result;
  });
  const pageCount = Math.max(1, Math.ceil(employees.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const visible = employees.slice(start, start + pageSize);
  const chosen = employees.filter(({ id }) => selected.has(id));
  const pageChosen = visible.filter(({ id }) => selected.has(id)).length;
  const allChosen = visible.length > 0 && pageChosen === visible.length;
  const shown = columns.filter(({ key }) => visibleKeys.has(key));

  const selecting = chosen.length > 0;
  useEffect(() => {
    onSelecting(selecting);
    return () => onSelecting(false);
  }, [onSelecting, selecting]);

  function toggle(ids: string[], on: boolean) {
    const next = new Set(chosen.map(({ id }) => id));
    for (const id of ids) if (on) next.add(id); else next.delete(id);
    setSelected(next);
  }
  const changeSort = (next: ListSort<ColumnKey>) => { setSort(next); setPage(1); };
  function value(employee: AccountProvisionEmployee, key: ColumnKey) {
    if (key === "name") return <a href={`/user?customMenu=employee-profile&employeeId=${encodeURIComponent(employee.id)}`}>{employee.name}</a>;
    if (key === "createdAt") return employee.createdAt ? new Date(employee.createdAt).toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" }) : "--";
    return employee[key] || "--";
  }

  return <>
    <PageToasts items={notice ? [notice] : []} />
    {chosen.length ? <section className="department-directory-bulk-actions personnel-contract-bulk-actions" aria-label="Thao tác với nhân sự chưa kích hoạt">
      <button type="button" onClick={() => setActivating(chosen)}><CheckCircle size={16} aria-hidden="true" /><span>Kích hoạt</span></button>
    </section> : null}
    <section className="admin-user-toolbar has-responsive-actions" aria-label="Công cụ nhân sự chưa kích hoạt">
      <div className="admin-user-toolbar-left">
        <AdminListFilter label="Bộ lọc nhân sự chưa kích hoạt" columns={columns} sortColumns={sortColumns} sort={sort} onSort={changeSort}
          visible={visibleKeys} defaultVisible={columnKeys} onVisible={setVisibleKeys} />
        {chosen.length ? <span>Đã chọn <strong>{chosen.length}</strong> bản ghi</span>
          : <span>Hiển thị {visible.length ? start + 1 : 0} - {start + visible.length} / {employees.length} bản ghi</span>}
        <ListPagination ariaLabel="Trang nhân sự chưa kích hoạt" currentPage={safePage} pageCount={pageCount} onPageChange={setPage} />
      </div>
      {chosen.length ? null : <ResponsiveToolbarActionMenu ariaLabel="Mở menu thao tác người dùng" actions={[{
        key: "import", href: "/admin/settings/accounts/import", icon: <UploadSimple size={16} weight="duotone" aria-hidden="true" />, label: "Import"
      }, {
        key: "settings", href: "/admin/settings/system", icon: <GearSix size={16} weight="duotone" aria-hidden="true" />, label: "Cài đặt"
      }]} />}
    </section>
    <div className="admin-user-table-shell" tabIndex={0} aria-label="Nhân sự chưa có tài khoản, có thể cuộn ngang">
      <table className={`admin-user-table ${filterCss.table}`}><thead><tr>
        <th scope="col"><FormCheckbox className="admin-user-table-checkbox" checked={allChosen} disabled={!visible.length}
          aria-checked={pageChosen && !allChosen ? "mixed" : allChosen} label={<span className="sr-only">Chọn tất cả nhân sự</span>}
          onChange={() => toggle(visible.map(({ id }) => id), !allChosen)} /></th>
        {shown.map(({ key, label }) => <th key={key} scope="col" aria-sort={sort?.key === key ? sort.direction === "asc" ? "ascending" : "descending" : undefined}>
          <button type="button" className={filterCss.sort} onClick={() => changeSort(nextSort(sort, key))}>
            {label}{sort?.key === key ? <span aria-hidden="true">{sort.direction === "asc" ? "↑" : "↓"}</span> : null}
          </button>
        </th>)}
      </tr></thead><tbody>
        {visible.map((employee) => <tr key={employee.id} onContextMenu={(event) => { event.preventDefault(); toggle([employee.id], true); }}>
          <td><FormCheckbox className="admin-user-table-checkbox" checked={selected.has(employee.id)} label={<span className="sr-only">Chọn {employee.name}</span>}
            onChange={(event) => toggle([employee.id], event.target.checked)} /></td>
          {shown.map(({ key }) => <td key={key}>{value(employee, key)}</td>)}
        </tr>)}
        {!visible.length ? <tr><td colSpan={shown.length + 1}><span className="account-empty-state">
          {data.availableEmployees.length ? "Không có nhân sự phù hợp." : "Không có nhân sự chưa được cấp tài khoản."}
        </span></td></tr> : null}
      </tbody></table>
    </div>
    {activating ? <AccountActivationModal employees={activating} groups={data.groups} permissions={data.permissions}
      onClose={() => setActivating(null)} onSuccess={(message) => setNotice({ id: "activated-" + Date.now(), tone: "success", text: message ?? "Đã kích hoạt tài khoản." })} /> : null}
  </>;
}
