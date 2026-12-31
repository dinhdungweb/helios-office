"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle, Info, WarningCircle, X } from "@/lib/icons";
import css from "./page-toasts.module.css";

export type PageNotice = { id: string; tone: "info" | "success" | "error"; title?: string; text?: string };

const ICONS = { info: Info, success: CheckCircle, error: WarningCircle };

// Errors stay until closed, because they explain what is missing on the page. The rest fade out.
function Toast({ notice, onClose }: { notice: PageNotice; onClose: (id: string) => void }) {
  const { id, tone, title, text } = notice;
  useEffect(() => {
    if (tone === "error") return;
    const timer = window.setTimeout(() => onClose(id), 6000);
    return () => window.clearTimeout(timer);
  }, [id, onClose, tone]);
  const Icon = ICONS[tone];
  return (
    <div className={`${css.toast} ${css[tone] ?? ""}`} role={tone === "error" ? "alert" : "status"}>
      <Icon size={20} aria-hidden="true" />
      <div>
        {title && <strong>{title}</strong>}
        {text}
      </div>
      <button type="button" aria-label="Đóng thông báo" onClick={() => onClose(id)}>
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}

// Notices of a page as toasts, so they never push its content down.
export function PageToasts({ items }: { items: PageNotice[] }) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [mounted, setMounted] = useState(false);
  const [close] = useState(() => (id: string) => setClosed((ids) => new Set(ids).add(id)));
  useEffect(() => {
    const frame = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const visible = items.filter((item) => !closed.has(item.id));
  if (!mounted || !visible.length) return null;
  return createPortal(
    <div className={css.stack}>
      {visible.map((item) => <Toast key={item.id} notice={item} onClose={close} />)}
    </div>,
    document.body
  );
}
