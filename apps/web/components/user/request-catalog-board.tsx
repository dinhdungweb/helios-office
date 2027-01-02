"use client";

import { tapRow } from "@/lib/phone-tap";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { PayrollRowMenu, usePayrollRowMenu } from "@/components/payroll/payroll-row-menu";
import { ModalDialog } from "@/components/ui/primitives";
import { Clock, Copy, PencilSimple, Plus, Trash, X } from "@/lib/icons";
import { deleteRequestCatalogAction, getRequestCatalogAction, getRequestCatalogHistoryAction } from "@/lib/request-actions";
import { catalogLimit, type RequestCatalogItem, type RequestCatalogTargets } from "@/lib/request-format";
import { EmploymentReasonHistoryDialog } from "./employment-reason-history";
import { RequestCatalogDialog, type ReasonCatalogKind } from "./request-catalog-dialog";
import { namesOf, person, reasonDate } from "./request-reason-fields";
import { REQUEST_REASON_TABS, RequestReasonTabs } from "./request-reason-tabs";
import css from "./employment-reasons.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

type Column = [string, (row: RequestCatalogItem, targets: RequestCatalogTargets) => ReactNode];
const yes = (value?: boolean) => value ? "Có" : "Không";
const date = (value: string | null) => value ? reasonDate.format(new Date(value)) : "--";
const status: Column = ["Trạng thái", (row) => <span className={row.active ? css.active : css.inactive}>{row.active ? "Hoạt động" : "Không hoạt động"}</span>];
const scope: Column[] = [
  ["Mô tả", (row) => row.description ? <div className={css.description} dangerouslySetInnerHTML={{ __html: row.description }} /> : "--"],
  ["Phòng ban áp dụng", (row, targets) => namesOf(row.departmentIds ?? [], targets.departments)],
  ["Vị trí áp dụng", (row, targets) => namesOf(row.positionIds ?? [], targets.positions)],
  ["Người áp dụng", (row, targets) => namesOf(row.accountIds ?? [], targets.accounts)],
  ["Loại hợp đồng áp dụng", (row, targets) => namesOf(row.contractTypeIds ?? [], targets.contractTypes)]
];
const trail: Column[] = [
  ["Người tạo", (row) => person(row.creatorName ?? null)], ["Ngày tạo", (row) => date(row.createdAt)],
  ["Người cập nhật", (row) => person(row.updaterName ?? null)], ["Ngày cập nhật", (row) => date(row.updatedAt)]
];
const columnsOf: Record<ReasonCatalogKind, Column[]> = {
  checkin: [status, ["Lý do", (row) => row.name], ["Tối đa", catalogLimit], ["Phạt tiền", (row) => yes(row.fined)], ...scope, ...trail],
  trip: [status, ["Lý do công tác", (row) => row.name], ["Yêu cầu chốt", (row) => yes(row.requiredPunches)], ["Không tính công ngày không có phân ca", (row) => yes(row.skipUnassigned)], ["Tối đa", catalogLimit], ...scope, ...trail],
  transport: [status, ["Phương tiện", (row) => row.name], ...trail],
  fee: [status, ["Lý do", (row) => row.name], ["Phí công tác", (row) => row.amount?.toLocaleString("vi-VN") ?? "--"], ...trail]
};
const nobody: RequestCatalogTargets = { departments: [], positions: [], accounts: [], contractTypes: [] };

