"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ui from "@/components/attendance/timesheet.module.css";
import { Button } from "@/components/ui/primitives";
import { ArrowBack, Trash } from "@/lib/icons";
import { assignmentDeleteAction, assignmentWithdrawAction } from "@/lib/assignment-plan-actions";
import type { PlanDecision } from "@/lib/shift-planning";
import { ShiftPlanDecide } from "./shift-plan-decide";
import styles from "./shift-planning.module.css";

export type BulkPlan = { id: string; title: string; updatedAt: string; active: boolean; deletable: boolean; rejected: boolean; decision: PlanDecision | null };

// AT-58 theo Trial: thanh thao tác của các phiếu đã chọn có Duyệt (phiếu đang chờ mình), Hoàn duyệt (phiếu đã duyệt, không duyệt)
// và Xóa (phiếu chưa duyệt). Mỗi phiếu vẫn qua đúng kiểm tra quyền và kỳ công của API.
export function ShiftPlanBulkActions({ plans }: { plans: BulkPlan[] }) {
  const router = useRouter();
  const withdrawDialog = useRef<HTMLDialogElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const [report, setReport] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const applying = plans.some(({ active }) => active);
  const decidable = plans.flatMap(({ title, decision }) => decision ? [{ title, decision }] : []);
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
    {decidable.length > 0 && <ShiftPlanDecide plans={decidable} />}
    {decided.length > 0 && <button type="button" className={ui.action} disabled={pending}
      onClick={() => { setReport([]); withdrawDialog.current?.showModal(); }}><ArrowBack size={15} aria-hidden="true" />Hoàn duyệt</button>}
    {removable.length > 0 && <button type="button" className={ui.action} disabled={pending}
      onClick={() => { setReport([]); deleteDialog.current?.showModal(); }}><Trash size={15} aria-hidden="true" />Xóa</button>}

    <dialog ref={withdrawDialog} className={styles.dialog} aria-labelledby="bulk-withdraw-title"
      onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <form className={styles.detail} onSubmit={(event) => {
        event.preventDefault();
        run(decided, withdrawDialog.current, (plan) => assignmentWithdrawAction(plan.id, plan.updatedAt));
      }}>
        <h2 id="bulk-withdraw-title">Hoàn duyệt {decided.length} phiếu phân ca?</h2>
        <p>Bạn có chắc muốn hoàn duyệt không?{applying && " Các phiếu đang áp dụng sẽ ngừng áp dụng và lịch trở về bản trước nếu có."}</p>
        {report.length > 0 && <ul role="alert">{report.map((line) => <li key={line}>{line}</li>)}</ul>}
        <div className={styles.actions}>
          <Button type="submit" variant="primary" disabled={pending}>Xác nhận hoàn duyệt</Button>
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
