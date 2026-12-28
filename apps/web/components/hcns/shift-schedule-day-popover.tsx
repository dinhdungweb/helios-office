"use client";
import Link from "next/link";

import { useEffect, useRef } from "react";
import { X } from "@/lib/icons";
import { minuteToTime, type ScheduleCell, type ScheduleGrid, type ScheduleShift } from "@/lib/shift-format";
import { SHIFT_PLANS_PATH } from "@/lib/shift-planning";
import styles from "./shift-schedule.module.css";

const sources = { assignment: "Xếp riêng", department: "Mặc định phòng ban", company: "Mặc định công ty", none: "Ngày nghỉ" };
export function ScheduleDayPopover({ anchor, employee, cell, shift, shifts, canManage, onClose, onEdit }: {
  anchor: { x: number; y: number }; employee: ScheduleGrid["employees"][number]; cell: ScheduleCell; shift?: ScheduleShift; shifts?: ScheduleShift[];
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
        const buttons = panel.current?.querySelectorAll<HTMLButtonElement | HTMLAnchorElement>("button, a[href]");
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
    <div><strong>{cell.holiday ? "Không có ca làm việc" : cell.plan?.kind === "auto" ? "Tự động lấy ca" : shift ? "Ca làm việc" : cell.plan?.kind === "cancel" ? "Nghỉ thường/Hủy ca" : "Ngày nghỉ"}</strong>{cell.holiday ? <p>Lý do nghỉ: {cell.holiday.name}</p> : null}{!cell.holiday && cell.plan?.kind === "auto" ? <p>Ca được nhận diện từ giờ chấm công thực tế.</p> : null}{shift ? <><p>Tên ca: {shift.name}</p><p>Mã ca: {shift.code}</p>{!shifts || shifts.length < 2 ? <p>Thời gian: {minuteToTime(shift.startMinute)} – {minuteToTime(shift.endMinute)}{shift.endMinute <= shift.startMinute ? " (hôm sau)" : ""}</p> : <p>Số ca: {shifts.length}</p>}</> : null}{shifts && shifts.length > 1 ? <ul>{shifts.map(item => <li key={item.id}>{item.code}: {minuteToTime(item.startMinute)} – {minuteToTime(item.endMinute)}{item.endMinute <= item.startMinute ? " (hôm sau)" : ""}</li>)}</ul> : null}{cell.plan?.departmentId ? <p>Tới hỗ trợ: {cell.plan.departmentName ?? "—"} · {cell.plan.positionName ?? "—"}{cell.plan.autoAttendance ? " · Tự động chấm công" : ""}</p> : null}{cell.plan?.canEdit ? <Link href={`${SHIFT_PLANS_PATH}/${cell.plan.planId}`}>Mở phân ca: {cell.plan.title}</Link> : null}{cell.holiday ? null : <p className={styles.source}>Nguồn: {sources[cell.source]}</p>}{cell.note ? <p>Ghi chú: {cell.note}</p> : null}{canManage ? <button className={styles.editLink} type="button" onClick={onEdit}>Phân ca ngày này</button> : null}</div>
  </aside></div>;
}
