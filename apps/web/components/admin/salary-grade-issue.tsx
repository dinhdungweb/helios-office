"use client";

import { useId, useRef, useState } from "react";
import { useFloatingMenu } from "@/components/ui/form-controls";
import css from "./salary-grade-io.module.css";

export function GradeIssue({ messages, skipped = false }: { messages: string[]; skipped?: boolean }) {
  const id = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const tooltip = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useFloatingMenu(open, anchor, tooltip, 320);
  return <div ref={anchor} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}
    onBlur={() => setOpen(false)} onKeyDown={e => {if (e.key === "Escape") setOpen(false);}}>
    <button type="button" className={css.issue} data-skipped={skipped} aria-expanded={open} aria-describedby={open ? id : undefined}
      onFocus={() => setOpen(true)} onClick={() => setOpen(true)}>{skipped ? "Bỏ qua" : "Lỗi (" + messages.length + ")"}</button>
    {open && <div className={css.tooltip} role="tooltip" id={id} ref={tooltip}>
      {messages.map((message, index) => <div key={index}>{message}</div>)}
    </div>}
  </div>;
}
