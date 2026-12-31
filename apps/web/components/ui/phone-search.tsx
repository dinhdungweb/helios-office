"use client";

import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { MagnifyingGlass, X } from "@/lib/icons";
import styles from "./phone-search.module.css";

/**
 * A search box that folds into one icon on phones. The icon opens it across the bar it sits in,
 * so that bar has to be positioned. Above that width it is just the search box.
 */
export function PhoneSearch({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const nested = useRef(false);

  function show() {
    // Focus in the same tap, or iOS keeps the keyboard closed.
    flushSync(() => setOpen(true));
    bar.current?.querySelector<HTMLInputElement>("input:not([type=hidden])")?.focus();
  }
  function close() {
    flushSync(() => setOpen(false));
    trigger.current?.focus();
  }

  return <div className={styles.slot}>
    <button type="button" className={styles.trigger} ref={trigger} aria-label="Tìm kiếm" title="Tìm kiếm" aria-expanded={open}
      onClick={show}><MagnifyingGlass size={18} weight="duotone" aria-hidden="true" /></button>
    <div className={styles.bar} ref={bar} data-open={open || undefined}
      onSubmit={(event) => {
        // A form that holds its own panel may still have an error to show there.
        if (!(event.target as Element).querySelector('[role="dialog"]')) setOpen(false);
      }}
      onKeyDownCapture={() => {
        // The first Esc belongs to the advanced panel, if that is open.
        nested.current = Boolean(bar.current?.querySelector('[aria-expanded="true"], details[open], dialog[open], [role="dialog"]'));
      }}
      onKeyDown={(event) => {
        if (!open || nested.current || event.defaultPrevented) return;
        const target = event.target as HTMLInputElement;
        // A box that filters as you type has no form to submit.
        if (event.key === "Escape" || (event.key === "Enter" && target.type === "search" && !target.form)) close();
      }}>
      {children}
      <button type="button" className={styles.close} aria-label="Đóng tìm kiếm" onClick={close}><X size={18} aria-hidden="true" /></button>
    </div>
  </div>;
}
