"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { AttendanceReportViewersDialog, headerRows, useReportLayout, ViewerAvatars } from "@/components/attendance/attendance-reports";
import css from "@/components/attendance/attendance-reports.module.css";
import { MachinePreferences } from "@/components/attendance/machine-tools";
import { TemplatePicker } from "@/components/attendance/template-picker";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import type { AttendanceReportPerson } from "@/lib/attendance-report-types";
import { CaretDown, ChartLineSquare, Export, FunnelSimple, GearSix, User } from "@/lib/icons";
import { payrollConsolidationsPath } from "@/lib/payroll-reporting";
import {
  isPayrollReportKey, payrollReportFields, payrollReportFilterError, payrollReportFilterQuery, payrollReportGroups, payrollReportsPath,
  type PayrollReport, type PayrollReportCatalog, type PayrollReportFilter, type PayrollReportItem
} from "@/lib/payroll-reports";
import { payrollSettingsPath } from "@/lib/payroll-settings";
import { payrollTaxAmount, payrollTaxPath } from "@/lib/payroll-tax";
import { savePayrollReportViewers } from "@/lib/payroll-template-actions";
import styles from "./payroll-reports.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

const emptyHint = "Khi bỏ hết người xem, chỉ người quản lý bảng lương mới mở được báo cáo.";
const listFields = [{ key: "title", label: "Tiêu đề", type: "char" }, { key: "viewers", label: "Người xem", type: "char" }];
const listSorts = listFields.slice(0, 1);
const listDefaults = ["title", "viewers"];
const batch = 20;
const levels = Array.from({ length: 11 }, (_, index) => ({ value: String(index), label: `Cấp ${index}` }));
const statuses = [
  { value: "WAITTING", label: "Chờ nhận việc" }, { value: "WORKING", label: "Đang làm việc" }, { value: "LEAVE", label: "Nghỉ tạm thời" },
  { value: "LEAVING", label: "Nghỉ thai sản" }, { value: "LEAVE_UNPAID", label: "Nghỉ không lương dài hạn" }, { value: "LEAVE_ARMY", label: "Nghỉ đi nghĩa vụ quân sự" },
  { value: "LEAVE_STUDY", label: "Nghỉ đi học" }, { value: "LEAVE_SICK", label: "Nghỉ ốm đau" }, { value: "STOP_WORKING", label: "Nghỉ việc" }
];

export function PayrollReportList({ catalog, accountId }: { catalog: PayrollReportCatalog; accountId: string }) {
  const [editing, setEditing] = useState<PayrollReportItem | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [closed, setClosed] = useState<string[]>([]);
  const { columns, sort, direction, update } = useReportLayout(`payroll-report-list:${accountId}`, listFields, listSorts, listDefaults);
  const { items, canManage } = catalog;
  const change = (key: string) => update(columns, key, sort === key && direction === "asc" ? "desc" : "asc");
  const groups = payrollReportGroups(items).map((group) => ({ ...group,
    rows: sort ? [...group.rows].sort((a, b) => a.title.localeCompare(b.title, "vi") * (direction === "asc" ? 1 : -1)) : group.rows }));
  const toggle = (keys: string[], on: boolean) => setSelected((current) => on ? [...new Set([...current, ...keys])] : current.filter((key) => !keys.includes(key)));

  return <section className={css.panel} aria-label="Danh sách báo cáo">
    <header className={css.listHeader}>
      <MachinePreferences fields={listFields} sortFields={listSorts} columns={columns} defaults={listDefaults}
        save={(next) => update(next, sort, direction)} sort={sort} direction={direction} change={change} />
      {items.length > 0 && <span aria-live="polite">{selected.length ? <>Đã chọn <b>{selected.length}</b> bản ghi</> : <>Hiển thị 1 - {items.length} / {items.length} bản ghi</>}</span>}
      {canManage && <ToolbarMenu>
      <Link href={payrollConsolidationsPath as Route} className={css.toolButton}>Bảng lương tổng hợp</Link>
      <Link href={payrollSettingsPath as Route} className={`${css.toolButton} ${styles.last}`}><GearSix size={14} aria-hidden="true" /> Cài đặt</Link>
      </ToolbarMenu>}
    </header>
    <div className={css.tableWrap}>
      {items.length ? <table className={css.catalog}>
        <thead><tr>
          <th className={css.checkCell}><FormCheckbox label="" aria-label="Chọn tất cả" checked={selected.length === items.length}
            onChange={(event) => toggle(items.map(({ key }) => key), event.target.checked)} /></th>
          {columns.map((key) => <th key={key} data-field={key} aria-sort={sort === key ? direction === "asc" ? "ascending" : "descending" : undefined}>
            {key === "title" ? <button type="button" onClick={() => change(key)}>Tiêu đề {sort === key && (direction === "asc" ? "↑" : "↓")}</button> : "Người xem"}</th>)}
        </tr></thead>
        {groups.map(({ label, rows }) => {
          const keys = rows.map(({ key }) => key), open = !closed.includes(label);
          return <tbody key={label}>
            <tr className={styles.group}>
              <td className={css.checkCell}><FormCheckbox label="" aria-label={`Chọn nhóm ${label}`} checked={keys.every((key) => selected.includes(key))}
                onChange={(event) => toggle(keys, event.target.checked)} /></td>
              <td colSpan={columns.length}><button type="button" aria-expanded={open} onClick={() => setClosed(open ? [...closed, label] : closed.filter((name) => name !== label))}>
                {label} ({rows.length}) <CaretDown size={12} aria-hidden="true" /></button></td>
            </tr>
            {open && rows.map((item) => <tr key={item.key} aria-selected={selected.includes(item.key)}>
              <td className={css.checkCell}><FormCheckbox label="" aria-label={`Chọn ${item.title}`} checked={selected.includes(item.key)}
                onChange={(event) => toggle([item.key], event.target.checked)} /></td>
              {columns.map((key) => <td key={key} data-field={key}>{key === "title"
                ? <Link className={css.reportLink} href={(isPayrollReportKey(item.key) ? `${payrollReportsPath}/${item.key}` : payrollTaxPath) as Route}>{item.title}</Link>
                : canManage && isPayrollReportKey(item.key)
                  ? <button type="button" className={css.viewerButton} aria-label={`Người xem ${item.title}`} onClick={() => setEditing(item)}>{item.viewers.length ? <ViewerAvatars viewers={item.viewers} /> : "--"}</button>
                  : item.viewers.length ? <ViewerAvatars viewers={item.viewers} /> : "--"}</td>)}
            </tr>)}
          </tbody>;
        })}
      </table> : <p className={css.empty}><ChartLineSquare size={28} aria-hidden="true" />Không tìm thấy kết quả nào</p>}
    </div>
    {editing && <AttendanceReportViewersDialog item={editing} people={catalog.people} save={savePayrollReportViewers} emptyHint={emptyHint} onClose={() => setEditing(null)} />}
  </section>;
}

