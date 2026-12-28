"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ui from "@/components/attendance/timesheet.module.css";
import { ArrowBack } from "@/lib/icons";
import { assignmentWithdrawAction } from "@/lib/assignment-plan-actions";
import { ShiftPlanConfirm } from "./shift-plan-confirm";

export function ShiftPlanWithdraw({ id, updatedAt, onDone }: { id: string; updatedAt: string; onDone?: () => void }) {
  const router = useRouter();
  // Opened from a menu: no button of its own, and the caller hears when the dialog closes.
  const direct = Boolean(onDone);
  const [open, setOpen] = useState(direct);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const close = () => { setOpen(false); onDone?.(); };

  return <>
    {!direct && <button type="button" className={ui.action} onClick={() => { setError(""); setOpen(true); }}><ArrowBack size={15} aria-hidden="true" />Hoàn duyệt</button>}
    {open && <ShiftPlanConfirm message="Bạn có chắc muốn hoàn duyệt không?" busy={pending} errors={error ? [error] : []} onClose={close}
      onConfirm={() => {
        setError("");
        startTransition(async () => {
          const result = await assignmentWithdrawAction(id, updatedAt);
          if (!result.ok) { setError(result.error); return; }
          close();
          router.refresh();
        });
      }} />}
  </>;
}
