"use client";
// AT-39: attendance reports (1Office "Báo cáo chấm công") — list, report view, viewers dialog and export.
import { ViewerInput } from "./attendance-template-viewers";
import { formatAttendanceSheet, formatOvertimeTotals, requestReportValue } from "@/lib/attendance-sheet-format";
import Link from "next/link";
import type { Route } from "next";
import { useMemo, useEffect, useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ChartLineSquare, Export, User, FunnelSimple, GearSix, Plus, X } from "@/lib/icons";
import { ModalDialog } from "@/components/ui/primitives";
import { TemplatePicker } from "./template-picker";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import { MachinePreferences } from "./machine-tools";
import { FormCheckbox, FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { useAttendanceToolsMenu } from "./attendance-tools-menu";
import { getAttendanceReport, saveAttendanceReportViewers } from "@/lib/attendance-report-actions";
import {
  MONTHLY_REPORTS, REPORTS_WITH_BOARD,
  type AttendanceReportCatalog, type AttendanceReportCell, type AttendanceReportColumn, type AttendanceReportData, type AttendanceReportPerson
} from "@/lib/attendance-report-types";
import { canExpandReport, checkReportPage, displayBatch, remainingReportRows, reportWorkbookName, reportPeriod, reportGrid, scrollingReports, punctualityCell, punctualityWidths } from "@/lib/attendance-report-display";
import css from "./attendance-reports.module.css";
import { BoardTemplateMenu } from "./board-template-menu";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

type CatalogItem = AttendanceReportCatalog["items"][number];

const reportHref = (key: string) => `/user/attendance/reports/${key}` as Route;
const viDate = (value: string) => value ? value.split("-").reverse().join("/") : "";
export function ViewerAvatars({ viewers }: { viewers: AttendanceReportPerson[] }) {
  if (!viewers.length) return null;
  return <span className={css.avatars}>{viewers.slice(0, 5).map((person) => <span key={person.id} className={css.avatar} title={`${person.code} · ${person.fullName}`}>{person.fullName.trim().split(/\s+/).pop()?.charAt(0).toUpperCase()}</span>)}{viewers.length > 5 ? <span className={css.avatarMore}>+{viewers.length - 5}</span> : null}</span>;
}

const reportFields = [
  ["title", "Tiêu đề"], ["viewers", "Người xem"], ["order", "Thứ tự"],
  ["object", "Đối tượng"], ["description", "Mô tả"]
].map(([key, label]) => ({ key, label, type: "char" }));
const sortFields = reportFields.filter(field => field.key !== "viewers").sort((a,b) => a.label.localeCompare(b.label, "vi"));
const defaultFields = ["title", "viewers"];
const fieldValue = (item: CatalogItem, key: string) => {
  if (key === "object") return REPORTS_WITH_BOARD.has(item.key) ? "Chấm công" : "Đơn từ";
  if (key === "description") return item.description ?? "";
  return key === "title" ? item.title : "";
};

function subscribeLayout(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener("report-layout", notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener("report-layout", notify);
  };
}

type LayoutField = { key: string; label: string; type: string };

function readLayout(raw: string | null, reportFields: LayoutField[], sortFields: LayoutField[], defaultFields: string[]) {
  const fallback = { columns: defaultFields, sort: "", direction: "asc" };
  if (!raw) return fallback;
  try {
    const saved = JSON.parse(raw);
    if (!Array.isArray(saved?.columns)) return fallback;
    const keys = [...new Set<string>(saved.columns.filter((key: string) => reportFields.some(f => f.key === key)))];
    return {
      columns: keys.length ? keys : defaultFields,
      sort: sortFields.some(f => f.key === saved.sort) ? String(saved.sort) : "",
      direction: saved.direction === "desc" ? "desc" : "asc"
    };
  } catch { return fallback; }
}

// The columns and the order of a report list, kept in this browser for each account.
export function useReportLayout(storage: string, fields: LayoutField[], sortable: LayoutField[], defaults: string[]) {
  const [temporary, setTemporary] = useState<string | null>(null);
  const raw = useSyncExternalStore(subscribeLayout, () => {
    try { return storage ? localStorage.getItem(storage) : null; }
    catch { return null; }
  }, () => null);
  const update = (columns: string[], sort: string, direction: string) => {
    const next = JSON.stringify({ columns, sort, direction });
    if (storage) {
      try {
        localStorage.setItem(storage, next);
        setTemporary(null);
        window.dispatchEvent(new Event("report-layout"));
        return;
      } catch { /* Keep preferences in memory when browser storage is unavailable. */ }
    }
    setTemporary(next);
  };
  return { ...readLayout(temporary ?? raw, fields, sortable, defaults), update };
}

export function AttendanceReportList({ catalog, accountId }: { catalog: AttendanceReportCatalog; accountId?: string }) {
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [menu, setMenu] = useState<{ item: CatalogItem; x: number; y: number } | null>(null);
  const popup = useRef<HTMLButtonElement>(null);
  const { columns, sort, direction, update } = useReportLayout(accountId ? "attendance-report-list:" + accountId : "", reportFields, sortFields, defaultFields);
  useEffect(() => {
    if (!menu) return;
    popup.current?.focus();
    const close = () => setMenu(null);
    const outside = (event: PointerEvent) => { if (!popup.current?.contains(event.target as Node)) close(); };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", close, true);
    };
  }, [menu]);
  const items = [...catalog.items];
  if (sort) items.sort((a,b) => fieldValue(a,sort).localeCompare(fieldValue(b,sort),"vi") * (direction === "asc" ? 1 : -1));
  const count = items.length;
  const change = (key: string) => update(columns, key, sort === key && direction === "asc" ? "desc" : "asc");
  return <section className={css.panel} aria-label="Danh sách báo cáo chấm công">
    <header className={css.listHeader}>
      <MachinePreferences fields={reportFields} sortFields={sortFields} columns={columns} defaults={defaultFields}
        save={next => update(next, sort, direction)} sort={sort} direction={direction} change={change} />
      {count > 0 && <span aria-live="polite">{selected.length ? <>Đã chọn <b>{selected.length}</b> bản ghi</> : <>Hiển thị {count ? `1 - ${count}` : 0} / {count} bản ghi</>}</span>}
      {catalog.canManage && <ToolbarMenu><Link href="/user/attendance/settings/shifts" className={css.toolButton}><GearSix size={14} /> Cài đặt</Link></ToolbarMenu>}
    </header>
    <div className={css.tableWrap}>
      {count > 0 && <table className={css.catalog}>
        <thead><tr>
          <th className={css.checkCell}><FormCheckbox label="" aria-label="Chọn tất cả" disabled={!count} checked={count > 0 && selected.length === count}
            onChange={e => setSelected(e.target.checked ? items.map(i => i.key) : [])}/></th>
          {columns.map(key => {
            const label = reportFields.find(f => f.key === key)?.label;
            return <th key={key} data-field={key} aria-sort={sort === key ? direction === "asc" ? "ascending" : "descending" : undefined}>
              {key === "viewers" ? label : <button type="button" onClick={() => change(key)}>{label} {sort === key && (direction === "asc" ? "↑" : "↓")}</button>}
            </th>;
          })}
        </tr></thead>
        <tbody>{items.map(item => <tr key={item.key} aria-selected={selected.includes(item.key)}
          onContextMenu={event => {
            if (!catalog.canManage || !item.configurable) return;
            event.preventDefault();
            setMenu({item, x: Math.max(0, Math.min(event.clientX, innerWidth - 246)), y: Math.max(0, Math.min(event.clientY, innerHeight - 86))});
          }}>
          <td className={css.checkCell}><FormCheckbox label="" aria-label={`Chọn ${item.title}`} checked={selected.includes(item.key)}
            onChange={e => setSelected(e.target.checked ? [...selected,item.key] : selected.filter(k => k !== item.key))}/></td>
          {columns.map(key => <td key={key} data-field={key}>
            {key === "title" ? <><Link className={css.reportLink} href={reportHref(item.key)}>{item.title}</Link>{item.description && <em className={css.description}>{item.description}</em>}</>
              : key === "viewers" ? catalog.canManage && item.configurable
                ? <button type="button" className={css.viewerButton} aria-label={`Người xem ${item.title}`} onClick={() => setEditing(item)}><ViewerAvatars viewers={item.viewers} /></button>
                : <ViewerAvatars viewers={item.viewers} />
              : fieldValue(item,key) || "--"}
          </td>)}
        </tr>)}</tbody>
      </table>}
      {!count && <p className={css.empty}><ChartLineSquare size={28}/>Không tìm thấy kết quả nào</p>}
    </div>
    {menu && <button ref={popup} type="button" className={css.context} style={{left:menu.x,top:menu.y}}
      onKeyDown={e => { if (e.key === "Escape") setMenu(null); }} onBlur={() => setMenu(null)}
      onClick={() => { setEditing(menu.item); setMenu(null); }}><User size={16}/> Cập nhật người xem báo cáo</button>}
    {editing && <AttendanceReportViewersDialog item={editing} people={catalog.people} onClose={() => setEditing(null)} />}
  </section>;
}

