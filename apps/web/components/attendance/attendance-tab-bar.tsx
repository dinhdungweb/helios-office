"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { Route } from "next";
import { ModalDialog } from "@/components/ui/primitives";
import { FormSwitch } from "@/components/ui/form-controls";
import { DotsThreeVertical, List, Lock, MagicWand, Trash } from "@/lib/icons";
import { AttendanceTabForm, type CustomAttendanceTab, type TabFilterConfig } from "./attendance-tab-form";
import { useAttendanceToolsMenu } from "./attendance-tools-menu";
import styles from "./attendance-tab-bar.module.css";

// AT-57: 1Office's list pages open with a ≡ button: the page's tabs, then "Tùy chỉnh" — a "Tùy chỉnh tabs …"
// dialog to reorder tabs (drag handle) and switch each one on or off the tab bar, with MẶC ĐỊNH / CẬP NHẬT.
// The choice is a per-browser view preference (localStorage), like the list column choices.
// "THÊM TAB" (given filterConfig) adds a tab with its own filter; those tabs are kept per account
// (user preference attendance.tabs.<key>) and open the base tab's link with ?ctab=<key>&filter=<json>.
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

const prefUrl = (storageKey: string) => `/api/user-preferences/attendance.tabs.${storageKey}`;
const isCustomTab = (value: unknown): value is CustomAttendanceTab => {
  const tab = value as CustomAttendanceTab;
  return !!tab && typeof tab.key === "string" && typeof tab.label === "string" && typeof tab.base === "string" && Array.isArray(tab.filter);
};

