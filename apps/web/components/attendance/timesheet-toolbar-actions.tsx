"use client";
// AT-40: 1Office timesheet toolbar pieces — the "Xác nhận" dialog used by Chốt đơn, and the
// "Lịch sử Chấm công" side panel listing who did what to the month.
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/ui/primitives";
import { loadTimesheetHistoryAction, type TimesheetHistoryEntry } from "@/lib/attendance-actions";
import {attendanceTemplateHistory} from "@/lib/attendance-template-actions";
import { X } from "@/lib/icons";
import css from "./timesheet-toolbar-actions.module.css";

export function ConfirmTaskDialog({ busy, error, onConfirm, onClose, message }: { message?: string; busy: boolean; error: string; onConfirm: () => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <ModalDialog ref={dialog} className={css.confirm} title="Xác nhận" onCloseRequest={onClose} onCancel={onClose}>
    <div className={css.confirmBody}>
      <p>{message ?? "Bạn có chắc muốn thực hiện tác vụ này?"}</p>
      {error ? <p className={css.error} role="alert">{error}</p> : null}
      <footer>
        <button type="button" className={css.primary} disabled={busy} onClick={onConfirm}>{busy ? "ĐANG XỬ LÝ..." : "ĐỒNG Ý"}</button>
        <button type="button" className={css.secondary} disabled={busy} onClick={onClose}>HỦY BỎ</button>
      </footer>
    </div>
  </ModalDialog>;
}

const timeLabel = (value: string) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", hour12: false }).format(new Date(value)).replace(",", "");

export function TimesheetHistoryPanel({ month, onClose,templateId }: { month: string; onClose: () => void;templateId?:string }) {
  const [state, setState] = useState<{ items: TimesheetHistoryEntry[] | null; error: string }>({ items: null, error: "" });
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    let active = true;
    (templateId?attendanceTemplateHistory(templateId,month):loadTimesheetHistoryAction(month)).then((result) => {
      if (active) setState(result.ok ? { items: result.data.items, error: "" } : { items: [], error: result.error });
    });
    return () => { active = false; };
  }, [month,templateId]);
  useEffect(() => {
    panel.current?.focus();
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [onClose]);
  return <div className={css.layer} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className={css.panel} ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Lịch sử Chấm công">
      <header><h2>Lịch sử Chấm công</h2><button type="button" aria-label="Đóng lịch sử" onClick={onClose}><X size={16} /></button></header>
      <div className={css.feed}>
        {state.items === null ? <p className={css.muted}>Đang tải…</p> : null}
        {state.error ? <p className={css.error} role="alert">{state.error}</p> : null}
        {state.items && !state.items.length && !state.error ? <p className={css.muted}>Chưa có hoạt động nào trong tháng này.</p> : null}
        {state.items?.length ? <ol className={css.timeline}>{state.items.map((item) => <li key={item.id} data-tone={item.tone}>
          <span className={css.dot} aria-hidden="true" />
          <div className={css.card}>
            <p><strong>{item.actor}</strong> {item.label}</p>
            <time dateTime={item.at}>{timeLabel(item.at)}</time>
            {item.detail ? <em>{item.detail}</em> : null}
          </div>
        </li>)}</ol> : null}
      </div>
      <footer className={css.panelFooter}><Link href="/user/attendance/timesheet/history">Lịch sử tính lại công</Link></footer>
    </aside>
  </div>;
}
