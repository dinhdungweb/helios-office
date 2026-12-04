"use client";

import { useState } from "react";
import { AccountActivationModal } from "./account-provision-dialog";
import { FormCheckbox } from "@/components/ui/form-controls";
import { ListPagination } from "@/components/ui/list-pagination";
import { CheckCircle } from "@/lib/icons";
import type { AccountAccessData, AccountProvisionEmployee } from "@/lib/account-access-api";

export function UnprovisionedEmployeesBoard({ data }: { data: AccountAccessData }) {
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [activating, setActivating] = useState<AccountProvisionEmployee | null>(null);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const employees = data.availableEmployees.filter((employee) =>
    `${employee.code} ${employee.name} ${employee.department} ${employee.email ?? ""}`.toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi")));
  const pageCount = Math.max(1, Math.ceil(employees.length / 50));
  const safePage = Math.min(page, pageCount);
  const visible = employees.slice((safePage - 1) * 50, safePage * 50);
  const selectedEmployee = employees.find(({ id }) => id === selected);

  return <div style={{ display: "flex", flexDirection: "column", minHeight: 0, height: "100%", gridRow: "2 / 4" }}>
    {notice ? <p className="account-api-banner" role="status">{notice}</p> : null}
    {selectedEmployee ? <section className="department-directory-bulk-actions personnel-contract-bulk-actions" aria-label="Thao tác với nhân sự chưa kích hoạt">
      <button type="button" onClick={() => setActivating(selectedEmployee)}><CheckCircle size={16} aria-hidden="true" />Kích hoạt</button>
      <button type="button" onClick={() => setSelected(null)}>Bỏ chọn</button>
    </section> : null}
    <section className="admin-user-toolbar has-responsive-actions" aria-label="Công cụ nhân sự chưa kích hoạt">
      <div className="admin-user-toolbar-left">
        <input className="form-input" type="search" aria-label="Tìm nhân sự chưa kích hoạt" placeholder="Tìm kiếm" value={query}
          onChange={(event) => { setQuery(event.target.value); setPage(1); setSelected(null); }} style={{ width: 220, maxWidth: "100%" }} />
        <span>{selectedEmployee ? "Đã chọn 1 bản ghi" : `Hiển thị ${visible.length ? (safePage - 1) * 50 + 1 : 0} - ${(safePage - 1) * 50 + visible.length} / ${employees.length} bản ghi`}</span>
        <ListPagination ariaLabel="Trang nhân sự chưa kích hoạt" currentPage={safePage} pageCount={pageCount} onPageChange={setPage} />
      </div>
    </section>
    <div className="admin-user-table-shell" style={{ flex: 1, minHeight: 160 }} tabIndex={0} aria-label="Nhân sự chưa có tài khoản">
      <table className="admin-user-table"><thead><tr>
        <th scope="col"><span className="sr-only">Chọn nhân sự</span></th>
        {["Mã NS", "Họ tên", "Phòng ban", "Chức vụ", "Email", "Ngày tạo"].map((label) => <th key={label} scope="col">{label}</th>)}
      </tr></thead><tbody>
        {visible.map((employee) => <tr key={employee.id} onContextMenu={(event) => { event.preventDefault(); setSelected(employee.id); }}>
          <td><FormCheckbox checked={selected === employee.id} label={<span className="sr-only">Chọn {employee.name}</span>}
            onChange={(event) => setSelected(event.target.checked ? employee.id : null)} /></td>
          <td>{employee.code}</td>
          <th scope="row"><a href={`/user?customMenu=employee-profile&employeeId=${encodeURIComponent(employee.id)}`}>{employee.name}</a></th>
          <td>{employee.department}</td><td>{employee.title}</td><td>{employee.email || "--"}</td>
          <td>{employee.createdAt ? new Date(employee.createdAt).toLocaleDateString("vi-VN") : "--"}</td>
        </tr>)}
        {!visible.length ? <tr><td colSpan={7}><span className="account-empty-state">Không có nhân sự chưa được cấp tài khoản.</span></td></tr> : null}
      </tbody></table>
    </div>
    {activating ? <AccountActivationModal employees={[activating]} groups={data.groups} permissions={data.permissions}
      onClose={() => setActivating(null)} onSuccess={(message) => { setSelected(null); setNotice(message ?? "Đã kích hoạt tài khoản."); }} /> : null}
  </div>;
}