function customHref(tab: CustomAttendanceTab, tabs: readonly AttendanceTab[]) {
  const base = (tabs.find((item) => item.key === tab.base) ?? tabs[0])?.href ?? "";
  const [path, query = ""] = base.split("?");
  const params = new URLSearchParams(query);
  params.delete("page");
  params.set("ctab", tab.key);
  if (tab.filter.length) params.set("filter", JSON.stringify(tab.filter));
  else params.delete("filter");
  return `${path}?${params}` as Route;
}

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
export function AttendanceTabBar({ storageKey, title, tabs: pageTabs, active, barless = false, filterConfig }: { storageKey: string; title: string; tabs: readonly AttendanceTab[]; active?: string; barless?: boolean; filterConfig?: TabFilterConfig }) {
  const key = `helios.attendance.tabs.${storageKey}`;
  const raw = useSyncExternalStore(layoutStore.subscribe, () => layoutStore.read(key), () => null);
  const [custom, setCustom] = useState<CustomAttendanceTab[]>([]);
  const [adding, setAdding] = useState(false);
  useEffect(() => {
    if (!filterConfig) return;
    let live = true;
    void fetch(prefUrl(storageKey)).then((response) => (response.ok ? response.json() : null)).then((data: { value?: unknown } | null) => {
      if (live && Array.isArray(data?.value)) setCustom(data.value.filter(isCustomTab));
    }).catch(() => {});
    return () => { live = false; };
  }, [storageKey, filterConfig]);
  const tabs: AttendanceTab[] = [...pageTabs, ...custom.map((tab) => ({ key: tab.key, label: tab.label, href: customHref(tab, pageTabs) }))];
  const saveCustom = async (next: CustomAttendanceTab[]) => {
    const response = await fetch(prefUrl(storageKey), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value: next }) }).catch(() => null);
    if (!response?.ok) return "Không lưu được tab. Thử lại.";
    setCustom(next);
    return null;
  };
  const layout = parse(raw, tabs);
  const ordered = layout.order.map((id) => tabs.find((tab) => tab.key === id)!).filter(Boolean);
  // The open tab always stays on the bar, so the page never loses its own heading.
  const shown = ordered.filter((tab) => tab.key === active || !layout.hidden.includes(tab.key));
  const { ref: menuRef, onAction } = useAttendanceToolsMenu();
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState<Layout>(layout);
  const [removed, setRemoved] = useState<string[]>([]);
  const [dialogError, setDialogError] = useState("");
  const dragged = useRef<string | null>(null);

  const openDialog = () => { setDraft(layout); setRemoved([]); setDialogError(""); dialog.current?.showModal(); };
  const update = async () => {
    if (removed.length) {
      const failure = await saveCustom(custom.filter((tab) => !removed.includes(tab.key)));
      if (failure) return setDialogError(failure);
    }
    layoutStore.write(key, { order: draft.order.filter((id) => !removed.includes(id)), hidden: draft.hidden.filter((id) => !removed.includes(id)) });
    dialog.current?.close();
  };
  const move = (from: string, to: string) => setDraft((current) => {
    const order = current.order.filter((id) => id !== from);
    order.splice(order.indexOf(to), 0, from);
    return { ...current, order };
  });
  const toggle = (id: string, on: boolean) => setDraft((current) => ({ ...current, hidden: on ? current.hidden.filter((item) => item !== id) : [...current.hidden, id] }));
  const visibleCount = draft.order.filter((id) => !draft.hidden.includes(id) && !removed.includes(id)).length;

  return <div className={styles.bar}>
    <details className={styles.menu} ref={menuRef} onClick={onAction}>
      <summary aria-label="Danh sách tab" title="Danh sách tab"><List size={18} aria-hidden="true" /></summary>
      <div className={styles.popover} role="menu">
        {ordered.map((tab) => <Link key={tab.key} role="menuitem" href={tab.href} aria-current={tab.key === active ? "page" : undefined}>{tab.label}</Link>)}
        {ordered.length ? <hr /> : null}
        <button type="button" role="menuitem" onClick={openDialog}><MagicWand size={16} aria-hidden="true" />Tùy chỉnh</button>
      </div>
    </details>
    {shown.length && (!barless || custom.length) ? <nav className={styles.tabs} aria-label={title}>
      {shown.map((tab) => <Link key={tab.key} href={tab.href} aria-current={tab.key === active ? "page" : undefined}>{tab.label}</Link>)}
    </nav> : null}
    <ModalDialog ref={dialog} className={styles.dialog} title={`Tùy chỉnh tabs ${title}`} onCloseRequest={() => dialog.current?.close()}>
      <ul className={styles.rows}>
        {draft.order.map((id) => {
          const tab = tabs.find((item) => item.key === id);
          if (!tab || removed.includes(id)) return null;
          const own = custom.some((item) => item.key === id);
          const on = !draft.hidden.includes(id);
          const locked = on && visibleCount === 1;
          return <li key={id} draggable onDragStart={() => { dragged.current = id; }} onDragOver={(event) => event.preventDefault()} onDrop={() => { if (dragged.current && dragged.current !== id) move(dragged.current, id); dragged.current = null; }}>
            <DotsThreeVertical className={styles.handle} size={16} aria-hidden="true" />
            <span>{tab.label}</span>
            {own && id !== active ? <button type="button" className={styles.iconButton} aria-label={`Xóa tab ${tab.label}`} title="Xóa tab" onClick={() => setRemoved((list) => [...list, id])}><Trash size={15} aria-hidden="true" /></button> : null}
            {locked ? <Lock className={styles.lock} size={15} aria-label="Phải còn ít nhất một tab trên thanh" /> : null}
            <FormSwitch label={<span className="sr-only">Hiện {tab.label} trên thanh tab</span>} checked={on} disabled={locked} onChange={(event) => toggle(id, event.target.checked)} />
          </li>;
        })}
      </ul>
      {dialogError ? <p className="account-dialog-error" role="alert">{dialogError}</p> : null}
      <div className={styles.footer}>
        <button type="button" className={styles.reset} onClick={() => { layoutStore.write(key, null); dialog.current?.close(); }}>MẶC ĐỊNH</button>
        <span className={styles.footerActions}>
          {filterConfig ? <button type="button" className="secondary-button" onClick={() => setAdding(true)}>THÊM TAB</button> : null}
          <button type="button" className="primary-button" onClick={() => void update()}>CẬP NHẬT</button>
        </span>
      </div>
    </ModalDialog>
    {adding && filterConfig ? <AttendanceTabForm title={title} tabs={pageTabs} config={filterConfig} onClose={() => setAdding(false)} onSave={async (tab) => {
      const failure = await saveCustom([...custom, tab]);
      if (!failure) setDraft((current) => ({ ...current, order: [...current.order, tab.key] }));
      return failure;
    }} /> : null}
  </div>;
}
