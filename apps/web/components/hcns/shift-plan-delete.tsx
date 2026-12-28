"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/primitives";
import { assignmentDeleteAction } from "@/lib/assignment-plan-actions";
import { SHIFT_PLANS_PATH } from "@/lib/shift-planning";
import { ShiftPlanConfirm } from "./shift-plan-confirm";

export function ShiftPlanDelete({ id, updatedAt, redirectToList, onDone }: { id: string; updatedAt: string; redirectToList?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const direct = Boolean(onDone);
  const [open, setOpen] = useState(direct);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const close = () => { setOpen(false); onDone?.(); };

  return <>
    {!direct && <Button type="button" onClick={() => { setError(""); setOpen(true); }}>Xóa</Button>}
    {open && <ShiftPlanConfirm message="Bạn có chắc muốn xóa bản ghi này" busy={pending} errors={error ? [error] : []} onClose={close}
      onConfirm={() => {
        setError("");
        startTransition(async () => {
          const result = await assignmentDeleteAction(id, updatedAt);
          if (!result.ok) { setError(result.error); return; }
          close();
          if (redirectToList) router.push(SHIFT_PLANS_PATH);
          else router.refresh();
        });
      }} />}
  </>;
}
