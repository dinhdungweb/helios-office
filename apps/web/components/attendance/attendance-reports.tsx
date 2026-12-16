"use client";
// AT-39: attendance reports (1Office "Báo cáo chấm công") — list, report view, viewers dialog and export.
import Link from "next/link";
import type { Route } from "next";
import { useMemo, useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import { CaretDown, Export, Eye, FunnelSimple, GearSix, Plus, X } from "@/lib/icons";
import { ModalDialog } from "@/components/ui/primitives";
import { MultiPick } from "./attendance-tab-form";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { useAttendanceToolsMenu } from "./attendance-tools-menu";
import { getAttendanceReport, saveAttendanceReportViewers } from "@/lib/attendance-report-actions";
import {
  MONTHLY_REPORTS, REPORTS_WITH_BOARD,
  type AttendanceReportCatalog, type AttendanceReportCell, type AttendanceReportColumn, type AttendanceReportData, type AttendanceReportPerson
} from "@/lib/attendance-report-types";
import { checkReportPage, displayBatch, reportGrid, scrollingReports } from "@/lib/attendance-report-display";
import css from "./attendance-reports.module.css";

type CatalogItem = AttendanceReportCatalog["items"][number];

const reportHref = (key: string) => `/user/attendance/reports/${key}` as Route;
const viDate = (value: string) => value ? value.split("-").reverse().join("/") : "";
const monthLabel = (month: string) => `${month.slice(5)}/${month.slice(0, 4)}`;

function ViewerAvatars({ viewers }: { viewers: AttendanceReportPerson[] }) {
  if (!viewers.length) return <span className={css.muted}>--</span>;
  return <span className={css.avatars}>{viewers.slice(0, 5).map((person) => <span key={person.id} className={css.avatar} title={`${person.code} · ${person.fullName}`}>{person.fullName.trim().split(/\s+/).pop()?.charAt(0).toUpperCase()}</span>)}{viewers.length > 5 ? <span className={css.avatarMore}>+{viewers.length - 5}</span> : null}</span>;
}

export function AttendanceReportList({ catalog }: { catalog: AttendanceReportCatalog }) {
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const { ref: settingsRef, onAction: settingsAction } = useAttendanceToolsMenu();
  const count = catalog.items.length;
  return <section className={css.panel} aria-labelledby="attendance-report-list-title">
    <header className={css.listHeader}>
      <div><h1 id="attendance-report-list-title">Danh sách báo cáo chấm công</h1><p>Hiển thị {count ? `1-${count}` : 0}/{count} bản ghi</p></div>
      {catalog.canManage ? <details className={css.menu} ref={settingsRef} onClick={settingsAction}><summary className={css.toolButton} aria-label="Cài đặt"><GearSix size={16} /> Cài đặt</summary><div className={css.menuList}>{catalog.items.filter((item) => item.configurable).map((item) => <button type="button" key={item.key} onClick={() => setEditing(item)}>Người xem: {item.title}</button>)}</div></details> : null}
    </header>
    <div className={css.tableWrap}>
      <table className={css.table}>
        <thead><tr><th className={css.checkCell} aria-label="Chọn"><input type="checkbox" aria-label="Chọn tất cả" /></th><th>Tiêu đề</th><th className={css.viewerCell}>Người xem</th></tr></thead>
        <tbody>{catalog.items.map((item) => <tr key={item.key}>
          <td className={css.checkCell}><input type="checkbox" aria-label={`Chọn ${item.title}`} /></td>
          <td><Link className={css.reportLink} href={reportHref(item.key)}>{item.title}</Link>{item.description ? <em className={css.description}>{item.description}</em> : null}</td>
          <td className={css.viewerCell}>{catalog.canManage && item.configurable ? <button type="button" className={css.viewerButton} aria-label={`Người xem ${item.title}`} onClick={() => setEditing(item)}><ViewerAvatars viewers={item.viewers} /></button> : <ViewerAvatars viewers={item.viewers} />}</td>
        </tr>)}</tbody>
      </table>
      {!count ? <p className={css.empty}>Không tìm thấy kết quả nào</p> : null}
    </div>
    {editing ? <AttendanceReportViewersDialog item={editing} people={catalog.people} onClose={() => setEditing(null)} /> : null}
  </section>;
}

export function AttendanceReportViewersDialog({ item, people, onClose }: { item: CatalogItem; people: AttendanceReportPerson[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [rows, setRows] = useState<string[]>(item.viewers.length ? item.viewers.map((viewer) => viewer.id) : [""]);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => { dialog.current?.showModal(); }, []);
  // Everyone already chosen stays visible in its own row; list each person once.
  const known = new Map([...people, ...item.viewers].map((person) => [person.id, person]));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const ids = [...new Set(rows.filter(Boolean))];
    start(async () => {
      const result = await saveAttendanceReportViewers(item.key, ids);
      if (!result.ok) { setError(result.error); return; }
      onClose();
      router.refresh();
    });
  };
  return <ModalDialog ref={dialog} className={css.dialog} title="Cập nhật người xem báo cáo" onCloseRequest={onClose} onCancel={onClose}>
    <form className={css.dialogBody} onSubmit={submit}>
      <label className={css.field}><span>Tên báo cáo</span><input readOnly value={item.title} /></label>
      <div className={css.viewerHead}><span>Người xem</span><span>Quyền xem</span></div>
      {rows.map((value, index) => <div className={css.viewerRow} key={index}>
        <FormSelect floating ariaLabel={`Người xem dòng ${index + 1}`} menuLabel="Chọn người xem" placeholder="Chọn người xem" value={value}
          options={[...known.values()].filter((person) => person.id === value || !rows.includes(person.id)).map((person) => ({ value: person.id, label: `${person.code} · ${person.fullName}` }))}
          onValueChange={(id) => setRows(rows.map((row, i) => i === index ? id : row))} />
        <input readOnly aria-label={`Quyền xem dòng ${index + 1}`} value="Tất cả" />
        <button type="button" className={css.removeRow} aria-label={`Bỏ người xem dòng ${index + 1}`} onClick={() => setRows(rows.length > 1 ? rows.filter((_, i) => i !== index) : [""])}><X size={14} /></button>
      </div>)}
      <button type="button" className={css.addRow} aria-label="Thêm người xem" onClick={() => setRows([...rows, ""])}><Plus size={14} /></button>
      <p className={css.hint}>Để trống danh sách: mọi người có quyền xem chấm công đều mở được báo cáo (trong phạm vi dữ liệu của họ).</p>
      {error ? <p className={css.error} role="alert">{error}</p> : null}
      <footer className={css.dialogFooter}><button type="button" className={css.cancel} disabled={pending} onClick={onClose}>HỦY BỎ</button><button type="submit" className={css.submit} disabled={pending}>{pending ? "ĐANG LƯU..." : "CẬP NHẬT"}</button></footer>
    </form>
  </ModalDialog>;
}

function headerRows(columns: AttendanceReportColumn[]) {
  const grouped = columns.some((column) => column.group);
  const top: Array<{ label: string; span: number; column?: AttendanceReportColumn }> = [];
  for (const column of columns) {
    const last = top[top.length - 1];
    if (column.group && last && !last.column && last.label === column.group) last.span += 1;
    else top.push(column.group ? { label: column.group, span: 1 } : { label: column.label, span: 1, column });
  }
  return { grouped, top, bottom: columns.filter((column) => column.group) };
}

const cellText = (value: AttendanceReportCell) => value === null || value === undefined || value === "" ? "--" : typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? viDate(value) : String(value);

// Trial daily reports store nonzero fines as formatted text in Sheet1.
// Keep the amount numeric for calculations and format only at presentation.
const dailyFineFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 20 });
function displayReportValue(key: string, value: AttendanceReportCell) {
  return ["fine", "lateFine", "earlyFine"].includes(key) && typeof value === "number" && value !== 0
    ? dailyFineFormat.format(value)
    : value;
}

