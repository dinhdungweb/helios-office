"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ui from "@/components/attendance/timesheet.module.css";
import { ArrowBack, Trash } from "@/lib/icons";
import { assignmentDeleteAction, assignmentWithdrawAction } from "@/lib/assignment-plan-actions";
import type { PlanDecision } from "@/lib/shift-planning";
import { ShiftPlanConfirm } from "./shift-plan-confirm";
import { ShiftPlanDecide } from "./shift-plan-decide";

export type BulkPlan = { id: string; title: string; updatedAt: string; active: boolean; deletable: boolean; rejected: boolean; decision: PlanDecision | null };

// AT-58 theo Trial: thanh thao tác của các phiếu đã chọn có Duyệt (phiếu đang chờ mình), Hoàn duyệt (phiếu đã duyệt, không duyệt)
// và Xóa (phiếu chưa duyệt). Mỗi phiếu vẫn qua đúng kiểm tra quyền và kỳ công của API.
export function ShiftPlanBulkActions({ plans }: { plans: BulkPlan[] }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState<"withdraw" | "delete" | null>(null);
  const [report, setReport] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();
  const decidable = plans.flatMap(({ title, decision }) => decision ? [{ title, decision }] : []);
  const decided = plans.filter(({ active, rejected }) => active || rejected);
  const removable = plans.filter(({ deletable }) => deletable);

  const run = (targets: BulkPlan[], act: (plan: BulkPlan) => Promise<{ ok: true } | { ok: false; error: string }>) => {
    setReport([]);
    startTransition(async () => {
      const failures: string[] = [];
      let done = 0;
      for (const plan of targets) {
        const result = await act(plan);
        if (result.ok) done += 1;
        else failures.push(`${plan.title}: ${result.error}`);
      }
      if (!failures.length) { setConfirming(null); router.refresh(); return; }
      setReport([`Đã xử lý ${done}/${targets.length} phiếu.`, ...failures]);
      if (done) router.refresh();
    });
  };

  return <>
    {decidable.length > 0 && <ShiftPlanDecide plans={decidable} />}
    {decided.length > 0 && <button type="button" className={ui.action} disabled={pending}
      onClick={() => { setReport([]); setConfirming("withdraw"); }}><ArrowBack size={15} aria-hidden="true" />Hoàn duyệt</button>}
    {removable.length > 0 && <button type="button" className={ui.action} disabled={pending}
      onClick={() => { setReport([]); setConfirming("delete"); }}><Trash size={15} aria-hidden="true" />Xóa</button>}

    {confirming && <ShiftPlanConfirm busy={pending} errors={report} onClose={() => setConfirming(null)}
      message={confirming === "withdraw" ? "Bạn có chắc muốn hoàn duyệt không?" : "Bạn có chắc muốn xóa bản ghi này"}
      onConfirm={() => confirming === "withdraw"
        ? run(decided, (plan) => assignmentWithdrawAction(plan.id, plan.updatedAt))
        : run(removable, (plan) => assignmentDeleteAction(plan.id, plan.updatedAt))} />}
  </>;
}
