"use client";

import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { PayrollCycleColumnMenu } from "@/components/payroll/payroll-cycle-column-menu";
import { visibleListColumns } from "@/components/payroll/payroll-list-controls";
import { Button, FormField, FormTextarea, ModalDialog, ToolbarActions } from "@/components/ui/primitives";
import { CalendarBlank, CaretDown, CaretLeft, CaretRight, Check, Columns, Export, FileImport, FunnelSimple, GearSix, List, X } from "@/lib/icons";
import { exportCsv } from "@/lib/csv-export";
import { bulkApprovalAction } from "@/lib/request-actions";
import { loadRequestExport } from "@/lib/request-list-export";
import { initials, type RequestBox, type RequestList, type RequestListItem } from "@/lib/request-format";
import { requestColumns, requestDetailUrl, requestDisplayStatus, requestSorts, requestTypes, requestUrl, requestViews, requestYear,
  type RequestColumn, type RequestParams, type RequestTabName } from "@/lib/request-workspace";
import listStyles from "@/components/payroll/payroll-list.module.css";
import styles from "./requests-board.module.css";
import { RequestLabelFilter, RequestRowLabels } from "./request-labels";
import { RequestListSearch } from "./request-list-search";
import { StatusBadge } from "./request-status-badge";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

export type RequestWorkspaceTab = {
  key: RequestTabName; label: string; box: RequestBox; status?: string; group?: string;
};

type Props = {
  params: RequestParams; active: RequestTabName; tabs: RequestWorkspaceTab[]; list: RequestList | null; listError?: string;
  canViewAll: boolean; hasProfile: boolean; canSeeCalendar: boolean; canDelegate: boolean; settingsHref?: string;
  mode: "full" | "slide" | "split"; children?: ReactNode;
};

function Menu({ label, trigger, children, end = false }: { label: string; trigger: ReactNode; children: ReactNode; end?: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null);
  return <details ref={ref} className={`${listStyles.menu} ${styles.menu}`} onBlur={(event) => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
  }} onKeyDown={(event) => {
    if (event.key === "Escape" && ref.current?.open) {
      event.stopPropagation();
      ref.current.open = false;
      ref.current.querySelector("summary")?.focus();
    }
  }}>
    <summary aria-label={label} title={label}>{trigger}</summary>
    <div className={`${listStyles.options} ${styles.menuItems}${end ? ` ${styles.menuEnd}` : ""}`} onClick={(event) => {
      if (event.target instanceof Element && event.target.closest("a, button") && ref.current) ref.current.open = false;
    }}>{children}</div>
  </details>;
}

function RequestCell({ row, column, open }: {
  row: RequestListItem; column: RequestColumn; open: (id: string, tab?: "detail" | "workflow") => Route;
}) {
  if (column.id === "creator") {
    const src = row.requester.avatarUrl;
    const safe = src && ((src.startsWith("/") && !src.startsWith("//")) || src.startsWith("https://"));
    return <span className={styles.avatar} aria-label={row.requester.fullName} title={row.requester.fullName}>
      {safe ? <Image unoptimized src={src} alt="" width={32} height={32} /> : initials(row.requester.fullName)}
    </span>;
  }
  if (column.id === "employeeCode") return <>{column.value(row) || "—"}<RequestRowLabels row={row} /></>;
  if (column.id === "name" || column.id === "code" || column.id === "title") {
    return <Link className={styles.rowLink} href={open(row.id)} scroll={false} prefetch={false} title={`${row.title} · ${row.code}`}>
      {column.value(row) || "—"}
    </Link>;
  }
  if (column.id === "status") return <>
    <StatusBadge status={row.status} label={requestDisplayStatus(row)} />
    {row.needsAttention && <span className={styles.warning} title="Cần kiểm tra quy trình" aria-label="Cần kiểm tra quy trình">!</span>}
  </>;
  if (column.id === "workflow") {
    if (row.status === "draft" || (row.status === "cancelled" && !row.submittedAt)) return "—";
    return <Link className={styles.step} data-status={row.status} href={open(row.id, "workflow")} scroll={false} prefetch={false}
      aria-label={`Bước duyệt ${row.code}`} title={row.currentStep?.name ?? undefined}>
      Bước duyệt {row.status === "approved" ? <Check size={12} /> : <CaretRight size={11} />}
    </Link>;
  }
  return column.value(row) || "—";
}

