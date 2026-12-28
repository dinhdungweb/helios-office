"use client";

import { useId, useLayoutEffect, useRef } from "react";
import styles from "./shift-planning.module.css";

// Trial's small "Xác nhận" box, shared by Hoàn duyệt and Xóa. Rendered only while it is open.
export function ShiftPlanConfirm({ message, busy, errors = [], onConfirm, onClose }: { message: string; busy: boolean; errors?: string[]; onConfirm: () => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close(); // hands the focus back to the button that opened it
  }, []);

  return <dialog ref={ref} className={`${styles.dialog} ${styles.confirmDialog}`} aria-labelledby={titleId}
    onClose={(event) => { if (!event.currentTarget.open) onClose(); }}
    onCancel={(event) => { if (busy) event.preventDefault(); }}>
    <header className={styles.dialogHeader}><h2 id={titleId}>Xác nhận</h2></header>
    <div className={styles.dialogBody}>
      <p>{message}</p>
      {errors.length > 0 && <ul role="alert" className={styles.dialogErrors}>{errors.map((line) => <li key={line}>{line}</li>)}</ul>}
      <div className={styles.confirmActions}>
        <button type="button" className="primary-button" disabled={busy} onClick={onConfirm}>ĐỒNG Ý</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => ref.current?.close()}>HỦY BỎ</button>
      </div>
    </div>
  </dialog>;
}
