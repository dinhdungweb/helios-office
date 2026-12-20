"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { CaretDown, CaretRight, GearSix, Package } from "@/lib/icons";
import css from "./salary-grade-navigation.module.css";

type Destination = { key: string; href: string; label: string };

function Links({ items, activeItem }: { activeItem?: string; items: readonly Destination[] }) {
  return items.map(item => (
    <a key={item.key} href={item.href} aria-current={item.key === activeItem ? "page" : undefined}>{item.label}</a>
  ));
}

function ObjectLinks({ label, items, active, activeItem, open, onOpen }: {
  label: string;
  items: readonly Destination[];
  active?: boolean;
  activeItem?: string;
  open: boolean;
  onOpen: (value: boolean) => void;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const enterPanel = useRef(false);

  useLayoutEffect(() => {
    const button = trigger.current;
    const menu = panel.current;
    if (!button || !menu || !open) return;
    const place = () => {
      const rect = button.getBoundingClientRect();
      menu.style.left = `${rect.right - 1}px`;
      menu.style.top = `${Math.max(8, Math.min(rect.top, window.innerHeight - menu.offsetHeight - 8))}px`;
    };
    place();
    if (enterPanel.current) menu.querySelector("a")?.focus();
    enterPanel.current = false;
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  return <div className={css.object}
    onPointerEnter={event => { if (event.pointerType === "mouse") onOpen(true); }}
    onPointerLeave={event => {
      if (event.pointerType === "mouse" && !panel.current?.contains(document.activeElement)) onOpen(false);
    }}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) onOpen(false); }}
    onKeyDown={event => {
      if (!open || (event.key !== "Escape" && event.key !== "ArrowLeft")) return;
      event.preventDefault();
      onOpen(false);
      trigger.current?.focus();
    }}>
    <button type="button" ref={trigger} className={active ? css.active : undefined}
      aria-expanded={open} aria-controls={id}
      onClick={event => {
        if (active && event.detail > 0 && window.matchMedia("(hover: hover)").matches) window.location.assign(items[0].href);
        else onOpen(!open);
      }}
      onKeyDown={event => {
        if (event.key !== "ArrowRight" && event.key !== "ArrowDown") return;
        event.preventDefault();
        if (open) panel.current?.querySelector("a")?.focus();
        else { enterPanel.current = true; onOpen(true); }
      }}>
      <span>{label}</span><CaretRight size={13} aria-hidden="true" />
    </button>
    <div ref={panel} id={id} hidden={!open} className={css.flyout}>
      <Links activeItem={activeItem} items={items} />
    </div>
  </div>;
}

export function SalaryGradeNavigation({ general, profile, contractLinks, activeItem }: {
  contractLinks: readonly Destination[];
  activeItem: string;
  general: readonly Destination[];
  profile: readonly Destination[];
}) {
  const [menu, setMenu] = useState<"profile" | "contract" | null>(null);
  return (
    <nav className={css.nav} aria-label="Điều hướng cài đặt nhân sự">
      <details>
        <summary><GearSix size={16} aria-hidden="true" /><span>Cài đặt chung</span><CaretDown size={16} aria-hidden="true" /></summary>
        <div className={css.items}><Links items={general} /></div>
      </details>
      <details open onToggle={event => { if (!event.currentTarget.open) setMenu(null); }}>
        <summary><Package size={16} aria-hidden="true" /><span>Cài đặt đối tượng</span><CaretDown size={16} aria-hidden="true" /></summary>
        <div className={css.items}>
          <ObjectLinks label="Hồ sơ nhân sự" items={profile} open={menu === "profile"} onOpen={value => setMenu(value ? "profile" : null)} />
          <ObjectLinks label="Hợp đồng lao động" items={contractLinks} activeItem={activeItem} active open={menu === "contract"} onOpen={value => setMenu(value ? "contract" : null)} />
          <a href="/apps/personnel-decision">Quyết định</a>
        </div>
      </details>
    </nav>
  );
}