export function PayrollReportView({ report, item, people, filter: initial }: {
  report: PayrollReport; item?: PayrollReportItem; people: AttendanceReportPerson[]; filter: Omit<PayrollReportFilter, "year" | "month">;
}) {
  const router = useRouter();
  const panel = useRef<HTMLDetailsElement>(null);
  const current: PayrollReportFilter = { ...initial, year: report.year, month: `${String(report.month).padStart(2, "0")}/${report.year}` };
  const [filter, setFilter] = useState(current);
  const [error, setError] = useState("");
  const [viewers, setViewers] = useState(false);
  const [visible, setVisible] = useState(batch);
  const [loading, load] = useTransition();
  const [exporting, runExport] = useTransition();
  const { columns } = report;
  const fields = payrollReportFields(report.key);
  const header = headerRows(columns);
  const total = report.rows.length;
  const rows = report.rows.slice(0, visible);
  const change = (patch: Partial<PayrollReportFilter>) => setFilter((value) => ({ ...value, ...patch }));

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      const root = panel.current;
      if (root?.open && !root.contains(event.target as Node)) root.open = false;
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    const problem = payrollReportFilterError(report.key, filter);
    setError(problem);
    if (problem) return;
    if (panel.current) panel.current.open = false;
    load(() => router.push(`${payrollReportsPath}/${report.key}?${payrollReportFilterQuery(report.key, filter)}` as Route));
  }

  function download() {
    setError("");
    runExport(async () => {
      try {
        const response = await fetch(`/api/payroll/reports/${report.key}?${payrollReportFilterQuery(report.key, current)}`);
        if (!response.ok) {
          setError(response.status === 403 ? "Cần quyền xem báo cáo và xác thực bảo mật." : "Không xuất được báo cáo.");
          return;
        }
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement("a");
        link.href = url;
        link.download = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "bao-cao-luong.xlsx";
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch {
        setError("Không xuất được báo cáo.");
      }
    });
  }

  return <section className={css.panel} aria-label={report.heading} aria-busy={loading}>
    <header className={css.reportHeader}>
      <div className={css.toolbar}>
        <details className={css.menu} ref={panel} onToggle={(event) => { if (event.currentTarget.open) { setFilter(current); setError(""); } }}
          onKeyDown={(event) => { if (event.key === "Escape" && panel.current?.open) { panel.current.open = false; panel.current.querySelector("summary")?.focus(); } }}>
          <summary className={css.toolButton}><FunnelSimple size={14} aria-hidden="true" /> Bộ lọc</summary>
          <form className={`${css.filter} ${css.periodFilter}`} onSubmit={submit}>
            <div className={css.filterTitle}>Bộ lọc</div>
            {fields.includes("month") && <FormMonthPicker label="Xem theo tháng" currentYear={Number(report.year)} value={filter.month} onChange={(month) => change({ month })} />}
            {fields.includes("year") && <label className={css.field}><span>Xem theo năm</span><input inputMode="numeric" maxLength={4} value={filter.year} onChange={(event) => change({ year: event.target.value })} /></label>}
            {fields.includes("level") && <div className={css.field}>{filter.level && <span>Cấp hiển thị</span>}<FormSelect floating clearable ariaLabel="Cấp hiển thị" menuLabel="Chọn cấp" placeholder="Cấp hiển thị"
              options={levels} value={filter.level} onValueChange={(level) => change({ level })} /></div>}
            <div className={css.field}><span>Phòng ban</span><TemplatePicker multiple label="Phòng ban" placeholder="Chọn phòng ban"
              options={report.departments.map(({ id, name }) => ({ value: id, label: name }))} value={filter.departments} onChange={(departments) => change({ departments })} /></div>
            {fields.includes("status") && <div className={css.field}><span>Trạng thái</span><FormSelect floating clearable ariaLabel="Trạng thái" menuLabel="Trạng thái" placeholder="Tất cả"
              options={statuses} value={filter.status} onValueChange={(status) => change({ status })} /></div>}
            {fields.includes("keyword") && <div className={css.field}><span>Từ khóa lương</span><FormSelect floating clearable ariaLabel="Từ khóa lương" menuLabel="Từ khóa lương" placeholder="Tất cả"
              options={[...new Set([...report.keywords, ...(filter.keyword ? [filter.keyword] : [])])].map((value) => ({ value, label: value }))} value={filter.keyword} onValueChange={(keyword) => change({ keyword })} /></div>}
            {fields.includes("q") && <label className={css.field}><span>Từ khóa</span><input placeholder="Tìm kiếm theo mã, tên" maxLength={120} value={filter.q} onChange={(event) => change({ q: event.target.value })} /></label>}
            {error && <p role="alert" className={css.error}>{error}</p>}
            <div className={css.reportActions}><button type="submit" className={css.submit}>CẬP NHẬT</button></div>
          </form>
        </details>
        <button type="button" className={css.toolButton} disabled={exporting || !total} onClick={download}><Export size={14} aria-hidden="true" /> {exporting ? "Đang xuất..." : "Export"}</button>
        {report.canManage && item && <button type="button" className={css.toolButton} onClick={() => setViewers(true)}><User size={14} aria-hidden="true" /> Người xem</button>}
      </div>
    </header>
    {error && <p className={css.error} role="alert">{error}</p>}
    {total > rows.length && <div className={css.progress} role="status"><span>Đang hiện {rows.length}/{total} dòng, kéo xuống để tải thêm</span>
      <button type="button" onClick={() => setVisible(total)}>Hiện tất cả</button></div>}
    <div className={css.scrollingTable} onScroll={(event) => {
      const area = event.currentTarget;
      if (rows.length < total && area.scrollTop > 0 && area.scrollHeight - area.scrollTop - area.clientHeight < 48) setVisible(visible + batch);
    }}>
      {total ? <table className={`${css.table} ${styles.table}`}>
        <thead>
          <tr>{header.top.map(({ label, span, column }, index) => column
            ? <th key={column.key} scope="col" rowSpan={header.grouped ? 2 : 1} data-column={column.key}>{label}{column.hint && <abbr className={styles.hint} title={column.hint} tabIndex={0} aria-label={column.hint}>?</abbr>}</th>
            : <th key={`${label}-${index}`} scope="colgroup" colSpan={span} data-column={report.key === "ratio" && !index ? "month" : undefined}>{label}</th>)}</tr>
          {header.grouped && <tr>{header.bottom.map(({ key, label }) => <th key={key} scope="col" data-column={key}>{label}</th>)}</tr>}
        </thead>
        <tbody>{rows.map(({ id, level, cells }) => <tr key={id}>{columns.map(({ key, text, center }) =>
          <td key={key} data-column={key} data-level={key === "department" ? Math.min(level ?? 0, 4) : undefined} data-align={text ? undefined : center ? "center" : "end"}
            style={key === "department" ? { paddingInlineStart: 16 + (level ?? 0) * 16 } : undefined}>{text ? cells[key] || "--" : payrollTaxAmount(cells[key])}</td>)}</tr>)}</tbody>
      </table> : <p className={css.empty}><ChartLineSquare size={28} aria-hidden="true" />Không tìm thấy kết quả nào</p>}
    </div>
    {viewers && item && <AttendanceReportViewersDialog item={item} people={people} save={savePayrollReportViewers} emptyHint={emptyHint} onClose={() => setViewers(false)} />}
  </section>;
}
