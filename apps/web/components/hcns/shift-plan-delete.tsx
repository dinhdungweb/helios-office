"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/primitives";
import { Trash } from "@/lib/icons";
import { assignmentDeleteAction } from "@/lib/assignment-plan-actions";
import { SHIFT_PLANS_PATH } from "@/lib/shift-planning";
import styles from "./shift-planning.module.css";

export function ShiftPlanDelete({ id, title, updatedAt, redirectToList, icon }: { id: string; title: string; updatedAt: string; redirectToList?: boolean; icon?: boolean }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  return <>
    {icon
      ? <button type="button" className={styles.rowDelete} aria-label={`Xóa phiếu ${title}`} onClick={() => { setError(""); dialog.current?.showModal(); }}><Trash size={15} aria-hidden="true" /></button>
      : <Button type="button" onClick={() => { setError(""); dialog.current?.showModal(); }}>Xóa</Button>}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="delete-plan-title"
      onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <div className={styles.detail}>
        <h2 id="delete-plan-title">Xóa phiếu phân ca?</h2>
        <p><strong>{title}</strong> sẽ bị xóa khỏi danh sách và không khôi phục được. Quy trình duyệt đang mở của phiếu sẽ bị hủy.</p>
        {error && <p role="alert">{error}</p>}
        <div className={styles.actions}>
          <Button type="button" variant="primary" disabled={pending} onClick={() => {
            setError("");
            startTransition(async () => {
              const result = await assignmentDeleteAction(id, updatedAt);
              if (!result.ok) { setError(result.error); return; }
              dialog.current?.close();
              if (redirectToList) router.push(SHIFT_PLANS_PATH);
              else router.refresh();
            });
          }}>Xác nhận xóa</Button>
          <Button type="button" disabled={pending} onClick={() => dialog.current?.close()}>Hủy bỏ</Button>
        </div>
      </div>
    </dialog>
  </>;
}
