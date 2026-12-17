"use client";

import { useId, useRef } from "react";
import { HelpCircle } from "@/lib/icons";
import css from "./field-hint.module.css";

// The [?] next to a field label. The text is a popover so that a scrolling dialog cannot cut it off.
export function FieldHint({ label, text }: { label: string; text: string }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLSpanElement>(null);

  const show = () => {
    const anchor = button.current?.getBoundingClientRect();
    const element = tip.current;
    if (!anchor || !element) return;
    if (!element.matches(":popover-open")) element.showPopover();
    const { width, height } = element.getBoundingClientRect();
    const edge = 8;
    element.style.left = `${Math.max(edge, Math.min(anchor.left + anchor.width / 2 - width / 2, window.innerWidth - width - edge))}px`;
    element.style.top = `${anchor.top - height - 4 >= edge ? anchor.top - height - 4 : anchor.bottom + 4}px`;
  };
  const hide = () => {
    if (tip.current?.matches(":popover-open")) tip.current.hidePopover();
  };

  return (
    <>
      <button ref={button} type="button" className={css.trigger} aria-label={`Giải thích ${label}`} aria-describedby={id} onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide} onClick={show}>
        <HelpCircle size={13} aria-hidden="true" />
      </button>
      <span ref={tip} id={id} role="tooltip" popover="manual" className={css.tip}>{text}</span>
    </>
  );
}
