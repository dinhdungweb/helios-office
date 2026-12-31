"use client";

import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { CaretRight } from "@/lib/icons";

export function usePayrollRowMenu<Row>() {
  const popover = useRef<HTMLDivElement>(null);
  const anchor = useRef<HTMLElement>(null);
  const [menu, setMenu] = useState<{ row: Row; x: number; y: number } | null>(null);

  useLayoutEffect(() => {
    const panel = popover.current;
    if (!menu || !panel) return;
    panel.style.left = `${Math.max(8, Math.min(menu.x, window.innerWidth - panel.offsetWidth - 8))}px`;
    panel.style.top = `${Math.max(8, Math.min(menu.y, window.innerHeight - panel.offsetHeight - 8))}px`;
  }, [menu]);

  useEffect(() => {
    if (!menu || !popover.current) return;
    popover.current.querySelector<HTMLElement>("button, a")?.focus({ preventScroll: true });
    const dismiss = (event: PointerEvent) => {
      if (!popover.current?.contains(event.target as Node)) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenu(null);
      anchor.current?.focus();
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);

  function open(event: MouseEvent<HTMLElement>, row: Row, context: boolean) {
    event.preventDefault();
    const trigger = event.currentTarget;
    const bounds = trigger.getBoundingClientRect();
    anchor.current = context ? trigger.querySelector("button") ?? trigger.querySelector("a") : trigger;
    const x = context && event.clientX ? event.clientX : bounds.right - 200;
    const y = context && event.clientY ? event.clientY : bounds.bottom;
    setMenu({ row, x, y });
  }

  return { menu, popover, anchor, open, close: () => setMenu(null) };
}

export function PayrollRowMenu({ controller, label, children }: {
  controller: Pick<ReturnType<typeof usePayrollRowMenu<unknown>>, "menu" | "popover">;
  label: string; children: ReactNode;
}) {
  const { menu, popover } = controller;
  return menu ? createPortal(
    <div ref={popover} className="payroll-template-row-menu" role="group" aria-label={label}
      style={{ position: "fixed", maxHeight: "calc(100dvh - 16px)", overflowY: "auto" }}>
      {children}
    </div>, document.body
  ) : null;
}

export function PayrollRowSubmenu({ icon, label, className, children }: { icon: ReactNode; label: string; className?: string; children: ReactNode }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    const element = panel.current;
    const bounds = trigger.current?.getBoundingClientRect();
    if (!open || !element || !bounds) return;
    const right = bounds.right + 4;
    const left = right + element.offsetWidth + 8 > window.innerWidth ? bounds.left - element.offsetWidth - 4 : right;
    element.style.left = `${Math.max(8, left)}px`;
    element.style.top = `${Math.max(8, Math.min(bounds.top, window.innerHeight - element.offsetHeight - 8))}px`;
  }, [open]);

  return <div onPointerEnter={(event) => { if (event.pointerType === "mouse") setOpen(true); }}
    onPointerLeave={(event) => { if (event.pointerType === "mouse") setOpen(false); }}
    onKeyDown={(event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      setOpen(event.key === "ArrowRight");
      if (event.key === "ArrowLeft") trigger.current?.focus();
      else requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("button:not(:disabled), a")?.focus());
    }}>
    <button type="button" className={className} ref={trigger} aria-expanded={open} style={{ width: "100%" }}
      onClick={(event) => setOpen((value) => event.detail && window.matchMedia("(hover: hover)").matches ? true : !value)}>
      {icon}{label}<CaretRight size={14} aria-hidden="true" style={{ marginInlineStart: "auto" }} />
    </button>
    {open && <div ref={panel} className="payroll-template-row-menu" role="group" aria-label={label} style={{ position: "fixed" }}>{children}</div>}
  </div>;
}
