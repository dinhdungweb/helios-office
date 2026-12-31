"use client";

import { useEffect, useRef, useState, type HTMLAttributes } from "react";
import { DotsThreeVertical } from "@/lib/icons";
import styles from "./toolbar-menu.module.css";

// These open something of their own, so the menu has to stay open under them.
const keepsOpen = "form, dialog, fieldset, [role=dialog], [role=listbox], [aria-expanded], [aria-haspopup]";

/**
 * A toolbar's action group. On phones it folds into one ⋮ menu, as on the contract list.
 * Above that width it is the plain element it replaces.
 */
export function ToolbarMenu({ className, children, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Element;
      if (!menu.current?.contains(target) && !trigger.current?.contains(target) && !target.closest(".form-menu-floating")) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || menu.current?.querySelector("dialog[open]")) return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return <>
    <button type="button" className={styles.trigger} ref={trigger} aria-label="Thao tác" title="Thao tác" aria-expanded={open}
      onClick={() => setOpen(!open)}><DotsThreeVertical size={18} weight="duotone" aria-hidden="true" /></button>
    <div {...rest} className={`${className ?? styles.plain} ${styles.menu}`} ref={menu} data-open={open || undefined}
      onClick={(event) => {
        const control = (event.target as Element).closest("a, button");
        if (!control || !event.currentTarget.contains(control)) return;
        if (control.closest(".form-month-picker-grid") || !control.closest(keepsOpen)) setOpen(false);
      }}>{children}</div>
  </>;
}