export function RequestsBoard({ params, active, tabs, list, listError, canViewAll, hasProfile, canDelegate, canSeeCalendar, settingsHref, mode, children }: Props) {
  const router = useRouter();
  const confirm = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulk, setBulk] = useState<"approve" | "reject" | null>(null);
  const [reason, setReason] = useState("");
  const [dialogError, setDialogError] = useState("");
  const [feedback, setFeedback] = useState<{ text: string; errors?: string[]; failed?: boolean } | null>(null);
  const [working, startWorking] = useTransition();
  const [exporting, startExport] = useTransition();
  const items = list?.items ?? [];
  const selectedRows = items.filter(({ id }) => selected.includes(id));
  const approvable = selectedRows.filter((row) => row.myStepId);
  const allSelected = items.length > 0 && selectedRows.length === items.length;
  const defaultExtraColumns = active === "to_approve" || active === "waiting" ? ["approvers", "from", "to", "dates"]
    : active === "all" ? ["dates"] : [];
  const columnOptions = requestColumns
    .filter(({ id }) => id !== "approverOpinion" || active === "not_approved")
    .map((column) => defaultExtraColumns.includes(column.id) ? { ...column, optional: false } : column);
  const columns = visibleListColumns(columnOptions, params.cols).flatMap(({ id }) => columnOptions.find((column) => column.id === id) ?? []);
  const page = list?.page ?? 1;
  const pageCount = list?.pageCount ?? 1;
  const first = items.length && list ? (page - 1) * list.limit + 1 : 0;
  const last = items.length ? first + items.length - 1 : 0;
  const listUrl = requestUrl(params, { request: undefined, tab: undefined });
  const year = Number(params.year);
  const initialYear = requestYear();
  const years = [...new Set([year, ...Array.from({ length: 14 }, (_, index) => initialYear + 1 - index)])].sort((a, b) => b - a);

  function open(id: string, tab: "detail" | "workflow" = "detail") {
    return mode === "full" ? requestDetailUrl(id, tab, listUrl) : requestUrl(params, { request: id, tab });
  }

  useEffect(() => {
    if (!children) return;
    function close(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]")) router.replace(listUrl, { scroll: false });
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [children, listUrl, router]);

  function openBulk(action: "approve" | "reject") {
    setBulk(action);
    setReason("");
    setDialogError("");
    confirm.current?.showModal();
  }

  function runBulk() {
    if (!bulk || working || !approvable.length || (bulk === "reject" && !reason.trim())) return;
    setDialogError("");
    startWorking(async () => {
      try {
        const result = await bulkApprovalAction(bulk, approvable.map((row) => ({ stepId: row.myStepId!, version: row.version })), reason.trim() || undefined);
        if (!result.ok) { setDialogError(result.error); return; }
        const errors = result.data.flatMap((item) => item.ok ? [] : [
          `${approvable.find((row) => row.myStepId === item.stepId)?.code ?? item.stepId} – ${item.reason}`
        ]);
        setFeedback({ text: `Đã xử lý ${result.data.length - errors.length}/${result.data.length} đơn.`, errors });
        confirm.current?.close();
        setSelected([]);
        router.refresh();
      } catch {
        setDialogError("Không xử lý được đơn. Vui lòng thử lại.");
      }
    });
  }

  function download(selection: boolean) {
    if (exporting) return;
    setFeedback(null);
    startExport(async () => {
      try {
        const result = selection ? { ok: true as const, rows: selectedRows } : await loadRequestExport(params);
        if (!result.ok) { setFeedback({ text: result.error, failed: true }); return; }
        if (!result.rows.length) { setFeedback({ text: "Không có đơn để xuất." }); return; }
        exportCsv({ filename: `don-tu-${year}`, rows: result.rows,
          columns: columns.map(({ label, value }) => ({ header: label, value })) });
      } catch {
        setFeedback({ text: "Không xuất được danh sách đơn.", failed: true });
      }
    });
  }

  const pageUrl = (next: number) => requestUrl(params, { page: next > 1 ? String(next) : undefined, request: undefined, tab: undefined });
  const currentType = requestTypes.find(({ type }) => type === params.type);
  const activeTab = tabs.find(({ key }) => key === active);
  const activeStatuses = activeTab?.status === params.status && activeTab?.group === params.group;
  const split = Boolean(children && mode === "split");

  return <div className={styles.workspace} data-split={split || undefined}>
    <main className={styles.list} aria-label="Danh sách đơn từ">
      <header className={styles.tabs}>
        {selectedRows.length ? <div className={styles.selection} aria-label="Thao tác trên đơn đã chọn">
          {approvable.length > 0 && <>
            <button type="button" className={styles.tool} onClick={() => openBulk("approve")} disabled={working}><Check size={16} /> Duyệt</button>
            <button type="button" className={styles.tool} onClick={() => openBulk("reject")} disabled={working}><X size={16} /> Không duyệt</button>
          </>}
          <button type="button" className={styles.tool} onClick={() => download(true)} disabled={exporting}><Export size={16} /> Export</button>
          <button type="button" className={styles.tool} onClick={() => setSelected([])} disabled={working}><X size={16} /> Bỏ chọn</button>
        </div> : <>
          {params.context !== "personal" && <Menu label="Menu Đơn từ" trigger={<List size={16} />}>
            <Link href={requestUrl(params, { box: "processed", status: undefined, group: undefined, type: undefined, request: undefined, tab: undefined, page: undefined })}>Tôi đã xử lý</Link>
            <Link href={requestUrl(params, { box: "following", status: undefined, group: undefined, type: undefined, request: undefined, tab: undefined, page: undefined })}>Tôi theo dõi</Link>
            <Link href="/user/requests/balances">Quỹ phép</Link>
            {canSeeCalendar && <Link href="/user/requests/calendar">Lịch nghỉ</Link>}
            {canDelegate && <Link href="/user/requests/delegations">Ủy quyền</Link>}
          </Menu>}
          <nav className={styles.tabNav} aria-label="Hộp đơn từ">
            {tabs.map((entry) => <Link key={entry.key} href={requestUrl(params, { box: entry.box, status: entry.status, group: entry.group,
              request: undefined, tab: undefined, page: undefined })} prefetch={false} scroll={false} aria-current={active === entry.key ? "page" : undefined}>
              {entry.label} ({currentType && active === entry.key ? list?.total ?? 0 : list?.counts?.[entry.key] ??
                (active === entry.key && activeStatuses ? list?.total ?? 0 : 0)})
            </Link>)}
          </nav>
        </>}
      </header>

      <div className={styles.phoneSearch}><RequestListSearch params={params} /></div>

      <section className={styles.toolbar} aria-label="Công cụ danh sách">
        <div className={styles.pager}>
          <PayrollCycleColumnMenu columns={columnOptions} visible={columns.map(({ id }) => id)}
            baseUrl={requestUrl(params)} sorts={requestSorts.map(({ value, label }) => ({
              label, href: requestUrl(params, { sort: value, page: undefined, request: undefined, tab: undefined }), current: value === params.sort
            }))} />
          <Menu label="Chọn kiểu xem" trigger={<Columns size={16} />}>
            <strong>Chọn kiểu xem</strong>
            {requestViews.map(({ value, label }) => <Link key={value} href={requestUrl(params, { view: value,
              request: value === "full" ? undefined : params.request, tab: value === "full" ? undefined : params.tab })}
              scroll={false} prefetch={false} aria-current={value === mode ? "true" : undefined}>{label}</Link>)}
          </Menu>
          <span aria-live="polite">{selectedRows.length ? `Đã chọn ${selectedRows.length} bản ghi` :
            `Hiển thị ${first ? `${first} – ${last}` : "0"} / ${list?.total ?? 0} bản ghi`}</span>
          {pageCount > 1 && <>
            <Menu label="Chọn trang" trigger={<>Trang: {String(page).padStart(2, "0")} / {String(pageCount).padStart(2, "0")} <CaretDown size={13} /></>}>
              {Array.from({ length: Math.min(21, pageCount) }, (_, index) => Math.max(1, Math.min(page - 10, pageCount - 20)) + index).map((number) =>
                <Link key={number} href={pageUrl(number)} prefetch={false} scroll={false} aria-current={number === page ? "page" : undefined}>Trang {number}</Link>)}
            </Menu>
            {page > 1 ? <Link href={pageUrl(page - 1)} className={styles.tool} prefetch={false} scroll={false} aria-label="Trang trước"><CaretLeft size={16} /></Link>
              : <button type="button" className={styles.tool} disabled aria-label="Trang trước"><CaretLeft size={16} /></button>}
            {page < pageCount ? <Link href={pageUrl(page + 1)} className={styles.tool} prefetch={false} scroll={false} aria-label="Trang sau"><CaretRight size={16} /></Link>
              : <button type="button" className={styles.tool} disabled aria-label="Trang sau"><CaretRight size={16} /></button>}
          </>}
        </div>
        {!selectedRows.length && <ToolbarMenu className={styles.actions}>
          <Menu label="Chọn năm" end trigger={<><CalendarBlank size={15} />{year}<CaretDown size={12} /></>}>
            {years.map((value) => <Link key={value} href={requestUrl(params, { year: String(value), page: undefined,
              request: undefined, tab: undefined })} prefetch={false} scroll={false} aria-current={value === year ? "true" : undefined}>{value}</Link>)}
          </Menu>
          <Menu label="Lọc nhanh" end trigger={<><FunnelSimple size={15} /> Lọc nhanh <CaretDown size={12} /></>}>
            {[{ type: "", label: "Tất cả" }, ...requestTypes].map(({ type, label }) =>
              <Link key={type} href={requestUrl(params, { box: canViewAll ? "all" : params.box, type: type || undefined, status: undefined,
                group: undefined, page: undefined, request: undefined, tab: undefined })} prefetch={false} scroll={false}
                aria-current={type === (params.type ?? "") ? "true" : undefined}>{label}</Link>)}
          </Menu>
          <RequestLabelFilter params={params} className={styles.tool} />
          {canViewAll && <button type="button" className={styles.tool} disabled title="Helios chưa hỗ trợ nhập đơn hàng loạt"><FileImport size={15} /> Import</button>}
          <button type="button" className={styles.tool} onClick={() => download(false)} disabled={exporting || !list?.total}><Export size={15} />{exporting ? "Đang xuất…" : "Export"}</button>
          {settingsHref && <Link className={styles.tool} href={settingsHref as Route}><GearSix size={15} /> Cài đặt</Link>}
        </ToolbarMenu>}
      </section>

      {listError && <p className="requests-error" role="alert">{listError}</p>}
      {feedback && <div className={feedback.failed ? "requests-error" : styles.feedback} role={feedback.failed ? "alert" : "status"}>
        {feedback.text}{feedback.errors?.length ? <ul>{feedback.errors.map((message) => <li key={message}>{message}</li>)}</ul> : null}
      </div>}

      <div className={styles.tableFrame}>
        <div className={styles.tableScroll} tabIndex={0} role="region" aria-label="Bảng danh sách đơn">
          <table className={styles.table} style={{ minWidth: 50 + columns.reduce((sum, column) => sum + column.width, 0) }}>
            <colgroup><col style={{ width: 50 }} />{columns.map(({ id, width }) => <col key={id} style={{ width }} />)}</colgroup>
            <thead><tr><th scope="col">
              <input type="checkbox" aria-label="Chọn tất cả đơn ở trang này" checked={allSelected} disabled={working || !items.length}
                ref={(node) => { if (node) node.indeterminate = !allSelected && selectedRows.length > 0; }}
                onChange={(event) => setSelected(event.currentTarget.checked ? items.map(({ id }) => id) : [])} />
            </th>{columns.map(({ id, label }) => <th key={id} scope="col" data-column={id}>{label}</th>)}</tr></thead>
            <tbody>
              {items.map((row) => <tr key={row.id} data-progress={requestDisplayStatus(row) === "Đang duyệt" ? "running" : undefined} data-selected={selected.includes(row.id) || undefined} data-open={params.request === row.id || undefined}
                onDoubleClick={(event) => {
                  if (event.target instanceof Element && event.target.closest("a, input, button, dialog")) return;
                  router.push(open(row.id), { scroll: false });
                }}>
                <td><input type="checkbox" aria-label={`Chọn đơn ${row.code}`} checked={selected.includes(row.id)} disabled={working}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    setSelected((ids) => checked ? [...ids, row.id] : ids.filter((id) => id !== row.id));
                  }} /></td>
                {columns.map((column) => <td key={column.id} data-column={column.id} data-label={column.label}><RequestCell row={row} column={column} open={open} /></td>)}
                {!columns.some(({ id }) => id === "dates") && <td className={styles.phoneOnly} data-column="dates" data-label="Chi tiết ngày">
                  {requestColumns.find(({ id }) => id === "dates")?.value(row) || "—"}</td>}
              </tr>)}
              {!items.length && !listError && <tr><td className={styles.empty} colSpan={columns.length + 1}>
                {params.box === "to_approve" ? "Không có đơn nào đang chờ bạn duyệt." :
                  params.box === "department" && !hasProfile ? "Tài khoản cần gắn hồ sơ để xem đơn từ phòng ban của bạn." : "Không có đơn phù hợp."}
              </td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <ModalDialog ref={confirm} title={bulk === "reject" ? "Không duyệt đơn" : "Duyệt đơn"}
        onCloseRequest={() => { if (!working) confirm.current?.close(); }} onCancel={(event) => { if (working) event.preventDefault(); }}>
        <form className={styles.bulkForm} onSubmit={(event) => { event.preventDefault(); runBulk(); }}>
          <p>{bulk === "reject" ? "Từ chối" : "Duyệt"} {approvable.length} đơn được giao cho bạn?</p>
          {bulk === "reject" && <FormField label="Lý do từ chối"><FormTextarea required maxLength={2000} disabled={working}
            value={reason} onChange={(event) => setReason(event.target.value)} /></FormField>}
          {dialogError && <p role="alert" className="request-action-error">{dialogError}</p>}
          <ToolbarActions>
            <Button onClick={() => confirm.current?.close()} disabled={working}>Hủy bỏ</Button>
            <Button type="submit" variant="primary" isLoading={working} disabled={bulk === "reject" && !reason.trim()}>Xác nhận</Button>
          </ToolbarActions>
        </form>
      </ModalDialog>
    </main>
    {children && <aside className={split ? styles.splitDetail : styles.slideDetail} aria-label="Xem chi tiết đơn">{children}</aside>}
  </div>;
}