export function AttendanceReportViewersDialog({ item, people, onClose, save = saveAttendanceReportViewers,
  emptyHint = "Khi bỏ hết người xem, chỉ người quản lý báo cáo và người có quyền xem chấm công toàn công ty mới mở được báo cáo." }: {
  item: Pick<CatalogItem, "key" | "title" | "viewers">; people: AttendanceReportPerson[]; onClose: () => void;
  save?: (key: string, ids: string[]) => Promise<{ ok: true } | { ok: false; error: string }>; emptyHint?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [rows, setRows] = useState<string[][]>([item.viewers.map(viewer=>viewer.id)]);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => { dialog.current?.showModal(); }, []);
  // Trial allows multiple people in each row. The observed role is fixed to all.
  const ids = new Set(rows.flat());
  const known = new Map([...item.viewers, ...people].map((person) => [person.id, person]));
  // Composite entries are generated by ViewerInput from their current base groups.
  for (const id of known.keys()) {
    if (!ids.has(id) && /^@(supervisor|departmentPosition|positionAt|positionRelative|jobTitleRelative):/.test(id)) known.delete(id);
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ids.size > 200) { setError("Chọn tối đa 200 người xem báo cáo."); return; }
    start(async () => {
      const result = await save(item.key, [...ids]);
      if (!result.ok) { setError(result.error); return; }
      onClose();
      router.refresh();
    });
  };
  return <ModalDialog ref={dialog} className={css.dialog} title="Cập nhật người xem báo cáo" onCloseRequest={onClose} onCancel={onClose}>
    <form className={css.dialogBody} onSubmit={submit}>
      <label className={css.field}><span>Tên báo cáo</span><input readOnly value={item.title} /></label>
      <div className={css.viewerHead}><span>Người xem báo cáo</span><span>Quyền xem</span></div>
      {rows.map((value, index) => <div className={css.viewerRow} key={index}>
        <ViewerInput label={`Người xem báo cáo dòng ${index+1}`} selected="" multiple={value} disabled={pending} chosen={ids}
          options={[...known.values()].map(person => person.id.startsWith("@")
            ? {id:person.id,name:person.fullName,category:person.code}
            : {id:person.id,name:person.fullName,category:"Nhân sự",code:person.code})}
          choose={key=>setRows(current=>current.map((row,i)=>i!==index ? row :
            !key ? [] : row.includes(key) ? row.filter(id=>id!==key) : [...row,key]))} />
        <input disabled aria-label={`Quyền xem dòng ${index + 1}`} value="Tất cả" />
        <button type="button" className={css.removeRow} aria-label={`Bỏ người xem dòng ${index + 1}`} onClick={() => setRows(rows.length > 1 ? rows.filter((_, i) => i !== index) : [[]])}><X size={14} /></button>
      </div>)}
      <button type="button" className={css.addRow} aria-label="Thêm người xem" onClick={() => setRows([...rows, []])}><Plus size={14} /></button>
      {item.viewers.length > 0 && !ids.size && <p className={css.hint}>{emptyHint}</p>}
      {error ? <p className={css.error} role="alert">{error}</p> : null}
      <footer className={css.dialogFooter}><button type="button" className={css.cancel} disabled={pending} onClick={onClose}>HỦY BỎ</button><button type="submit" className={css.submit} disabled={pending}>{pending ? "ĐANG LƯU..." : "CẬP NHẬT"}</button></footer>
    </form>
  </ModalDialog>;
}

