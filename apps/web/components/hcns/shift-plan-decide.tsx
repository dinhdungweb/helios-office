"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ui from "@/components/attendance/timesheet.module.css";
import { IconButton } from "@/components/ui/primitives";
import { Check, X } from "@/lib/icons";
import { assignmentApproveAction } from "@/lib/assignment-plan-actions";
import { bulkApprovalAction } from "@/lib/request-actions";
import type { PlanDecision } from "@/lib/shift-planning";
import styles from "./shift-planning.module.css";

export type DecidablePlan = { title: string; decision: PlanDecision };
const BATCH = 30; // the most one /approvals/bulk call takes

// "Duyệt" on the right-click menu, the slip and the ticked slips: one dialog approves or rejects.
export function ShiftPlanDecide({ plans, onDone }: { plans: DecidablePlan[]; onDone?: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [note, setNote] = useState("");
  const [report, setReport] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  // Opened from a menu: no button of its own, and the caller hears when the dialog closes.
  const direct = Boolean(onDone);
  useEffect(() => { if (direct) dialog.current?.showModal(); }, [direct]);

  // Without a workflow step there is nothing that could keep a rejection.
  const rejectable = plans.every(({ decision }) => "stepId" in decision);
  const decide = (action: "approve" | "reject") => {
    setReport([]);
    startTransition(async () => {
      const steps = plans.flatMap(({ title, decision }) => "stepId" in decision ? [{ title, decision }] : []);
      const titles = new Map(steps.map(({ title, decision }) => [decision.stepId, title]));
      const failures: string[] = [];
      let done = 0;
      for (const { title, decision } of plans) {
        if (!("planId" in decision)) continue;
        const result = await assignmentApproveAction(decision.planId, decision.updatedAt, note.trim() || undefined);
        if (result.ok) done += 1;
        else failures.push(`${title}: ${result.error}`);
      }
      for (let start = 0; start < steps.length; start += BATCH) {
        const result = await bulkApprovalAction(action, steps.slice(start, start + BATCH).map(({ decision }) => decision), note.trim() || undefined);
        if (!result.ok) { failures.push(result.error); break; }
        for (const item of result.data) {
          if (item.ok) done += 1;
          else failures.push(`${titles.get(item.stepId)}: ${item.reason}`);
        }
      }
      if (done) router.refresh();
      if (!failures.length) { dialog.current?.close(); return; }
      setReport(plans.length > 1 ? [`Đã xử lý ${done}/${plans.length} phiếu.`, ...failures] : failures);
    });
  };

  return <>
    {!direct && <button type="button" className={ui.action} onClick={() => { setNote(""); setReport([]); dialog.current?.showModal(); }}><Check size={15} aria-hidden="true" />Duyệt</button>}
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="decide-plan-title" onClose={onDone}
      onCancel={(event) => { if (pending) event.preventDefault(); }}>
      <form onSubmit={(event) => { event.preventDefault(); decide("approve"); }}>
        <header className={styles.dialogHeader}><h2 id="decide-plan-title">Duyệt Phân ca làm việc</h2>
          <IconButton type="button" label="Đóng" disabled={pending} onClick={() => dialog.current?.close()}><X size={16} aria-hidden="true" /></IconButton></header>
        <div className={styles.dialogBody}>
          <p>Duyệt {plans.length} phân ca làm việc đã chọn</p>
          <input className="form-input" aria-label="Ý kiến" placeholder="Thêm ý kiến hoặc để trống" autoFocus maxLength={2000} value={note} disabled={pending} onChange={(event) => setNote(event.target.value)} />
          {report.length > 0 && <ul role="alert" className={styles.dialogErrors}>{report.map((line) => <li key={line}>{line}</li>)}</ul>}
        </div>
        <div className={styles.dialogFooter}>
          <button type="submit" className="primary-button" disabled={pending}>DUYỆT</button>
          {rejectable && <button type="button" className="secondary-button" disabled={pending} onClick={() => decide("reject")}>KHÔNG DUYỆT</button>}
        </div>
      </form>
    </dialog>
  </>;
}