export function AttendanceReportView({ data, item, canManage, people, templates, templateId, query }: {
  data: AttendanceReportData; item: CatalogItem; canManage: boolean; people: AttendanceReportPerson[];
  templates: Array<{ id: string; name: string }>; templateId: string; query: { departmentIds: string; viewBy?:"month"|"quarter"|"year"; q: string };
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [viewersOpen, setViewersOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const { ref: boardRef, onAction: boardAction } = useAttendanceToolsMenu();
  const { ref: filterRef } = useAttendanceToolsMenu();
  const monthly = MONTHLY_REPORTS.has(data.key);
  const [from, setFrom] = useState(data.from);
  const [to, setTo] = useState(data.to);
  const [month, setMonth] = useState(data.month);
  const [viewBy,setViewBy]=useState(query.viewBy??"month");
  const [departmentIds,setDepartmentIds]=useState(query.departmentIds.split(",").filter(Boolean));
  const [q, setQ] = useState(query.q);
  const period = monthly ? query.viewBy==="year"?data.month.slice(0,4):query.viewBy==="quarter"?Math.ceil(Number(data.month.slice(5))/3)+"/"+data.month.slice(0,4):monthLabel(data.month) : `${viDate(data.from)} - ${viDate(data.to)}`;
  const current = { from: data.from, to: data.to, month: data.month, templateId };
  const go = (next: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...current, ...query, ...next })) if (value) params.set(key, String(value));
    if (monthly) { params.delete("from"); params.delete("to"); } else params.delete("month");
    router.push(`${pathname}?${params}` as Route);
  };
  const applyFilter = (event: FormEvent) => {
    event.preventDefault();
    if (!monthly && from && to && from > to) { setError("Từ ngày phải trước hoặc bằng Đến ngày."); return; }
    setError("");
    if (filterRef.current) filterRef.current.open = false;
    go({ from,to,month,viewBy:monthly?viewBy:undefined,departmentIds:departmentIds.join(","),q,page:undefined });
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
  const loadMore = async () => {
    if (fetching.current || !hasMore) return;
    if (visible < grid.rows.length) { setVisible(n => n + displayBatch); return; }
    fetching.current = true;
    setLoading(true);
    setError("");
    try {
      const page = 1 + loaded.length / data.limit;
      const result = await getAttendanceReport(data.key, { ...current, ...query, limit: data.limit, page });
      if (!result.ok) throw new Error(result.error);
      checkReportPage(data, loaded, result.data);
      setExtra(rows => rows.concat(result.data.rows));
      setVisible(n => n + displayBatch);
    } catch (e) { setError(e instanceof Error ? e.message : "Không tải được báo cáo."); }
    finally { setLoading(false); fetching.current = false; }
  };
  const exportExcel = async () => {
    setExporting(true); setError("");
    try {
      const filters = { from: data.from, to: data.to, month: data.month, templateId, ...query, limit: 200 };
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
      const firstRowHeader = monthly || workTime || data.key === "late" || data.key === "early" || data.key === "summary";
      const sheet = workbook.addWorksheet(firstRowHeader ? "Sheet1" : "Báo cáo");
      const header = firstRowHeader ? 1 : 2;
      if (!firstRowHeader) {
        sheet.addRow([`${data.heading} ${period}`]);
        sheet.getRow(1).font = { bold: true, size: 13 };
      }
      const labels: Record<string, string> = {
        scheduled: "Tổng số \n giờ làm \n theo quy định \n(theo tháng)",
        dayOff: "Số giờ làm thêm \n ngày nghỉ tuần",
        holiday: "Số giờ làm thêm \n ngày nghỉ lễ",
        weekday: "Số giờ làm thêm \n ngày nghỉ thường",
        leave: "Số giờ làm thêm \n (nghỉ bù)",
        worked: "Tổng số giờ \nlàm việc \ntrong tháng",
        overtime: "Tổng số giờ \nlàm thêm \ntrong tháng"
      };
      const output = reportGrid(data.key, data.columns, rows);
      const { grouped } = headerRows(output.columns);
      if (grouped) {
        sheet.addRow(output.columns.map(c=>c.group??c.label));
        const sub = sheet.addRow(output.columns.map(c => c.group ? (monthly && labels[c.key.split(":").pop()!]) || c.label : null));
        if (monthly) {
          sub.height = 78;
          sub.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        }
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
      sheet.columns.forEach((column, index) => { column.width = monthly ? [8, 25, 32, 34][index] ?? 20 : index < 3 ? 26 : 16; });
      const buffer = await workbook.xlsx.writeBuffer();
      const url = URL.createObjectURL(new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = `bao-cao-${data.key}.xlsx`; anchor.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError(e instanceof Error ? e.message : "Không xuất được báo cáo."); }
    finally { setExporting(false); }
  };
  const header = headerRows(grid.columns);
  const boardName = templateId ? templates.find((template) => template.id === templateId)?.name : "Bảng chấm công toàn công ty";
  const start = data.total ? (data.page - 1) * data.limit + 1 : 0;
  const end = Math.min(data.total, data.page * data.limit);
  return <section className={css.panel} aria-labelledby="attendance-report-title">
    <header className={css.reportHeader}>
      <div><h1 id="attendance-report-title">{data.heading} {period}</h1>{REPORTS_WITH_BOARD.has(data.key) && boardName ? <p className={css.board}>{boardName}</p> : null}</div>
      <div className={css.toolbar}>
        {REPORTS_WITH_BOARD.has(data.key) ? <details className={css.menu} ref={boardRef} onClick={boardAction}>
          <summary className={css.toolButton}>Xem theo <CaretDown size={12} /></summary>
          <div className={css.menuList}>
            <button type="button" aria-current={!templateId ? "true" : undefined} onClick={() => go({ templateId: undefined, page: undefined })}>Bảng chấm công toàn công ty</button>
            {templates.map((template) => <button type="button" key={template.id} aria-current={template.id === templateId ? "true" : undefined} onClick={() => go({ templateId: template.id, page: undefined })}>{template.name}</button>)}
          </div>
        </details> : null}
        <details className={css.menu} ref={filterRef}>
          <summary className={css.toolButton}><FunnelSimple size={14} /> Bộ lọc</summary>
          <form className={monthly ? `${css.filter} ${css.periodFilter}` : css.filter} onSubmit={applyFilter}>
            {monthly ? <>
              <div className={css.filterTitle}>Bộ lọc</div>
              <div className={css.periodModes}><span>Xem theo</span>
              {(["year","quarter","month"] as const).map((value,i)=><label key={value}><input type="radio" name="view_by" value={value} checked={viewBy===value} onChange={()=>setViewBy(value)}/>{["Năm","Quý","Tháng"][i]}</label>)}</div>
              {viewBy==="month"?<label className={css.field}><span>Tháng</span><input type="month" value={month} onChange={event=>setMonth(event.target.value)} required/></label>:
              <div className={css.periodInputs}>
                {viewBy==="quarter"&&<div className={css.field}><span>Quý</span><FormSelect floating ariaLabel="Quý" menuLabel="Quý" placeholder="Chọn quý" value={String(Math.ceil(Number(month.slice(5))/3))} options={[1,2,3,4].map(n=>({label:"Quý "+n,value:String(n)}))} onValueChange={v=>setMonth(month.slice(0,4)+"-"+String(Number(v)*3).padStart(2,"0"))}/></div>}
                <label className={css.field}><span>Năm</span><input type="number" min="1000" max="9999" required value={month.split("-")[0]} onChange={e=>setMonth(e.target.value+"-"+(month.split("-")[1]||data.month.slice(5)))}/></label>
              </div>}
            </> : <>
              <div className={css.field}><span>Từ ngày</span><FormDatePicker floating ariaLabel="Từ ngày" placeholder="Từ ngày" value={from} onValueChange={setFrom} /></div>
              <div className={css.field}><span>Đến ngày</span><FormDatePicker floating ariaLabel="Đến ngày" placeholder="Đến ngày" value={to} onValueChange={setTo} /></div>
            </>}
            <div className={css.field}><span>Phòng ban</span><MultiPick label="phòng ban" placeholder="Tất cả phòng ban" options={data.departments} value={departmentIds} onChange={setDepartmentIds}/></div>
            <label className={css.field}><span>Từ khóa</span><input type="search" value={q} maxLength={100} placeholder="Mã hoặc tên nhân sự" onChange={(event) => setQ(event.target.value)} /></label>
            <div className={css.reportActions}><button type="submit" className={css.submit}>CẬP NHẬT</button>
            {monthly&&<button className={css.cancel} type="button" onClick={()=>{setMonth(data.month);setViewBy(query.viewBy??"month");setDepartmentIds(query.departmentIds.split(",").filter(Boolean));setQ(query.q);if(filterRef.current)filterRef.current.open=false}}>HỦY BỎ</button>}</div>
          </form>
        </details>
        <button type="button" className={css.toolButton} disabled={exporting} onClick={exportExcel}><Export size={14} /> {exporting ? "Đang xuất..." : "Export"}</button>
        {canManage && item.configurable ? <button type="button" className={css.toolButton} onClick={() => setViewersOpen(true)}><Eye size={14} /> Người xem</button> : null}
      </div>
    </header>
    {error ? <p className={css.error} role="alert">{error}</p> : null}
    {scrolling && (grid.rows.length > displayBatch || !complete) ? <div className={css.progress} role="status">
      {hasMore ? <>
        <span>Đang hiện {shown.length}/{complete ? grid.rows.length : data.total + grid.rows.length - loaded.length} dòng, kéo xuống để tải thêm</span>
        {complete ? <button type="button" onClick={() => setVisible(grid.rows.length)}>Hiện tất cả</button> : null}
        {loading ? <span>Đang tải...</span> : null}
        {error && !complete ? <button type="button" onClick={loadMore}>Thử lại</button> : null}
      </> : <span>Đã hiện đủ {shown.length} dòng</span>}
    </div> : null}
    <div className={scrolling ? css.scrollingTable : css.tableWrap} onScroll={scrolling ? event => {
      const el = event.currentTarget;
      if (el.scrollTop > 0 && el.scrollHeight - el.scrollTop - el.clientHeight < 48) void loadMore();
    } : undefined}>
      {shown.length ? <table className={css.table}>
        <thead>
          <tr>{header.top.map((cell, index) => cell.column
            ? <th key={cell.column.key} rowSpan={header.grouped ? 2 : 1} className={cell.column.align ? css[cell.column.align] : undefined}>{cell.label}</th>
            : <th key={`${cell.label}-${index}`} colSpan={cell.span} className={css.center}>{cell.label}</th>)}</tr>
          {header.grouped ? <tr>{header.bottom.map((column) => <th key={column.key} className={column.align ? css[column.align] : undefined}>{column.label}</th>)}</tr> : null}
        </thead>
        <tbody>{shown.map(row => <tr key={row.id} className={row.group ? css.groupRow : undefined}>
          {grid.columns.map((column) => <td key={column.key} className={[column.align ? css[column.align] : "", data.key === "department-hours" && column.key === "department" ? css.departmentCell : ""].join(" ")}>{cellText(displayReportValue(column.key, row.cells[column.key]))}</td>)}
        </tr>)}</tbody>
      </table> : <p className={css.empty}>Không tìm thấy kết quả nào</p>}
    </div>
    {!scrolling && (data.pageCount > 1 || data.total) ? <footer className={css.pager}>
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
