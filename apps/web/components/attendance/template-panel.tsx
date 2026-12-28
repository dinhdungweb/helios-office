"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import type { Route } from "next";
import { X } from "@/lib/icons";
import css from "./template-panel.module.css";

export function TemplatePanel({ split, closeHref, children, detail, fill = false, label = "Xem nhanh bảng chấm công" }: {
  fill?: boolean; label?: string; split: boolean; closeHref: Route; children: ReactNode; detail?: ReactNode;
}) {
  const [width, setWidth] = useState(43.25);
  const root = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLAnchorElement>(null);
  const open = Boolean(detail);
  useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector('dialog[open],details[open], [aria-expanded="true"][aria-haspopup="listbox"]')) return;
      close.current?.click();
    };
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("keydown", escape);
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);
  return <div ref={root} className={`${open && split ? css.split : css.plain}${fill ? ` ${css.fill}` : ""}`}
    style={open && split ? { gridTemplateColumns: width + "% 8px minmax(0,1fr)" } : undefined}>
    <div className={css.list}>{children}</div>
    {open && split && <div role="separator" tabIndex={0} className={css.separator} aria-orientation="vertical"
      aria-label="Điều chỉnh độ rộng danh sách" aria-valuemin={24} aria-valuemax={72} aria-valuenow={Math.round(width)}
      onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={e=>{
        const box = root.current?.getBoundingClientRect();
        if (box && e.currentTarget.hasPointerCapture(e.pointerId)) setWidth(Math.min(72,Math.max(24,(e.clientX-box.x)*100/box.width)));
      }}
      onKeyDown={e=>{
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        setWidth(Math.max(24,Math.min(72,width+(e.key==="ArrowRight"?2:-2))));
      }}/>}
    {open && <aside className={split ? css.side : css.slide} aria-label={label}>
      <Link ref={close} className={css.close} aria-label="Đóng khung chi tiết" href={closeHref} replace scroll={false}><X size={16}/></Link>
      {detail}
    </aside>}
  </div>;
}
