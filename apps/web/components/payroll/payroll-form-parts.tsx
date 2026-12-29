"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ModalDialog } from "@/components/ui/primitives";
import { HelpCircle } from "@/lib/icons";
import styles from "./payroll-form-parts.module.css";

export function PayrollHelp({ label, children, wide = false }: { label: string; children: ReactNode; wide?: boolean }) {
  const root = useRef<HTMLSpanElement>(null);
  const [place, setPlace] = useState<CSSProperties>();
  const open = Boolean(place);
  useEffect(() => {
    if (!open) return;
    const close = () => setPlace(undefined);
    const outside = (event: Event) => { if (!root.current?.contains(event.target as Node)) close(); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("scroll", outside, true);
    document.addEventListener("keydown", escape, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("scroll", outside, true);
      document.removeEventListener("keydown", escape, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  function toggle() {
    if (open || !root.current) return setPlace(undefined);
    const rect = root.current.getBoundingClientRect();
    const width = Math.min(wide ? 460 : 300, window.innerWidth - 16);
    const above = rect.top > 220 || rect.top > window.innerHeight - rect.bottom;
    setPlace({ width, left: Math.max(8, Math.min(rect.left - 20, window.innerWidth - width - 8)),
      ...(above ? { bottom: window.innerHeight - rect.top + 6, maxHeight: Math.min(380, rect.top - 14) }
        : { top: rect.bottom + 6, maxHeight: Math.min(380, window.innerHeight - rect.bottom - 14) }) });
  }

  return <span className={styles.help} ref={root}>
    <button type="button" aria-label={`Hướng dẫn: ${label}`} aria-expanded={open} onClick={toggle}><HelpCircle size={13} aria-hidden="true" /></button>
    {place && <span className={styles.helpText} role="note" style={place}>{children}</span>}
  </span>;
}

export function PayrollField({ label, required, help, empty, error, children }: {
  label: string; required?: boolean; help?: ReactNode; empty: boolean; error?: string; children: ReactNode;
}) {
  return <div className={styles.field} data-empty={empty || undefined} data-invalid={error ? true : undefined}>
    <span className={styles.fieldLabel}>
      <span className={styles.fieldText}>{label}{required && <em> *</em>}</span>
      {help && <PayrollHelp label={label}>{help}</PayrollHelp>}
    </span>
    {children}
    {error && <small className={styles.fieldError}>{error}</small>}
  </div>;
}

export function PayrollNotice({ messages, onClose }: { messages: string[]; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <ModalDialog ref={dialog} className={styles.notice} title="Thông báo" onCloseRequest={() => dialog.current?.close()} onClose={onClose}>
    {messages.length === 1 ? <p>{messages[0]}</p> : <ul>{messages.map((message, index) => <li key={index}>{message}</li>)}</ul>}
  </ModalDialog>;
}
