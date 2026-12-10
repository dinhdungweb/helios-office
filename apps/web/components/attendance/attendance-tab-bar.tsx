"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { Route } from "next";
import { ModalDialog } from "@/components/ui/primitives";
import { FormSwitch } from "@/components/ui/form-controls";
import { DotsThreeVertical, List, Lock, MagicWand } from "@/lib/icons";
import { useAttendanceToolsMenu } from "./attendance-tools-menu";
import styles from "./attendance-tab-bar.module.css";

// AT-57: 1Office's list pages open with a ≡ button: the page's tabs, then "Tùy chỉnh" — a "Tùy chỉnh tabs …"
// dialog to reorder tabs (drag handle) and switch each one on or off the tab bar, with MẶC ĐỊNH / CẬP NHẬT.
// The choice is a per-browser view preference (localStorage), like the list column choices.
export type AttendanceTab = { key: string; label: string; href: Route };
type Layout = { order: string[]; hidden: string[] };

const listeners = new Set<() => void>();
const layoutStore = {
  subscribe(notify: () => void) {
    listeners.add(notify);
    window.addEventListener("storage", notify);
    return () => { listeners.delete(notify); window.removeEventListener("storage", notify); };
  },
  read: (key: string) => (typeof window === "undefined" ? null : window.localStorage.getItem(key)),
  write(key: string, value: Layout | null) {
    if (value) window.localStorage.setItem(key, JSON.stringify(value));
    else window.localStorage.removeItem(key);
    listeners.forEach((notify) => notify());
  }
};

function parse(raw: string | null, tabs: readonly AttendanceTab[]): Layout {
  const keys = tabs.map((tab) => tab.key);
  try {
    const value = raw ? (JSON.parse(raw) as Partial<Layout>) : {};
    const order = [...(value.order ?? []).filter((key) => keys.includes(key)), ...keys.filter((key) => !(value.order ?? []).includes(key))];
    const hidden = (value.hidden ?? []).filter((key) => keys.includes(key));
    return { order, hidden: hidden.length >= keys.length ? [] : hidden };
  } catch {
    return { order: keys, hidden: [] };
  }
}

// barless: a page without tabs (1Office "Tự động chấm công") shows only the ≡ button.
export function AttendanceTabBar({ storageKey, title, tabs, active, barless = false }: { storageKey: string; title: string; tabs: readonly AttendanceTab[]; active?: string; barless?: boolean }) {
  const key = `helios.attendance.tabs.${storageKey}`;
  const raw = useSyncExternalStore(layoutStore.subscribe, () => layoutStore.read(key), () => null);
  const layout = parse(raw, tabs);
  const ordered = layout.order.map((id) => tabs.find((tab) => tab.key === id)!).filter(Boolean);
  // The open tab always stays on the bar, so the page never loses its own heading.
  const shown = ordered.filter((tab) => tab.key === active || !layout.hidden.includes(tab.key));
  const { ref: menuRef, onAction } = useAttendanceToolsMenu();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<Layout>(layout);
  const dragged = useRef<string | null>(null);

  const openDialog = () => { setDraft(layout); dialog.current?.showModal(); };
  const move = (from: string, to: string) => setDraft((current) => {
    const order = current.order.filter((id) => id !== from);
    order.splice(order.indexOf(to), 0, from);
    return { ...current, order };
  });
  const toggle = (id: string, on: boolean) => setDraft((current) => ({ ...current, hidden: on ? current.hidden.filter((item) => item !== id) : [...current.hidden, id] }));
  const visibleCount = draft.order.filter((id) => !draft.hidden.includes(id)).length;

  return <div className={styles.bar}>
    <details className={styles.menu} ref={menuRef} onClick={onAction}>
      <summary aria-label="Danh sách tab" title="Danh sách tab"><List size={18} aria-hidden="true" /></summary>
      <div className={styles.popover} role="menu">
        {ordered.map((tab) => <Link key={tab.key} role="menuitem" href={tab.href} aria-current={tab.key === active ? "page" : undefined}>{tab.label}</Link>)}
        {ordered.length ? <hr /> : null}
        <button type="button" role="menuitem" onClick={openDialog}><MagicWand size={16} aria-hidden="true" />Tùy chỉnh</button>
      </div>
    </details>
    {shown.length && !barless ? <nav className={styles.tabs} aria-label={title}>
      {shown.map((tab) => <Link key={tab.key} href={tab.href} aria-current={tab.key === active ? "page" : undefined}>{tab.label}</Link>)}
    </nav> : null}
    <ModalDialog ref={dialog} className={styles.dialog} title={`Tùy chỉnh tabs ${title}`} onCloseRequest={() => dialog.current?.close()}>
      <ul className={styles.rows}>
        {draft.order.map((id) => {
          const tab = tabs.find((item) => item.key === id);
          if (!tab) return null;
          const on = !draft.hidden.includes(id);
          const locked = on && visibleCount === 1;
          return <li key={id} draggable onDragStart={() => { dragged.current = id; }} onDragOver={(event) => event.preventDefault()} onDrop={() => { if (dragged.current && dragged.current !== id) move(dragged.current, id); dragged.current = null; }}>
            <DotsThreeVertical className={styles.handle} size={16} aria-hidden="true" />
            <span>{tab.label}</span>
            {locked ? <Lock className={styles.lock} size={15} aria-label="Phải còn ít nhất một tab trên thanh" /> : null}
            <FormSwitch label={<span className="sr-only">Hiện {tab.label} trên thanh tab</span>} checked={on} disabled={locked} onChange={(event) => toggle(id, event.target.checked)} />
          </li>;
        })}
      </ul>
      <div className={styles.footer}>
        <button type="button" className={styles.reset} onClick={() => { layoutStore.write(key, null); dialog.current?.close(); }}>MẶC ĐỊNH</button>
        <button type="button" className="primary-button" onClick={() => { layoutStore.write(key, draft); dialog.current?.close(); }}>CẬP NHẬT</button>
      </div>
    </ModalDialog>
  </div>;
}
