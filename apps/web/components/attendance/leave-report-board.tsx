"use client";
import { StaffReportTable } from "./staff-report-table";
import Link from "next/link";
import type { Route } from "next";
import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  FormDatePicker,
  FormSelect,
  useFloatingMenu,
} from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import {
  CaretLeft,
  CaretRight,
  CalendarBlank,
  Export,
  GearSix,
  List,
  Plus,
  Reload,
  PencilSimple,
  UploadSimple,
  X,
} from "@/lib/icons";
import {
  ExportStatus,
  useServerExport,
} from "@/components/ui/use-server-export";
import {
  getLeaveManualAction,
  saveLeaveManualAction,
  recalculateLeaveAction,
} from "@/lib/leave-report-actions";
import {
  LEAVE_CATEGORIES,
  type LeaveReport,
  type LeaveReportRow,
  type LeaveManualData,
  type LeaveManualRow,
  type LeaveReportOptions,
} from "@/lib/leave-report-format";
import { LeaveReportSearch } from "./leave-report-search";
import styles from "./leave-reports.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";
const number = (n: number) =>
  new Intl.NumberFormat("en", { maximumFractionDigits: 1 }).format(n);
const PATH = "/user/attendance/leave-balances";
export function LeavePeriodPicker({
  year,
  month,
  onChange,
}: {
  year: number;
  month?: number;
  onChange: (year: number, month?: number) => void;
}) {
  const [open, setOpen] = useState(false),
    [shown, setShown] = useState(year);
  const root = useRef<HTMLDivElement>(null),
    menu = useRef<HTMLDivElement>(null);
  useFloatingMenu(open, root, menu);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <div
      className={styles.period}
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label={month ? "Chọn tháng" : "Chọn năm"}
        aria-expanded={open}
        onClick={() => {
          setShown(year);
          setOpen(!open);
        }}
      >
        {month ? <CalendarBlank size={15} /> : <List size={15} />}{" "}
        {month ? "Chọn tháng" : "Chọn năm"}
      </button>
      {open ? (
        <div
          ref={menu}
          className={`form-date-menu form-menu-floating ${styles.periodMenu}`}
          role="group"
          aria-label={month ? "Chọn tháng bảng phép" : "Chọn năm bảng phép"}
        >
          <header>
            <button
              className="icon-button"
              type="button"
              aria-label="Khoảng trước"
              disabled={shown <= (month ? 2000 : 2008)}
              onClick={() => setShown(shown - (month ? 1 : 9))}
            >
              <CaretLeft size={15} />
            </button>
            <strong>
              {month ? shown : `${shown} - ${Math.min(2100, shown + 8)}`}
            </strong>
            <button
              className="icon-button"
              type="button"
              aria-label="Khoảng sau"
              disabled={shown >= 2092}
              onClick={() => setShown(shown + (month ? 1 : 9))}
            >
              <CaretRight size={15} />
            </button>
          </header>
          <div className={styles.periodGrid}>
            {Array.from({ length: month ? 12 : 9 }, (_, i) =>
              month ? i + 1 : shown + i,
            )
              .filter((n) => month || n <= 2100)
              .map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={
                    month ? n === month && shown === year : n === year
                  }
                  onClick={() => {
                    onChange(month ? shown : n, month ? n : undefined);
                    setOpen(false);
                  }}
                >
                  {n}
                </button>
              ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
export function LeaveEditDialog({
  row,
  year,
  onClose,
  onDone,
}: {
  row: LeaveReportRow;
  year: number;
  onClose: () => void;
  onDone: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<LeaveManualData | null>(null),
    [rows, setRows] = useState<
      Array<Omit<LeaveManualRow, "amount"> & { amount: number | string }>
    >([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    ref.current?.showModal();
    let active = true;
    void getLeaveManualAction(row.employee.id, year).then((r) => {
      if (!active) return;
      if (!r.ok) setError(r.error);
      else {
        setData(r.data);
        setRows(
          r.data.rows.length
            ? r.data.rows
            : [{ date: "", category: "", amount: "", note: "" }],
        );
      }
    });
    return () => {
      active = false;
    };
  }, [row.employee.id, year]);
  const change = (
    i: number,
    patch: Partial<
      Omit<LeaveManualRow, "amount"> & { amount: number | string }
    >,
  ) =>
    setRows((prev) => prev.map((r, n) => (i === n ? { ...r, ...patch } : r)));
  return (
    <ModalDialog
      ref={ref}
      title={`Sửa phép ${row.employee.fullName}`}
      className={styles.editDialog}
      onCancel={onClose}
      onCloseRequest={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!data) return;
          if (rows.some((r) => !r.date || !r.category))
            return setError("Chọn từ ngày và loại phép cho từng dòng.");
          setBusy(true);
          setError("");
          try {
            const result = await saveLeaveManualAction(
              row.employee.id,
              year,
              data.revision,
              rows.map((r) => ({ ...r, amount: Number(r.amount) })),
            );
            if (!result.ok) setError(result.error);
            else onDone();
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className={styles.editBody}>
          {!data && !error ? <p role="status">Đang tải...</p> : null}
          {data ? (
            <>
              <div className={styles.editLabels}>
                <span>Từ ngày</span>
                <span>Loại phép</span>
                <span>Số lượng</span>
                <span>Ghi chú</span>
              </div>
              {rows.map((r, i) => (
                <div className={styles.editRow} key={r.id ?? `new-${i}`}>
                  <FormDatePicker
                    floating
                    ariaLabel={`Từ ngày ${i + 1}`}
                    placeholder="dd/mm/yyyy"
                    min={`${year}-01-01`}
                    max={`${year}-12-31`}
                    required
                    value={r.date}
                    onValueChange={(date) => change(i, { date })}
                    disabled={busy}
                  />
                  <div className={styles.clearSelect}>
                    <FormSelect
                      floating
                      ariaLabel={`Loại phép ${i + 1}`}
                      menuLabel="Loại phép"
                      placeholder="Chọn một"
                      value={r.category}
                      onValueChange={(category) => change(i, { category })}
                      options={LEAVE_CATEGORIES}
                      required
                      disabled={busy}
                    />
                    {r.category ? (
                      <button
                        className={styles.clear}
                        type="button"
                        aria-label={`Xóa loại phép ${i + 1}`}
                        onClick={() => change(i, { category: "" })}
                        disabled={busy}
                      >
                        <X size={14} />
                      </button>
                    ) : null}
                  </div>
                  <input
                    aria-label={`Số lượng ${i + 1}`}
                    type="number"
                    step="0.01"
                    min={-365}
                    max={365}
                    required
                    placeholder="Số lượng"
                    value={r.amount}
                    onChange={(e) => change(i, { amount: e.target.value })}
                    disabled={busy}
                  />
                  <input
                    aria-label={`Ghi chú ${i + 1}`}
                    placeholder="Ghi chú"
                    maxLength={1000}
                    value={r.note}
                    onChange={(e) => change(i, { note: e.target.value })}
                    disabled={busy}
                  />
                  <button
                    type="button"
                    className={styles.remove}
                    aria-label={`Xóa dòng phép ${i + 1}`}
                    disabled={busy}
                    onClick={() =>
                      setRows((prev) => prev.filter((_, n) => n !== i))
                    }
                  >
                    <X size={19} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className={styles.addRow}
                aria-label="Thêm dòng phép"
                disabled={busy || rows.length >= 100}
                onClick={() =>
                  setRows((prev) => [
                    ...prev,
                    prev.length
                      ? { ...prev[prev.length - 1], id: undefined }
                      : { date: "", category: "", amount: "", note: "" },
                  ])
                }
              >
                <Plus size={16} />
              </button>
            </>
          ) : null}
          {error ? (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          ) : null}
        </div>
        <footer className={styles.editFooter}>
          <button
            className="secondary-button"
            type="button"
            disabled={busy}
            onClick={onClose}
          >
            HỦY BỎ
          </button>
          <button
            className="primary-button"
            type="submit"
            disabled={busy || !data}
          >
            {busy ? "ĐANG CẬP NHẬT..." : "CẬP NHẬT"}
          </button>
        </footer>
      </form>
    </ModalDialog>
  );
}
export function LeaveReportBoard({
  data,
  canAdjust,
  options,
}: {
  data: LeaveReport;
  canAdjust: boolean;
  options: LeaveReportOptions;
}) {
  const router = useRouter(),
    params = useSearchParams();
  const [context, setContext] = useState<{
      row: LeaveReportRow;
      x: number;
      y: number;
    } | null>(null),
    [confirmRow, setConfirmRow] = useState<LeaveReportRow | null>(null),
    [editing, setEditing] = useState<LeaveReportRow | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const menu = useRef<HTMLDivElement>(null);
  const exporting = useServerExport();
  useEffect(() => {
    if (!context) return;
    const outside = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) setContext(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContext(null);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", esc);
    };
  }, [context]);
  const href = (changes: Record<string, string | null>) => {
    const p = new URLSearchParams(params.toString());
    Object.entries(changes).forEach(([k, v]) =>
      v === null ? p.delete(k) : p.set(k, v),
    );
    return `${PATH}?${p}` as Route;
  };
  const go = (changes: Record<string, string | null>) =>
    router.push(href(changes), { scroll: false });
  const sort = (column: string) =>
    go({
      sort: column,
      order:
        params.get("sort") === column && params.get("order") !== "desc"
          ? "desc"
          : "asc",
      page: null,
    });
  const groups = [
    { key: "total", title: "Tổng phép" },
    { key: "carryover", title: "Phép lũy kế" },
    { key: "seniority", title: "Phép thâm niên" },
    { key: "annual", title: "Phép năm" },
  ] as const;
  const first = (data.page - 1) * data.limit;
  const end = data.month
    ? new Date(Date.UTC(data.year, data.month, 0)).getUTCDate()
    : 0;
  const heading = data.month
    ? `Bảng phép từ 01/${String(data.month).padStart(2, "0")}/${data.year} đến ${end}/${String(data.month).padStart(2, "0")}/${data.year}`
    : `Bảng phép năm ${data.year}`;
  const mayEdit = (row: LeaveReportRow) => canAdjust && data.adjustableIds?.includes(row.employee.id);
  const openContext = (row: LeaveReportRow, x: number, y: number) => {
    if (mayEdit(row))
      setContext({
        row,
        x: Math.max(8, Math.min(x, window.innerWidth - 260)),
        y: Math.max(8, Math.min(y, window.innerHeight - 110)),
      });
  };
  const exportRows = () =>
    void exporting.run(
      "leave-report",
      Object.fromEntries(
        new URLSearchParams({
          ...Object.fromEntries(params),
          year: String(data.year),
          ...(data.month ? { month: String(data.month) } : {}),
        }),
      ),
    );
  return (
    <main className={styles.page} aria-label="Bảng tổng hợp phép">
      <header className={styles.toolbar}>
        <span>{heading}</span>
        <ToolbarMenu className={styles.toolbarActions}>
          {!data.month && canAdjust ? (
            <details>
              <summary>
                <UploadSimple size={15} />
                Import
              </summary>
              <div>
                <Link href="/user/attendance/leave-balances/import">
                  Import phép
                </Link>
                <Link href="/user/attendance/leave-balances/import-histories">
                  Lịch sử import phép
                </Link>
              </div>
            </details>
          ) : null}
          {data.month ? (
            <LeavePeriodPicker
              year={data.year}
              month={data.month}
              onChange={(year, month) =>
                go({ year: String(year), month: String(month), page: null })
              }
            />
          ) : null}
          <details>
            <summary>
              <Export size={15} />
              Export
            </summary>
            <div>
              <button
                type="button"
                disabled={exporting.running}
                onClick={exportRows}
              >
                {data.month ? 'Xuất Excel' : 'Xuất phép'}
              </button>
            </div>
          </details>
          {!data.month ? (
            <LeavePeriodPicker
              year={data.year}
              onChange={(year) => go({ year: String(year), page: null })}
            />
          ) : null}
          <Link
            href={href({
              month: data.month
                ? null
                : new Intl.DateTimeFormat("en", {
                    timeZone: "Asia/Ho_Chi_Minh",
                    month: "numeric",
                  }).format(new Date()),
              page: null,
            })}
          >
            <List size={15} />
            {data.month ? "Xem theo năm" : "Xem theo tháng"}
          </Link>
          {canAdjust && data.canConfigurePolicy ? (
            <Link href="/user/attendance/settings/leave">
              <GearSix size={15} />
              Cài đặt
            </Link>
          ) : null}
        </ToolbarMenu>
      </header>
      <div className={styles.mobileSearch}>
        <LeaveReportSearch options={options} />
      </div>
      <div className={styles.pager}>
        <span>
          Hiển thị {data.total ? first + 1 : 0} -{" "}
          {Math.min(first + data.items.length, data.total)} / {data.total} bản
          ghi
        </span>
        {data.pageCount > 1 && <>
        <label>
          Trang:{" "}
          <select
            aria-label="Trang bảng phép"
            value={Math.min(data.page, data.pageCount)}
            onChange={(e) => go({ page: e.target.value })}
          >
            {Array.from({ length: data.pageCount }, (_, i) => (
              <option key={i} value={i + 1}>
                {String(i + 1).padStart(2, "0")}
              </option>
            ))}
          </select>{" "}
          / {String(data.pageCount).padStart(2, "0")}
        </label>
        <button
          className="icon-button"
          type="button"
          aria-label="Trang trước"
          disabled={data.page <= 1}
          onClick={() => go({ page: String(data.page - 1) })}
        >
          <CaretLeft size={16} />
        </button>
        <button
          className="icon-button"
          type="button"
          aria-label="Trang sau"
          disabled={data.page >= data.pageCount}
          onClick={() => go({ page: String(data.page + 1) })}
        >
          <CaretRight size={16} />
        </button>
        </>}
      </div>
      <ExportStatus state={exporting.state} onDismiss={exporting.dismiss} />
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      ) : null}
      <div className={styles.tableMat}>
        <div
          className={styles.tableScroll}
          tabIndex={0}
          aria-label="Bảng phép có thể cuộn"
        >
          <StaffReportTable className={styles.table} data-period={data.month ? "month" : "year"}>
            <colgroup>
              <col className={styles.ordinal} />
              <col className={styles.code} />
              <col className={styles.name} />
              <col className={styles.department} />
              <col className={styles.remaining} />
              {Array.from({ length: 17 }, (_, i) => (
                <col
                  key={i}
                  className={i === 4 ? styles.advance : styles.metric}
                />
              ))}
            </colgroup>
            <thead>
              <tr>
                <th rowSpan={2}>STT</th>
                <th rowSpan={2}>
                  <button onClick={() => sort("code")}>Mã NS</button>
                </th>
                <th rowSpan={2}>
                  <button onClick={() => sort("fullName")}>Họ và tên</button>
                </th>
                <th rowSpan={2}>
                  <button onClick={() => sort("department")}>Phòng ban</button>
                </th>
                <th rowSpan={2}>
                  <button onClick={() => sort("remaining")}>
                    Tổng tồn{" "}
                    <span
                      className={styles.info}
                      title="Tồn cuối của tổng phép cộng phép ứng"
                    >
                      ⓘ
                    </span>
                  </button>
                </th>
                {groups.map((g, i) => (
                  <Fragment key={g.key}>
                    <th colSpan={4}>
                      {g.title}{" "}
                      <span
                        className={styles.info}
                        title={`${g.title}: số phép, đã sử dụng, hết hạn và tồn cuối`}
                      >
                        ⓘ
                      </span>
                    </th>
                    {i === 0 ? (
                      <th rowSpan={2}>
                        <button onClick={() => sort("advance")}>
                          Phép ứng
                        </button>
                      </th>
                    ) : null}
                  </Fragment>
                ))}
              </tr>
              <tr>
                {groups.flatMap((g) =>
                  ["total", "used", "expired", "closing"].map((metric, i) => (
                    <th key={`${g.key}.${metric}`}>
                      <button onClick={() => sort(`${g.key}.${metric}`)}>
                        {
                          [
                            data.month
                              ? "Tồn đầu"
                              : g.key === "seniority"
                                ? "Hiện tại"
                                : "Tổng",
                            "Sử dụng",
                            "Hết hạn",
                            "Tồn cuối",
                          ][i]
                        }
                      </button>
                    </th>
                  )),
                )}
              </tr>
            </thead>
            <tbody>
              {data.items.map((row, i) => (
                <tr
                  key={row.employee.id}
                  tabIndex={0}
                  onContextMenu={(e) => {
                    if (mayEdit(row)) {
                      e.preventDefault();
                      openContext(row, e.clientX, e.clientY);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (!mayEdit(row)) return;
                    if (
                      e.key === "ContextMenu" ||
                      (e.shiftKey && e.key === "F10")
                    ) {
                      e.preventDefault();
                      const r = e.currentTarget.getBoundingClientRect();
                      openContext(row, r.left + 180, r.top + 20);
                    }
                  }}
                >
                  <td>{first + i + 1}</td>
                  <td><Link prefetch={false} className={styles.personLink} href={`/user/attendance/leave-balances/${row.employee.id}`}>{row.employee.code}</Link></td>
                  <td><Link prefetch={false} className={styles.personLink} href={`/user/attendance/leave-balances/${row.employee.id}`}>{row.employee.fullName}</Link></td>
                  <td>{row.employee.department.name}</td>
                  <td className={styles.remainingCell}>
                    {number(row.remaining)}
                  </td>
                  {groups.map((g, gi) => (
                    <Fragment key={g.key}>
                      {["total", "used", "expired", "closing"].map((metric) => (
                        <td
                          key={metric}
                          className={`${styles[g.key]} ${metric === "used" && row[g.key].used > 0 ? styles.used : ""}`}
                        >
                          {number(row[g.key][metric as keyof typeof row.total])}
                        </td>
                      ))}
                      {gi === 0 ? <td>{number(row.advance)}</td> : null}
                    </Fragment>
                  ))}
                </tr>
              ))}
              {!data.items.length ? (
                <tr>
                  <td colSpan={22} className={styles.empty}>
                    Không có dữ liệu phù hợp.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </StaffReportTable>
        </div>
      </div>
      {context ? (
        <div
          ref={menu}
          className={styles.context}
          style={{ left: context.x, top: context.y }}
          role="menu"
          aria-label={`Thao tác phép ${context.row.employee.fullName}`}
        >
          <button
            role="menuitem"
            type="button"
            disabled={busy}
            onClick={() => {
              setConfirmRow(context.row);
              setContext(null);
            }}
          >
            <Reload size={16} />
            {data.month ? "Tính toán lại phép" : "Tính toán lại phép năm"}
          </button>
          <button
            role="menuitem"
            type="button"
            onClick={() => {
              setEditing(context.row);
              setContext(null);
            }}
          >
            <PencilSimple size={16} />
            Sửa phép trực tiếp
          </button>
        </div>
      ) : null}
      {confirmRow ? (
        <RecalculationPrompt
          monthly={!!data.month}
          onCancel={() => setConfirmRow(null)}
          onConfirm={async () => {
            const id = confirmRow.employee.id;
            setConfirmRow(null);
            setBusy(true);
            setError("");
            try {
              const r = await recalculateLeaveAction(id, data.year, data.month);
              if (!r.ok) setError(r.error);
              else {
                setNotice("Đã tính toán lại phép.");
                router.refresh();
              }
            } finally {
              setBusy(false);
            }
          }}
        />
      ) : null}
      {editing ? (
        <LeaveEditDialog
          row={editing}
          year={data.year}
          onClose={() => setEditing(null)}
          onDone={() => {
            setEditing(null);
            setNotice("Đã cập nhật phép.");
            router.refresh();
          }}
        />
      ) : null}
    </main>
  );
}

function RecalculationPrompt({
  monthly,
  onCancel,
  onConfirm,
}: {
  monthly: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <ModalDialog
      ref={ref}
      title="Xác nhận"
      className={styles.recalcDialog}
      onCancel={onCancel}
      onCloseRequest={onCancel}
    >
      <div className={styles.recalcBody}>
        {monthly ? "Tác vụ này sẽ tính toán lại phép từ tháng cần tính đến tháng hiện tại" : "Tác vụ này sẽ tính toán lại phép từ năm cần tính đến năm hiện tại."}
        <br />
        Bạn có chắc chắn thực hiện tác vụ này?
      </div>
      <footer className={styles.editFooter}>
        <button className="primary-button" type="button" onClick={onConfirm}>
          Đồng ý
        </button>
        <button className="secondary-button" type="button" onClick={onCancel}>
          Hủy bỏ
        </button>
      </footer>
    </ModalDialog>
  );
}