// LV-40, in the same frame as the other request catalogues.
export function RequestCatalogBoard({ kind, initial, targets, initialError, search }: {
  kind: ReasonCatalogKind; initial: RequestCatalogItem[] | null; targets: RequestCatalogTargets | null; initialError: string; search: string;
}) {
  const { label } = REQUEST_REASON_TABS[kind];
  const columns = columnsOf[kind];
  const [items, setItems] = useState(initial);
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<{ item?: RequestCatalogItem; copy?: RequestCatalogItem }>();
  const [history, setHistory] = useState<RequestCatalogItem | null>(null);
  const [deleting, setDeleting] = useState<RequestCatalogItem | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, startLoading] = useTransition();
  const menu = usePayrollRowMenu<RequestCatalogItem>();
  const deleteDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = deleteDialog.current;
    if (deleting) element?.showModal();
    return () => element?.close();
  }, [deleting]);

  const reload = async () => {
    const result = await getRequestCatalogAction(kind);
    if (!result.ok) return setError(result.error);
    setItems(result.data.items);
    setError("");
  };
  const query = search.trim().toLocaleLowerCase("vi");
  const rows = (items ?? []).filter((row) => !query || row.name.toLocaleLowerCase("vi").includes(query));
  const count = rows.filter((row) => selected.has(row.id)).length;
  const toggle = (id: string, checked: boolean) => setSelected((previous) => {
    const next = new Set(previous);
    if (checked) next.add(id); else next.delete(id);
    return next;
  });
  const pick = (action: (row: RequestCatalogItem) => void) => () => { action(menu.menu!.row); menu.close(); };

  return <section className={css.panel} aria-label={label} aria-busy={loading}>
    <header className={css.toolbar}><RequestReasonTabs active={kind} absence /><ToolbarMenu><button type="button" className="text-button" disabled={!items} onClick={() => setEditing({})}><Plus size={16} />Tạo mới</button></ToolbarMenu></header>
    {error && <p role="alert" className={css.error}>{error}<button type="button" className="text-button" disabled={loading} onClick={() => startLoading(reload)}>Thử lại</button></p>}
    {notice && <p className="export-status" role="status">{notice}<button type="button" aria-label="Đóng thông báo" onClick={() => setNotice("")}><X size={14} /></button></p>}
    <div className={css.tableWrap} tabIndex={0} aria-label={`Bảng ${label.toLocaleLowerCase("vi")}, cuộn ngang để xem đủ cột`}>
      <table className={`${css.table} ${css.singleLine} ${columns.length < 8 ? css.narrow : ""}`}>
        <thead><tr>
          <th><input type="checkbox" aria-label="Chọn tất cả trên trang" checked={rows.length > 0 && count === rows.length} ref={(element) => { if (element) element.indeterminate = count > 0 && count < rows.length; }}
            onChange={(event) => setSelected(new Set(event.target.checked ? rows.map((row) => row.id) : []))} /></th>
          {columns.map(([title]) => <th key={title}>{title}</th>)}
        </tr></thead>
        <tbody>
          {rows.map((row) => <tr key={row.id} onClick={tapRow(() => setEditing({ item: row }))} onDoubleClick={() => setEditing({ item: row })} onContextMenu={(event) => { if (!loading) menu.open(event, row, true); }}>
            <td><input type="checkbox" aria-label={`Chọn ${row.name}`} checked={selected.has(row.id)} onChange={(event) => toggle(row.id, event.target.checked)} /></td>
            {columns.map(([title, cell]) => <td key={title}>{cell(row, targets ?? nobody)}</td>)}
          </tr>)}
          {!rows.length && <tr><td colSpan={columns.length + 1}>{error ? "Không tải được danh mục." : "Không tìm thấy kết quả nào"}</td></tr>}
        </tbody>
      </table>
    </div>
    <footer className={css.count}>Hiển thị {rows.length ? `1 - ${rows.length}` : "0"} / {rows.length} bản ghi</footer>
    <PayrollRowMenu controller={menu} label={`Thao tác ${label.toLocaleLowerCase("vi")}`}>{menu.menu && <>
      <button type="button" onClick={pick((item) => setEditing({ item }))}><PencilSimple size={16} />Sửa</button>
      <button type="button" onClick={pick(setDeleting)}><Trash size={16} />Xóa</button>
      <button type="button" onClick={pick((copy) => setEditing({ copy }))}><Copy size={16} />Nhân bản</button>
      <button type="button" onClick={pick(setHistory)}><Clock size={16} />Lịch sử hoạt động</button>
    </>}</PayrollRowMenu>
    {editing && <RequestCatalogDialog kind={kind} {...editing} targets={targets} onClose={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); setNotice("Cập nhật thành công."); startLoading(reload); }} />}
    {history && <EmploymentReasonHistoryDialog item={history} load={(id, filter) => getRequestCatalogHistoryAction(kind, id, filter)} onClose={() => setHistory(null)} />}
    {deleting && createPortal(<ModalDialog ref={deleteDialog} title="Xác nhận" className={css.deleteDialog} aria-describedby="request-catalog-delete-message"
      onCloseRequest={() => { if (!loading) setDeleting(null); }} onCancel={(event) => { event.preventDefault(); if (!loading) setDeleting(null); }}>
      <form onSubmit={(event) => {
        event.preventDefault();
        startLoading(async () => {
          const result = await deleteRequestCatalogAction(kind, deleting.id, deleting.version);
          setDeleting(null);
          await reload();
          if (!result.ok) return setError(result.error);
          toggle(deleting.id, false);
          setNotice("Xóa thành công.");
        });
      }}>
        <p id="request-catalog-delete-message">Bạn có chắc muốn xóa bản ghi này</p>
        <div><button className="primary-button" disabled={loading}>{loading ? "Đang xóa…" : "Đồng ý"}</button><button type="button" className="secondary-button" autoFocus disabled={loading} onClick={() => setDeleting(null)}>Hủy bỏ</button></div>
      </form>
    </ModalDialog>, document.body)}
  </section>;
}
