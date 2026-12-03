"use client";

import { useEffect, useRef, useState } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { ModalDialog, ResponsiveTable } from "@/components/ui/primitives";
import { IdentificationBadge } from "@/lib/icons";
import { payrollColumnLetter, type PayrollFieldNote } from "@/lib/payroll-cycle";
import { PayslipFeedback } from "./payslip-feedback";
import styles from "./payroll-detail.module.css";

export function PayrollEmployeePayDetails({ code, name, department, columns, notes = [], showPayslip = true, feedbackId }: {
  code: string; name: string; department: string;
  columns: { key: string; label: string; value: string | null; showOnPayslip?: boolean }[];
  notes?: PayrollFieldNote[];
  showPayslip?: boolean;
  feedbackId?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  return <>
    <button className={styles.gridAction} type="button" title="Chi tiết lương"
      aria-label={`Chi tiết lương của ${name}`} onClick={() => setOpen(true)}>
      <IdentificationBadge size={16} aria-hidden="true" />
    </button>
    {open && <ModalDialog ref={dialog} title={`[${code}] ${name}`} className={styles.employeePayDetails}
      onCloseRequest={() => dialog.current?.close()} onClose={() => setOpen(false)}>
      <p className={styles.employeePayDepartment}>{department}</p>
      <Tabs.Root className={styles.employeePaySections} defaultValue="details">
        <Tabs.List className={styles.employeePayTabs} aria-label="Thông tin lương">
          <Tabs.Trigger value="details">Chi tiết lương</Tabs.Trigger>
          {showPayslip && <Tabs.Trigger value="payslip" disabled={!columns.some((column) => column.showOnPayslip)}>Phiếu lương</Tabs.Trigger>}
          {feedbackId && <Tabs.Trigger value="feedback">Trao đổi</Tabs.Trigger>}
        </Tabs.List>
        <Tabs.Content value="details" className={styles.employeePayTabContent}>
          <ResponsiveTable label="Chi tiết lương">
            <table className={`${styles.grid} ${styles.employeePayTable}`}>
              <thead><tr><th>TT</th><th>Cột</th><th>Từ khóa</th><th>Tiêu đề</th><th className={styles.number}>Giá trị</th></tr></thead>
              <tbody>{columns.map(({ key, label, value }, index) => (
                <tr key={index}>
                  <td>{index + 1}</td><td>{payrollColumnLetter(index + 1)}</td><td>{key}</td>
                  <th scope="row">{label}{notes.filter((note) => note.field === key).map(({ segment, text }) => (
                    <small className={styles.fieldNote} key={segment}>Dòng {segment + 1} · {text}</small>
                  ))}</th><td className={styles.number}>{value || "—"}</td>
                </tr>
              ))}</tbody>
            </table>
          </ResponsiveTable>
        </Tabs.Content>
        {showPayslip && <Tabs.Content value="payslip" className={styles.employeePayTabContent}>
          <ResponsiveTable label="Phiếu lương">
            <table className={`${styles.grid} ${styles.employeePayTable}`}>
              <thead><tr><th>Chỉ tiêu</th><th className={styles.number}>Giá trị</th></tr></thead>
              <tbody>{columns.filter(({ showOnPayslip }) => showOnPayslip).map(({ key, label, value }) => (
                <tr key={key}><th scope="row">{label}</th><td className={styles.number}>{value || "—"}</td></tr>
              ))}</tbody>
            </table>
          </ResponsiveTable>
        </Tabs.Content>}
        {feedbackId && <Tabs.Content value="feedback" className={styles.employeePayTabContent}><PayslipFeedback id={feedbackId} own={false} /></Tabs.Content>}
      </Tabs.Root>
    </ModalDialog>}
  </>;
}
