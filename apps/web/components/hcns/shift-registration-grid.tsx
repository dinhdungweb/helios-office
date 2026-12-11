"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { TimesheetMonthControl } from "@/components/attendance/timesheet-controls";
import { Button } from "@/components/ui/primitives";
import { X } from "@/lib/icons";
import { formatDate, REQUEST_STATUS_LABEL, REQUEST_STATUS_TONE } from "@/lib/request-format";
import { registrationsByDate, SHIFT_REGISTRATIONS_PATH, type Registration, type RegistrationRow } from "@/lib/shift-planning";
import styles from "./shift-planning.module.css";

export function RegistrationMonth({ month, query }: { month: string; query: string }) {
  const router = useRouter();
  return <TimesheetMonthControl month={month} disabled={false} onChange={(value) => {
    const params = new URLSearchParams(query);
    params.set("month", value);
    params.delete("page");
    router.push(`${SHIFT_REGISTRATIONS_PATH}?${params}` as Route);
  }} />;
}

export function RegistrationRows({ rows, dates, offset }: { rows: RegistrationRow[]; dates: string[]; offset: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState<{ name: string; date: string; entries: Registration[] } | null>(null);

  function open(name: string, date: string, entries: Registration[]) {
    setSelection({ name, date, entries });
    dialog.current?.showModal();
  }

  return <>
    <tbody>
      {rows.map(({ employee, entries }, index) => {
        const byDay = registrationsByDate(entries);
        return <tr key={employee.id}>
          <td>{offset + index + 1}</td>
          <td className={styles.code} title={employee.code}>{employee.code}</td>
          <th scope="row" className={styles.name} title={employee.fullName}>{employee.fullName}</th>
          <td>{employee.department.name}</td><td>{employee.position?.name ?? "—"}</td>
          {dates.map((date) => {
            const records = byDay.get(date);
            const weekend = [0, 6].includes(new Date(date).getUTCDay());
            const codes = records ? [...new Set(records.map(({ code }) => code))].join(" / ") : "";
            return <td className={`${styles.day} ${weekend ? styles.weekend : ""}`} key={date}>
              {records ? <button className={styles.cellButton} type="button"
                aria-label={`${employee.fullName}, ${formatDate(date)}, ${records.length} lượt đăng ký`}
                onClick={() => open(employee.fullName, date, records)}>{codes}</button>
                : <span className={styles.muted} aria-label="Không có đăng ký">—</span>}
            </td>;
          })}
        </tr>;
      })}
      {!rows.length && <tr><td colSpan={dates.length + 5}>Không có lượt đăng ký ca phù hợp trong tháng.</td></tr>}
    </tbody>
    <tfoot><tr><td colSpan={dates.length + 5} style={{ padding: 0, border: 0 }}>
      <dialog className={styles.dialog} ref={dialog} aria-labelledby="registration-cell-title" onClose={() => setSelection(null)} onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}>
        <div className={styles.toolbar}>
          <h2 id="registration-cell-title">{selection?.name} · {formatDate(selection?.date)}</h2>
          <Button aria-label="Đóng chi tiết đăng ký ca" onClick={() => dialog.current?.close()}><X size={16} /></Button>
        </div>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead><tr><th scope="col">Ngày đăng ký</th><th scope="col">Tên ca</th><th scope="col">Trạng thái</th><th scope="col">Mã đơn</th></tr></thead>
            <tbody>{selection?.entries.map((entry, index) => <tr key={`${entry.requestId}-${entry.shiftId}-${index}`}>
              <td>{formatDate(entry.date)}</td>
              <td>{entry.code} · {entry.name}</td>
              <td><span className={styles.status} data-tone={REQUEST_STATUS_TONE[entry.status]}>{REQUEST_STATUS_LABEL[entry.status]}</span></td>
              <td>{entry.requestCode}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </dialog>
    </td></tr></tfoot>
  </>;
}
