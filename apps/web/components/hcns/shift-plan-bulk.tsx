"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ui from "@/components/attendance/timesheet.module.css";
import { Button } from "@/components/ui/primitives";
import { Trash } from "@/lib/icons";
import { assignmentDeleteAction, assignmentWithdrawAction } from "@/lib/assignment-plan-actions";
import styles from "./shift-planning.module.css";

export type BulkPlan = { id: string; title: string; updatedAt: string; active: boolean; deletable: boolean; rejected: boolean };

// AT-58 theo Trial: thanh thao tác của các phiếu đã chọn có Hoàn duyệt (phiếu đã duyệt, không duyệt)
// và Xóa (phiếu chưa duyệt). Mỗi phiếu vẫn qua đúng kiểm tra quyền và kỳ công của API.
export function ShiftPlanBulkActions({ plans }: { plans: BulkPlan[] }) {
  const router = useRouter();
  const withdrawDialog = useRef<HTMLDialogElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [report, setReport] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const applying = plans.filter(({ active }) => active);
  const decided = plans.filter(({ active, rejected }) => active || rejected);
  const removable = plans.filter(({ deletable }) => deletable);

  const run = (targets: BulkPlan[], dialog: HTMLDialogElement | null, act: (plan: BulkPlan) => Promise<{ ok: true } | { ok: false; error: string }>) => {
    setReport([]);
    startTransition(async () => {
      const failures: string[] = [];
      let done = 0;
      for (const plan of targets) {
        const result = await act(plan);
        if (result.ok) done += 1;
        else failures.push(`${plan.title}: ${result.error}`);
      }
      if (!failures.length) { dialog?.close(); router.refresh(); return; }
      setReport([`Đã xử lý ${done}/${targets.length} phiếu.`, ...failures]);
      if (done) router.refresh();
    });
  };

  return <>
    {decided.length > 0 && <button type="button" className={ui.action} disabled={pending}
      onClick={() => { setReason(""); setReport([]); withdrawDialog.current?.showModal(); }}>Hoàn duyệt</button>}
    {removable.length > 0 && <button type="button" className={ui.action} disabled={pending}
      onClick={() => { setReport([]); deleteDialog.current?.showModal(); }}><Trash size={15} aria-hidden="true" />Xóa</button>}

    <dialog ref={withdrawDialog} className={styles.dialog} aria-labelledby="bulk-withdraw-title"
      onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <form className={styles.detail} onSubmit={(event) => {
        event.preventDefault();
        if (applying.length && !reason.trim()) return;
        run(decided, withdrawDialog.current, (plan) => assignmentWithdrawAction(plan.id, plan.updatedAt, plan.active ? reason.trim() : undefined));
      }}>
        <h2 id="bulk-withdraw-title">Hoàn duyệt {decided.length} phiếu phân ca?</h2>
        {applying.length > 0 && <p>Các phiếu đang áp dụng sẽ ngừng áp dụng và lịch trở về bản trước nếu có.</p>}
        {decided.length > applying.length && <p>Các phiếu không duyệt sẽ trở về Chờ duyệt.</p>}
        {applying.length > 0 && <label className={styles.reasonLabel}>Lý do hoàn duyệt
          <textarea className="form-input" required maxLength={500} rows={3} value={reason} disabled={pending} onChange={(event) => setReason(event.target.value)} />
        </label>}
        {report.length > 0 && <ul role="alert">{report.map((line) => <li key={line}>{line}</li>)}</ul>}
        <div className={styles.actions}>
          <Button type="submit" variant="primary" disabled={pending || (applying.length > 0 && !reason.trim())}>Xác nhận hoàn duyệt</Button>
          <Button type="button" disabled={pending} onClick={() => withdrawDialog.current?.close()}>Hủy bỏ</Button>
        </div>
      </form>
    </dialog>

    <dialog ref={deleteDialog} className={styles.dialog} aria-labelledby="bulk-delete-title"
      onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <div className={styles.detail}>
        <h2 id="bulk-delete-title">Xóa {removable.length} phiếu phân ca?</h2>
        <p>Chỉ xóa các phiếu chưa duyệt đã chọn. Phiếu bị xóa không khôi phục được và quy trình duyệt đang mở sẽ bị hủy.</p>
        {report.length > 0 && <ul role="alert">{report.map((line) => <li key={line}>{line}</li>)}</ul>}
        <div className={styles.actions}>
          <Button type="button" variant="primary" disabled={pending}
            onClick={() => run(removable, deleteDialog.current, (plan) => assignmentDeleteAction(plan.id, plan.updatedAt))}>Xác nhận xóa</Button>
          <Button type="button" disabled={pending} onClick={() => deleteDialog.current?.close()}>Hủy bỏ</Button>
        </div>
      </div>
    </dialog>
  </>;
}
