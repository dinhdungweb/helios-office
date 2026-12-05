"use client";

import { useEffect, useRef } from "react";
import { X } from "@/lib/icons";
import { minuteToTime, type ScheduleCell, type ScheduleGrid, type ScheduleShift } from "@/lib/shift-format";
import styles from "./shift-schedule.module.css";

const sources = { assignment: "Xếp riêng", department: "Mặc định phòng ban", company: "Mặc định công ty", none: "Ngày nghỉ" };
export function ScheduleDayPopover({ anchor, employee, cell, shift, canManage, onClose, onEdit }: {
  anchor: { x: number; y: number }; employee: ScheduleGrid["employees"][number]; cell: ScheduleCell; shift?: ScheduleShift;
  canManage: boolean; onClose: () => void; onEdit: () => void;
}) {
  const panel = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    close.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) { event.preventDefault(); onClose(); }
      if (event.key === "Tab") {
        const buttons = panel.current?.querySelectorAll<HTMLButtonElement>("button");
        const first = buttons?.[0]; const last = buttons?.[buttons.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); previous?.focus(); };
  }, [onClose]);
  const width = Math.min(375, window.innerWidth - 24);
  const left = Math.max(12, Math.min(anchor.x, window.innerWidth - width - 12));
  const top = Math.max(80, Math.min(anchor.y, window.innerHeight - (canManage ? 300 : 250)));
  return <div className={styles.popoverLayer} onClick={onClose} role="presentation"><aside ref={panel} className={styles.popover} style={{ left, top, width }} role="dialog" aria-modal="true" aria-labelledby="schedule-day-title" onClick={(event) => event.stopPropagation()}>
    <header><h2 id="schedule-day-title">{employee.fullName}, ngày {cell.date.split("-").reverse().join("/")}</h2><button className="icon-button" type="button" aria-label="Đóng chi tiết ca" onClick={onClose} ref={close}><X size={18} /></button></header>
    <div><strong>{shift ? "Ca làm việc" : "Ngày nghỉ"}</strong>{shift ? <><p>Tên ca: {shift.name}</p><p>Mã ca: {shift.code}</p><p>Thời gian: {minuteToTime(shift.startMinute)} – {minuteToTime(shift.endMinute)}{shift.endMinute <= shift.startMinute ? " (hôm sau)" : ""}</p></> : null}<p className={styles.source}>Nguồn: {sources[cell.source]}</p>{cell.note ? <p>Ghi chú: {cell.note}</p> : null}{canManage ? <button className={styles.editLink} type="button" onClick={onEdit}>Phân ca ngày này</button> : null}</div>
  </aside></div>;
}
