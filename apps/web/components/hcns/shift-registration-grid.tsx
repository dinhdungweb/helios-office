"use client";

import { useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { PlanningPeriod } from "./shift-planning-period";
import { IconButton } from "@/components/ui/primitives";
import { X } from "@/lib/icons";
import { formatDate, REQUEST_STATUS_LABEL, REQUEST_STATUS_TONE } from "@/lib/request-format";
import { registrationsByDate, SHIFT_REGISTRATIONS_PATH, type Registration, type RegistrationRow } from "@/lib/shift-planning";
import styles from "./shift-planning.module.css";

export function RegistrationMonth({ month, query }: { month: string; query: string }) {
  const router = useRouter();
  return <PlanningPeriod month={month} onChange={(value) => {
    const params = new URLSearchParams(query);
    params.set("month", value);
    params.delete("page");
    router.push(`${SHIFT_REGISTRATIONS_PATH}?${params}` as Route);
  }} />;
}

export function RegistrationRows({ rows, dates, offset, header }: {
  rows: RegistrationRow[]; dates: string[]; offset: number; header: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState<{ employeeId: string; name: string; date: string; entries: Registration[] } | null>(null);

  function open(anchor: HTMLButtonElement, employeeId: string, name: string, date: string, entries: Registration[]) {
    const bounds = anchor.getBoundingClientRect();
    setSelection({ employeeId, name, date, entries });
    dialog.current?.style.setProperty("--cell-x", `${bounds.left}px`);
    dialog.current?.style.setProperty("--cell-y", `${bounds.bottom + 6}px`);
    dialog.current?.showModal();
  }

  return <>
    <div className={styles.tableWrap} tabIndex={0} aria-label="Bảng đăng ký ca, có thể cuộn ngang">
      <table className={`${styles.table} ${styles.periodTable}`}>
        <colgroup>
          <col className={styles.rowNumber} />
          <col className={styles.code} />
          <col className={styles.name} />
          <col className={styles.registrationDepartment} />
          <col className={styles.registrationPosition} />
          {dates.map((date) => <col key={date} className={styles.day} />)}
        </colgroup>
        {header}
        <tbody>
          {rows.map(({ employee, entries }, index) => {
            const byDay = registrationsByDate(entries);
            return <tr key={employee.id}>
              <td className={styles.rowNumber}>{offset + index + 1}</td>
              <td className={styles.code} title={employee.code}><span className={styles.cellText}>{employee.code}</span></td>
              <th scope="row" className={styles.name} title={employee.fullName}><span className={styles.cellText}>{employee.fullName}</span></th>
              <td className={styles.registrationDepartment} title={employee.department.name}><span className={styles.cellText}>{employee.department.name}</span></td>
              <td className={styles.registrationPosition} title={employee.position?.name}><span className={styles.cellText}>{employee.position?.name ?? "—"}</span></td>
              {dates.map((date) => {
                const records = byDay.get(date);
                const weekend = [0, 6].includes(new Date(date).getUTCDay());
                const codes = records ? [...new Set(records.map(({ code }) => code))].join(" / ") : "";
                return <td className={`${styles.day} ${weekend ? styles.weekend : ""}`} key={date}>
                  {records ? <button className={styles.cellButton} type="button" title={codes}
                    data-tone={records.every(({ status }) => status === "approved") ? "success" : undefined}
                    aria-label={`${employee.fullName}, ${formatDate(date)}, ${codes}, ${records.length} lượt đăng ký`}
                    aria-haspopup="dialog"
                    aria-expanded={selection?.employeeId === employee.id && selection.date === date}
                    onClick={(event) => open(event.currentTarget, employee.id, employee.fullName, date, records)}>{codes}</button>
                    : <span className={styles.muted} aria-label="Không có đăng ký">—</span>}
                </td>;
              })}
            </tr>;
          })}
          {!rows.length && <tr><td className={styles.emptyCell} colSpan={dates.length + 5}>Không có lượt đăng ký ca phù hợp trong tháng.</td></tr>}
        </tbody>
      </table>
    </div>
    <dialog className={`${styles.dialog} ${styles.cellDialog}`} ref={dialog} aria-labelledby="registration-cell-title"
      onClose={() => setSelection(null)} onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
      <div className={styles.toolbar}>
        <div className={styles.toolbarTitle}>
          <h2 id="registration-cell-title">{selection?.name ?? "Chi tiết đăng ký ca"}</h2>
          {selection && <p>{formatDate(selection.date)}</p>}
        </div>
        <IconButton label="Đóng chi tiết đăng ký ca" onClick={() => dialog.current?.close()}><X size={17} aria-hidden="true" /></IconButton>
      </div>
      <div className={styles.tableWrap} tabIndex={0} aria-label="Danh sách ca đã đăng ký">
        <table className={styles.table}>
          <thead><tr><th scope="col">Ngày đăng ký</th><th scope="col">Tên ca</th><th scope="col">Trạng thái</th><th scope="col">Mã đơn</th></tr></thead>
          <tbody>{selection?.entries.map((entry, index) => <tr key={`${entry.requestId}-${entry.shiftId}-${index}`}>
            <td>{formatDate(entry.date)}</td>
            <td>{entry.code === entry.name ? entry.name : `${entry.code} · ${entry.name}`}</td>
            <td><span className={styles.status} data-tone={REQUEST_STATUS_TONE[entry.status]}>{REQUEST_STATUS_LABEL[entry.status]}</span></td>
            <td>{entry.requestCode}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </dialog>
  </>;
}
