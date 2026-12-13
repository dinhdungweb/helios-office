"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import { ListPagination } from "@/components/ui/list-pagination";
import { Export, X } from "@/lib/icons";
import { readSharedBoard } from "@/lib/shared-attendance-actions";
import type { SharedBoard, SharedReport } from "@/lib/shared-attendance";
import css from "./shared-attendance.module.css";

const dateLabel = (iso: string) => iso.split("-").reverse().join("/");
const weekdays = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

async function download(report: SharedReport, month: string, active: () => boolean) {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Bảng chấm công");
  sheet.addRow(report.headers);
  sheet.getRow(1).font = { bold: true };
  sheet.addRows(report.rows);
  const bytes = await workbook.xlsx.writeBuffer();
  if (!active()) return;
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(new Blob([bytes], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  }));
  anchor.download = "bang-cong-" + month + ".xlsx";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 1000);
}

function SharedGrid({ report }: { report: SharedReport }) {
  const columns = report.headers.map((name, index) => {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(name) ? new Date(name).getUTCDay() : null;
    const width = [55, 131, 235][index] ?? (name === "Phòng ban" ? 278 : name === "Vị trí" ? 253 : day === null ? 145 : 47);
    return { name, day, width, group: report.subheaders[index], weekend: day === 0 || day === 6 };
  });
  return <div className={css.grid} tabIndex={0} aria-label="Nội dung bảng chấm công" role="region">
    <table>
      <thead>
        <tr>{columns.map(({ name, width, day, weekend, group }, index) => group ? (group.span ? <th key={index} colSpan={group.span}>{group.title}</th> : null) :
          <th key={index} style={{ minWidth: width }} data-weekend={weekend} rowSpan={day === null ? 2 : 1}>
            {day === null ? name : weekdays[day]}
          </th>)}</tr>
        <tr>{columns.map(({ name, day, weekend, group }, index) => group ? <th key={index} style={{minWidth: 95}}>{group.label}</th> : day !== null &&
          <th key={index} data-weekend={weekend} title={dateLabel(name)}>{name.slice(-2)}</th>)}</tr>
      </thead>
      <tbody>{report.rows.map((row, i) => <tr key={i}>{columns.map(({ name, day, weekend }, j) => {
        const cell = day === null ? null : report.days[i]?.[name];
        return <td key={j} data-weekend={weekend} data-tone={cell?.tone} data-day={day !== null || !!report.subheaders[j]}>
          {cell ? <>{cell.text}{cell.symbols.length > 0 && <sup>{cell.symbols.join("")}</sup>}</> : row[j]}
        </td>;
      })}</tr>)}</tbody>
    </table>
    {!report.rows.length && <p role="status">Không có bản ghi.</p>}
  </div>;
}

function SharedDetail({ board, month, close }: { board: SharedBoard; month: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sequence = useRef(0);
  const [report, setReport] = useState<SharedReport>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"page" | "export" | null>("page");

  const load = useCallback(async (page: number, exporting = false) => {
    const seq = ++sequence.current;
    const active = () => seq === sequence.current && Boolean(dialog.current?.open);
    setBusy(exporting ? "export" : "page");
    setError("");
    try {
      const result = await readSharedBoard(board.id, month, page, exporting);
      if (!active()) return;
      if (!result.ok) {
        setReport(undefined);
        setError(result.error);
      } else if (exporting) await download(result.data, month, active);
      else setReport(result.data);
    } catch {
      if (active()) setError(exporting ? "Không xuất được bảng chấm công." : "Không tải được bảng chấm công.");
    } finally {
      if (active()) setBusy(null);
    }
  }, [board.id, month]);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    const frame = requestAnimationFrame(() => void load(1));
    return () => { cancelAnimationFrame(frame); modal.close(); };
  }, [load]);

  const offset = report ? (report.page - 1) * report.limit : 0;
  return <dialog className={css.detail} aria-labelledby="shared-title" ref={dialog}
    onClose={event => { if (!event.currentTarget.open) close(); }}>
    <header>
      <h2 id="shared-title">{board.name} từ {dateLabel(report?.from ?? board.from)} đến {dateLabel(report?.to ?? board.to)}</h2>
      <button type="button" aria-label="Đóng" onClick={() => dialog.current?.close()}><X size={22}/></button>
    </header>
    {report && <div className={css.tools}>
      <span>Hiển thị {report.total ? offset + 1 : 0} - {Math.min(offset + report.limit, report.total)} / {report.total} bản ghi</span>
      <ListPagination currentPage={report.page} pageCount={report.pageCount} onPageChange={page => { if (!busy) void load(page); }}/>
      <button type="button" disabled={!!busy || !report.rows.length} onClick={() => void load(1, true)}>
        <Export size={16}/>{busy === "export" ? "Đang xuất…" : "Export"}
      </button>
    </div>}
    {error && <p role="alert">{error} <button type="button" onClick={() => void load(1)}>Thử lại</button></p>}
    {busy === "page" ? <p role="status">Đang tải bảng chấm công…</p> : report && <SharedGrid report={report}/>}
  </dialog>;
}

type ListProps = { items: SharedBoard[]; month: string; error?: string; children: ReactNode };
export function SharedAttendanceList({ items, month, error, children }: ListProps) {
  const router = useRouter();
  const [selected, select] = useState<SharedBoard>();
  const label = dateLabel(month);
  return <>
    <header className="attendance-board-toolbar">
      {children}
      <FormMonthPicker compact required={false} label="Tháng" currentYear={Number(month.slice(0, 4))} value={label}
        onChange={value => {
          if (/^(0[1-9]|1[0-2])\/20\d\d$/.test(value)) {
            router.push(`/user/attendance?month=${value.slice(3)}-${value.slice(0, 2)}&view-list=1`);
          }
        }}/>
    </header>
    <section className={css.panel}>
      <h2>Danh sách bảng chấm công {label}</h2>
      <div className={css.scroll}>
        <table>
          <thead><tr><th><input type="checkbox" disabled aria-label="Chọn tất cả"/></th>
            <th>Tên bảng chấm công</th><th>Trạng thái</th><th>Phòng ban áp dụng</th><th>Vị trí áp dụng</th>
          </tr></thead>
          <tbody>{items.map(item => <tr key={item.id}>
            <td><input type="checkbox" disabled aria-label={"Chọn " + item.name}/></td>
            <td><button type="button" onClick={() => select(item)}>{item.name} {label}</button></td>
            <td>{item.locked ? "Đã chốt" : "Chưa chốt"}</td>
            <td>{item.departments.join(", ") || "--"}</td>
            <td>{item.positions.join(", ") || "--"}</td>
          </tr>)}</tbody>
        </table>
      </div>
      {error ? <p role="alert">{error} <button type="button" onClick={() => router.refresh()}>Thử lại</button></p>
        : !items.length && <p role="status">Không có bảng chấm công được chia sẻ trong tháng này.</p>}
    </section>
    {selected && <SharedDetail board={selected} month={month} close={() => select(undefined)}/>}
  </>;
}