export function headerRows<T extends { label: string; group?: string }>(columns: T[]) {
  const grouped = columns.some((column) => column.group);
  const top: Array<{ label: string; span: number; column?: T }> = [];
  for (const column of columns) {
    const last = top[top.length - 1];
    if (column.group && last && !last.column && last.label === column.group) last.span += 1;
    else top.push(column.group ? { label: column.group, span: 1 } : { label: column.label, span: 1, column });
  }
  return { grouped, top, bottom: columns.filter((column) => column.group) };
}

const overtimeCaptions: Record<string, string> = {
  scheduled: "Tổng số \n giờ làm \n theo quy định \n(theo tháng)",
  dayOff: "Số giờ làm thêm \n ngày nghỉ tuần",
  holiday: "Số giờ làm thêm \n ngày nghỉ lễ",
  weekday: "Số giờ làm thêm \n ngày nghỉ thường",
  leave: "Số giờ làm thêm \n (nghỉ bù)",
  worked: "Tổng số giờ \nlàm việc \ntrong tháng",
  overtime: "Tổng số giờ \nlàm thêm \ntrong tháng"
};

const cellText = (value: AttendanceReportCell) => value === null || value === undefined || value === "" ? "--" : typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? viDate(value) : String(value);

// Trial daily reports store nonzero fines as formatted text in Sheet1.
// Keep the amount numeric for calculations and format only at presentation.
const dailyFineFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 20 });
function displayReportValue(key: string, value: AttendanceReportCell) {
  return ["fine", "lateFine", "earlyFine"].includes(key) && typeof value === "number" && value !== 0
    ? dailyFineFormat.format(value)
    : value;
}

