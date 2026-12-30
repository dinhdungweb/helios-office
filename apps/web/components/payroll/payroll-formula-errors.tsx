"use client";

import { useId, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Warning } from "@/lib/icons";
import { payrollFormulaErrorSlot, type payrollFormulaErrors } from "@/lib/payroll-formula-errors";
import styles from "./payroll-formula-errors.module.css";

const subscribe = () => () => {};

// The red triangle next to the payroll name, as on 1Office. Without that title (split and slide views) it sits above the sheet.
export function PayrollFormulaErrors({ errors }: { errors: ReturnType<typeof payrollFormulaErrors> }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const slot = useSyncExternalStore(subscribe, () => document.getElementById(payrollFormulaErrorSlot), () => null);
  if (!errors.length) return null;

  const show = () => {
    const anchor = button.current?.getBoundingClientRect();
    const element = tip.current;
    if (!anchor || !element) return;
    if (!element.matches(":popover-open")) element.showPopover();
    element.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - element.offsetWidth - 8))}px`;
    element.style.top = `${anchor.bottom}px`;
  };
  const hide = () => {
    if (tip.current?.matches(":popover-open")) tip.current.hidePopover();
  };

  const content = <span className={styles.wrap} onMouseEnter={show} onMouseLeave={hide}>
    <button ref={button} type="button" className={styles.trigger} aria-label="Công thức lương bị lỗi" aria-describedby={id}
      onFocus={show} onBlur={hide} onClick={show}><Warning size={16} aria-hidden="true" /></button>
    <div ref={tip} id={id} role="tooltip" popover="manual" className={styles.tip}>
      <strong>Công thức lương bị lỗi</strong>
      <table>
        <thead><tr><th>Cột</th><th>Lỗi</th><th>Số người</th><th>VD mã NV</th></tr></thead>
        <tbody>{errors.map(({ key, message, count, code }) => <tr key={key + message}>
          <td>{key}</td><td>{message}</td><td>{count}</td><td>{code}</td>
        </tr>)}</tbody>
      </table>
      <strong>Tổng số dòng lỗi: {errors.reduce((sum, { count }) => sum + count, 0)}</strong>
    </div>
  </span>;
  return slot ? createPortal(content, slot) : content;
}
