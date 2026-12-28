"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ui from "@/components/attendance/timesheet.module.css";
import { Button } from "@/components/ui/primitives";
import { assignmentWithdrawAction } from "@/lib/assignment-plan-actions";
import styles from "./shift-planning.module.css";

export function ShiftPlanWithdraw({ id, title, updatedAt, onDone }: { id: string; title: string; updatedAt: string; onDone?: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  // Opened from a menu: no button of its own, and the caller hears when the dialog closes.
  const direct = Boolean(onDone);
  useEffect(() => { if (direct) dialog.current?.showModal(); }, [direct]);

  return <>
    {!direct && <button type="button" className={ui.action} onClick={() => { setReason(""); setError(""); dialog.current?.showModal(); }}>Hoàn duyệt</button>}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="withdraw-plan-title" onClose={onDone}
      onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <form className={styles.detail} onSubmit={(event) => {
        event.preventDefault();
        if (!reason.trim()) return;
        setError("");
        startTransition(async () => {
          const result = await assignmentWithdrawAction(id, updatedAt, reason);
          if (!result.ok) { setError(result.error); return; }
          dialog.current?.close();
          router.refresh();
        });
      }}>
        <h2 id="withdraw-plan-title">Hoàn duyệt phiếu phân ca?</h2>
        <p><strong>{title}</strong> sẽ ngừng áp dụng. Nếu phiếu này thay một bản đã áp dụng trước đó, lịch sẽ trở về bản trước.</p>
        <label className={styles.reasonLabel}>Lý do hoàn duyệt
          <textarea className="form-input" required maxLength={500} rows={3} value={reason} disabled={pending} onChange={(event) => setReason(event.target.value)} />
        </label>
        {error && <p role="alert">{error}</p>}
        <div className={styles.actions}>
          <Button type="submit" variant="primary" disabled={pending || !reason.trim()}>Xác nhận hoàn duyệt</Button>
          <Button type="button" disabled={pending} onClick={() => dialog.current?.close()}>Hủy bỏ</Button>
        </div>
      </form>
    </dialog>
  </>;
}