export function AttendanceReportView({ data, item, canManage, people, templates, templatePages, templateId, query }: {
  data: AttendanceReportData; item: CatalogItem; canManage: boolean; people: AttendanceReportPerson[];
  templatePages: number | null;
  templates: Array<{ id: string; name: string }>; templateId: string; query: { positionId?: string; from?: string; to?: string; workStatus?: "yes" | "no"; departmentIds: string; viewBy?:"month"|"quarter"|"year"; q: string };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [viewersOpen, setViewersOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const { ref: filterRef } = useAttendanceToolsMenu();
  const monthly = MONTHLY_REPORTS.has(data.key);
  const widths = punctualityWidths[data.key];
  const actual = data.key === "overtime-actual";
  const presetDates = actual || data.key === "department-hours";
  const [from, setFrom] = useState(query.from ?? (presetDates ? data.from : ""));
  const [to, setTo] = useState(query.to ?? (presetDates ? data.to : ""));
  const [status, setStatus] = useState<string>(query.workStatus ?? "all");
  const [month, setMonth] = useState(data.month);
  const [monthText, setMonthText] = useState(() => data.month.split("-").reverse().join("/"));
  const departmentOptions = useMemo(() => data.departments.map(d => ({value:d.id, label:d.name})), [data.departments]);
  const [viewBy,setViewBy]=useState(query.viewBy??"month");
  const [departmentIds,setDepartmentIds]=useState(query.departmentIds.split(",").filter(Boolean));
  const [q, setQ] = useState(query.q);
  const period = reportPeriod(data.month, data.from, data.to, query.viewBy);
  const current = { from: data.from, to: data.to, month: data.month, templateId };
  const reportUrl = (next: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...current, ...query, ...next })) if (value) params.set(key, String(value));
    if (monthly) { params.delete("from"); params.delete("to"); } else params.delete("month");
    return (params.size ? `${pathname}?${params}` : pathname) as Route;
  };
  const go = (next: Record<string, string | number | undefined>) => router.push(reportUrl(next));
  const cellContent = (row: AttendanceReportData["rows"][number], column: AttendanceReportColumn) => {
    const value = row.cells[column.key];
    if (data.key === "work-time" && column.key === "department" && !value) return "";
    const special = punctualityCell(data.key, column.key, value);
    if (special !== undefined) return special === "--" ? <span className={css.muted}>{special}</span> : special;
    if (monthly && column.group && value === 0) return "--";
    const text = cellText(displayReportValue(column.key, value));
    if (!value) return text;
    let href: Route | undefined;
    if (column.key === "fullName" && row.employeeId) {
      href = `/user?customMenu=employee-profile&employeeId=${encodeURIComponent(row.employeeId)}` as Route;
    } else if (column.key === "department" && row.departmentId) {
      href = reportUrl({ departmentIds: row.departmentId });
    } else if (column.key === "position" && row.positionId) {
      href = reportUrl({ positionId: row.positionId });
    }
    return href ? <Link href={href} prefetch={false} className={css.reportLink}>{text}</Link> : text;
  };
  const applyFilter = (event: FormEvent) => {
    event.preventDefault();
    if (!monthly && from && to && from > to) { setError("Từ ngày phải trước hoặc bằng Đến ngày."); return; }
    setError("");
    if (filterRef.current) filterRef.current.open = false;
    // Reapplying the form clears the position selected directly in the table.
    go({ positionId: undefined,from,to,month,workStatus:actual && status !== "all" ? status : undefined,viewBy:monthly?viewBy:undefined,departmentIds:departmentIds.join(","),q,page:undefined });
  };
  const scrolling = data.page === 1 && scrollingReports.has(data.key);
  const [extra, setExtra] = useState<AttendanceReportData["rows"]>([]);
  const [visible, setVisible] = useState(displayBatch);
  const [loading, setLoading] = useState(false);
  const fetching = useRef(false);
  const loaded = useMemo(() => data.rows.concat(extra), [data.rows, extra]);
  const grid = useMemo(() => reportGrid(data.key, data.columns, loaded, (data.page - 1) * data.limit, loaded.length === data.total), [data, loaded]);
  const shown = scrolling ? grid.rows.slice(0, visible) : grid.rows;
  const complete = loaded.length === data.total;
  const hasMore = scrolling && (!complete || shown.length < grid.rows.length);
  const displayTotal = data.total + grid.rows.length - loaded.length;
  const loadMore = async () => {
    if (fetching.current || !hasMore) return;
    if (visible < grid.rows.length) { setVisible(n => n + displayBatch); return; }
    fetching.current = true;
    setLoading(true);
    setError("");
    try {
      const page = 1 + loaded.length / data.limit;
      const result = await getAttendanceReport(data.key, { ...query, ...current, limit: data.limit, page });
      if (!result.ok) throw new Error(result.error);
      checkReportPage(data, loaded, result.data);
      setExtra(rows => rows.concat(result.data.rows));
      setVisible(n => n + displayBatch);
    } catch (e) { setError(e instanceof Error ? e.message : "Không tải được báo cáo."); }
    finally { setLoading(false); fetching.current = false; }
  };
  const showAll = async () => {
    if (fetching.current || !hasMore) return;
    if (complete) { setVisible(grid.rows.length); return; }
    fetching.current = true;
    setLoading(true);
    setError("");
    try {
      const rest = await remainingReportRows(data, loaded, async page => {
        const result = await getAttendanceReport(data.key, { ...query, ...current, limit: data.limit, page });
        if (!result.ok) throw new Error(result.error);
        return result.data;
      });
      setExtra(rows => rows.concat(rest));
      setVisible(Infinity);
    } catch (e) { setError(e instanceof Error ? e.message : "Không tải được báo cáo."); }
    finally { setLoading(false); fetching.current = false; }
  };
  const exportExcel = async () => {
    setExporting(true); setError("");
    try {
      const filters = { ...query, ...current, limit: 200 };
      const rows: AttendanceReportData["rows"] = [];
      let pageCount = 1;
      for (let page = 1; page <= pageCount; page += 1) {
        const result = await getAttendanceReport(data.key, { ...filters, page });
        if (!result.ok) throw new Error(result.error);
        if (scrollingReports.has(data.key)) checkReportPage(data, rows, result.data);
        rows.push(...result.data.rows);
        if (result.data.pageCount > 100) throw new Error("Báo cáo vượt 20.000 dòng. Vui lòng thu hẹp bộ lọc trước khi xuất.");
        pageCount = result.data.pageCount;
      }
      const ExcelJS = await import("exceljs");
      const workbook = new ExcelJS.Workbook();
      const workTime = data.key === "work-time";
      const dailyRequest = ["leave", "absence", "overtime", "overtime-actual"].includes(data.key);
      const sheet = workbook.addWorksheet("Sheet1");
      const header = 1;
      const output = reportGrid(data.key, data.columns, rows);
      const { grouped } = headerRows(output.columns);
      if (grouped) {
        sheet.addRow(output.columns.map(c=>c.group??c.label));
        sheet.addRow(output.columns.map(c => c.group ? (monthly && overtimeCaptions[c.key.split(":").pop()!]) || c.label : null));
        let i=1;
        for(const h of headerRows(output.columns).top){
          if(h.column)sheet.mergeCells(header,i,header+1,i);
          else if(h.span>1)sheet.mergeCells(header,i,header,i+h.span-1);
          i+=h.span;
        }
      } else sheet.addRow(output.columns.map(c=>c.label));
      for (const row of output.rows) {
        const line = sheet.addRow(output.columns.map((column) => {
          const value = displayReportValue(column.key, row.cells[column.key]);
          if (typeof value === "number") return value;
          if (value) return cellText(value);
          if (dailyRequest) return requestReportValue(column.key, null);
          // Trial summary exports absent incidents as zeros. A recorded
          // incident without a known fine must remain blank.
          if (data.key === "summary") {
            if (["late", "lateCount", "early", "earlyCount"].includes(column.key)) return 0;
            if (column.key === "earlyFine" && !row.cells.earlyCount) return 0;
            if (column.key === "lateFine" && !row.cells.lateCount) return 0;
          }
          return (monthly && column.group) || (workTime && !["fullName","department"].includes(column.key)) ? 0 : null;
        }));
        if (row.group) line.font = { bold: true, color: { argb: "FFFF0000" } };
      }
      if (dailyRequest || widths) formatAttendanceSheet(sheet, grouped ? 2 : 1);
      else if (monthly || workTime || data.key === "department-hours") formatOvertimeTotals(sheet, grouped ? 2 : 1);
      else sheet.columns.forEach((column, index) => { column.width = index < 3 ? 26 : 16; });
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = reportWorkbookName(data, query.viewBy); anchor.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError(e instanceof Error ? e.message : "Không xuất được báo cáo."); }
    finally { setExporting(false); }
  };
  const header = headerRows(grid.columns);
  const start = data.total ? (data.page - 1) * data.limit + 1 : 0;
  const end = Math.min(data.total, data.page * data.limit);
  return <section className={css.panel} data-report={data.key} aria-label={data.heading + " " + period}>
    <header className={css.reportHeader}>
      <div className={css.toolbar}>
        {REPORTS_WITH_BOARD.has(data.key) ? <BoardTemplateMenu
          className={css.menu} summaryClassName={css.toolButton} icon={<ChartLineSquare size={14}/>}
          options={templates} pageCount={templatePages} selected={templateId}
          onSelect={id=>go({templateId:id || undefined,page:undefined})}/> : null}
        <details className={css.menu} ref={filterRef}>
          <summary className={css.toolButton}><FunnelSimple size={14} /> Bộ lọc</summary>
          <form className={monthly ? `${css.filter} ${css.periodFilter}` : `${css.filter} ${css.dayFilter}`} onSubmit={applyFilter}>
            {monthly ? <>
              <div className={css.filterTitle}>Bộ lọc</div>
              <div className={css.periodModes}><span>Xem theo</span>
              {(["year","quarter","month"] as const).map((value,i)=><label key={value}><input type="radio" name="view_by" value={value} checked={viewBy===value} onChange={()=>{
                if (value === "month") {
                  const valid = /^(20[0-9]{2}|2100)-(0[1-9]|1[0-2])$/.test(month) ? month : data.month;
                  setMonth(valid);
                  setMonthText(valid.split("-").reverse().join("/"));
                }
                setViewBy(value);
              }}/>{["Năm","Quý","Tháng"][i]}</label>)}</div>
              {viewBy==="month"?<FormMonthPicker label="Tháng" currentYear={Number(data.month.slice(0,4))} value={monthText}
                onChange={text=>{
                  setMonthText(text);
                  if (/^(0[1-9]|1[0-2])\/(20[0-9]{2}|2100)$/.test(text)) setMonth(text.split("/").reverse().join("-"));
                }}/>:
              <div className={css.periodInputs}>
                {viewBy==="quarter"&&<div className={css.field}><span>Quý</span><FormSelect floating ariaLabel="Quý" menuLabel="Quý" placeholder="Chọn quý" value={String(Math.ceil(Number(month.slice(5))/3))} options={[1,2,3,4].map(n=>({label:"Quý "+n,value:String(n)}))} onValueChange={v=>setMonth(month.slice(0,4)+"-"+String(Number(v)*3).padStart(2,"0"))}/></div>}
                <label className={css.field}><span>Năm</span><input type="number" min="2000" max="2100" required value={month.split("-")[0]} onChange={e=>setMonth(e.target.value+"-"+(month.split("-")[1]||data.month.slice(5)))}/></label>
              </div>}
            </> : <>
              <div className={css.periodInputs}>
                <div className={css.field}>{from && <span>Từ ngày</span>}<FormDatePicker floating ariaLabel="Từ ngày" placeholder="Từ ngày" value={from} onValueChange={setFrom} /></div>
                <div className={css.field}>{to && <span>Đến ngày</span>}<FormDatePicker floating ariaLabel="Đến ngày" placeholder="Đến ngày" value={to} onValueChange={setTo} /></div>
              </div>
            </>}
            <div className={css.field}><span>Phòng ban</span><TemplatePicker multiple label="Phòng ban" placeholder="Chọn phòng ban" options={departmentOptions} value={departmentIds} onChange={setDepartmentIds}/></div>
            {actual && <div className={css.field}><span>Trạng thái làm thêm</span>
              <FormSelect floating creatable registeredOnly ariaLabel="Trạng thái làm thêm" menuLabel="Trạng thái làm thêm" placeholder="Tất cả"
                options={[{label:"Tất cả",value:"all"},{label:"Có",value:"yes"},{label:"Không",value:"no"}]}
                value={status} onValueChange={setStatus}/>
            </div>}
            <label className={css.field}>{(q || monthly) && <span>Từ khóa</span>}<input aria-label="Từ khóa" type="search" value={q} maxLength={100} placeholder={monthly ? "Tìm kiếm theo mã, tên" : "Từ khóa"} onChange={(event) => setQ(event.target.value)} /></label>
            <div className={css.reportActions}><button type="submit" className={css.submit}>CẬP NHẬT</button>
            {monthly&&<button className={css.cancel} type="button" onClick={()=>{setMonth(data.month);setMonthText(data.month.split("-").reverse().join("/"));setViewBy(query.viewBy??"month");setDepartmentIds(query.departmentIds.split(",").filter(Boolean));setQ(query.q);if(filterRef.current)filterRef.current.open=false}}>HỦY BỎ</button>}</div>
          </form>
        </details>
        <button type="button" className={css.toolButton} disabled={exporting} onClick={exportExcel}><Export size={14} /> {exporting ? "Đang xuất..." : "Export"}</button>
        {canManage && item.configurable ? <button type="button" className={css.toolButton} onClick={() => setViewersOpen(true)}><User size={14} /> Người xem</button> : null}
      </div>
    </header>
    {error ? <p className={css.error} role="alert">{error}</p> : null}
    {data.key === "overtime" && data.from.slice(0, 4) !== data.to.slice(0, 4) && (
      <div className={css.progress} role="status">
        Báo cáo đơn và file Excel chỉ gồm năm {data.to.slice(0, 4)}. Chọn ngày kết thúc của năm trước để xem các đơn năm đó.
      </div>
    )}
    {scrolling && (grid.rows.length > displayBatch || !complete) ? <div className={css.progress} role="status">
      {hasMore ? <>
        <span>Đang hiện {shown.length}/{displayTotal} dòng, kéo xuống để tải thêm</span>
        {canExpandReport(displayTotal) && <button type="button" disabled={loading} onClick={showAll}>Hiện tất cả</button>}
        {loading ? <span>Đang tải...</span> : null}
        {error && !complete ? <button type="button" onClick={loadMore}>Thử lại</button> : null}
      </> : <span>Đã hiện đủ {shown.length} dòng</span>}
    </div> : null}
    <div className={scrolling ? css.scrollingTable : css.tableWrap} onScroll={scrolling ? event => {
      const el = event.currentTarget;
      if (el.scrollTop > 0 && el.scrollHeight - el.scrollTop - el.clientHeight < 48) void loadMore();
    } : undefined}>
      {shown.length ? <table className={css.table} data-punctuality={widths ? "" : undefined}>
        {widths && <colgroup>{grid.columns.map((column, i) =>
          <col key={column.key} style={widths[i] ? { width: widths[i] + "%" } : undefined} />
        )}</colgroup>}
        <thead>
          <tr>{header.top.map((cell, index) => cell.column
            ? <th key={cell.column.key} rowSpan={header.grouped ? 2 : 1} className={cell.column.align ? css[cell.column.align] : undefined}>{cell.label}</th>
            : <th key={`${cell.label}-${index}`} colSpan={cell.span} className={css.center}>{cell.label}</th>)}</tr>
          {header.grouped ? <tr>{header.bottom.map((column) => <th key={column.key} className={column.align ? css[column.align] : undefined}>{(monthly && overtimeCaptions[column.key.split(":").pop()!]?.replace(/ *\n */g, "\n")) || column.label}</th>)}</tr> : null}
        </thead>
        <tbody>{shown.map(row => <tr key={row.id} className={row.group ? css.groupRow : undefined}>
          {grid.columns.map((column) => <td key={column.key} data-status={actual && column.key === "status" ? String(row.cells.status) : undefined} className={[column.align ? css[column.align] : "", data.key === "department-hours" && column.key === "department" ? css.departmentCell : ""].join(" ")}>{cellContent(row, column)}</td>)}
        </tr>)}</tbody>
      </table> : <p className={css.empty}><ChartLineSquare size={28}/>Không tìm thấy kết quả nào</p>}
    </div>
    {!scrolling && data.pageCount > 1 ? <footer className={css.pager}>
      <span>Hiển thị {start}-{end}/{data.total} bản ghi</span>
      {data.pageCount > 1 ? <span className={css.pages}>
        <button type="button" disabled={data.page <= 1} onClick={() => go({ page: data.page - 1 })}>‹</button>
        <span>{data.page}/{data.pageCount}</span>
        <button type="button" disabled={data.page >= data.pageCount} onClick={() => go({ page: data.page + 1 })}>›</button>
      </span> : null}
    </footer> : null}
    {viewersOpen ? <AttendanceReportViewersDialog item={item} people={people} onClose={() => setViewersOpen(false)} /> : null}
  </section>;
}
