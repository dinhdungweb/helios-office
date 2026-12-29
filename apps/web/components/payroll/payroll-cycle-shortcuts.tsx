"use client";

import type { Route } from "next";
import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button, FormField, FormInput, IconButton, ModalDialog, ToolbarActions } from "@/components/ui/primitives";
import { GearSix, List, Trash } from "@/lib/icons";
import { payrollListKinds, type PayrollExportKind } from "@/lib/payroll-list-kinds";
import styles from "./payroll-list.module.css";

type Shortcut = { id: string; name: string; filters: string };
const filterKeys = ["q", "departments", "positions", "units", "status", "match"] as const;

type Shortcuts = {
  path: string;
  entries: Shortcut[];
  ready: boolean;
  write: (items: Shortcut[]) => Promise<void>;
};

const ShortcutsContext = createContext<Shortcuts | null>(null);
export const usePayrollShortcuts = () => useContext(ShortcutsContext);

function cleanFilters(filters: URLSearchParams) {
  const result = new URLSearchParams();
  for (const key of filterKeys) {
    const value = filters.get(key);
    if (value) result.set(key, value);
  }
  return result.toString();
}

export function PayrollCycleShortcuts({ kind = "cycles", children }: { kind?: PayrollExportKind; children: ReactNode }) {
  const { path, shortcuts } = payrollListKinds[kind];
  const endpoint = `/api/user-preferences/${shortcuts}`;
  const [entries, setEntries] = useState<Shortcut[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(endpoint, { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (!response.ok) return;
      const data = await response.json() as { value?: { entries?: unknown } };
      const available = Array.isArray(data.value?.entries) ? data.value.entries : [];
      setEntries(available.filter((entry): entry is Shortcut =>
        typeof entry?.id === "string" && typeof entry?.name === "string" && typeof entry?.filters === "string").slice(0, 10));
      setReady(true);
    }).catch(() => {});
    return () => controller.abort();
  }, [endpoint]);

  async function write(items: Shortcut[]) {
    const response = await fetch(endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ value: { entries: items } }) });
    if (!response.ok) throw new Error("Không lưu được lối tắt.");
    setEntries(items);
  }

  return <ShortcutsContext.Provider value={{ path, entries, ready, write }}>{children}</ShortcutsContext.Provider>;
}

export function PayrollSaveShortcut({ filters }: { filters: () => URLSearchParams }) {
  const shortcuts = usePayrollShortcuts();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { if (open) dialog.current?.showModal(); }, [open]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (!shortcuts?.ready || busy) return;
    const name = String(new FormData(event.currentTarget).get("name") ?? "").trim();
    const query = cleanFilters(filters());
    if (!name || !query) { setError("Nhập tên lối tắt và ít nhất một điều kiện tìm kiếm."); return; }
    if (shortcuts.entries.some((entry) => entry.name.toLocaleLowerCase("vi") === name.toLocaleLowerCase("vi"))) {
      setError("Tên lối tắt đã tồn tại."); return;
    }
    setBusy(true);
    setError("");
    try {
      await shortcuts.write([...shortcuts.entries, { id: crypto.randomUUID(), name, filters: query }]);
      dialog.current?.close();
    } catch {
      setError("Không lưu được lối tắt. Vui lòng thử lại.");
    } finally { setBusy(false); }
  }

  return <>
    <Button variant="primary" disabled={!shortcuts?.ready || shortcuts.entries.length >= 10} onClick={() => {
      setError("");
      setOpen(true);
    }}>Lưu vào lối tắt</Button>
    {open && createPortal(<ModalDialog title="Lưu vào lối tắt" className={styles.exportDialog} ref={dialog} onCloseRequest={() => { if (!busy) dialog.current?.close(); }}
      onClose={() => setOpen(false)} onKeyDown={(event) => event.stopPropagation()} onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <form onSubmit={save}>
        <div className={styles.exportFields}>
          <FormField label="Tên lối tắt"><FormInput name="name" required maxLength={64} disabled={busy} /></FormField>
          {error && <p role="alert">{error}</p>}
        </div>
        <ToolbarActions className={styles.exportFooter}>
          <Button disabled={busy} onClick={() => dialog.current?.close()}>Hủy bỏ</Button>
          <Button variant="primary" type="submit" isLoading={busy}>Cập nhật</Button>
        </ToolbarActions>
      </form>
    </ModalDialog>, document.body)}
  </>;
}

export function PayrollShortcutMenu({ baseHref, tabs }: { baseHref: Route; tabs: { label: string; href: Route }[] }) {
  const shortcuts = usePayrollShortcuts();
  const menu = useRef<HTMLDetailsElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove(id: string) {
    if (!shortcuts?.ready || busy) return;
    setError("");
    setBusy(true);
    try {
      await shortcuts.write(shortcuts.entries.filter((item) => item.id !== id));
    } catch {
      setError("Không xóa được lối tắt. Vui lòng thử lại.");
    } finally { setBusy(false); }
  }

  return <>
    <details className={styles.menu} ref={menu}>
      <summary aria-label="Danh sách lối tắt"><List size={16} aria-hidden="true" /></summary>
      <div className={`${styles.options} ${styles.commands}`}>
        {tabs.map(({ label, href }) => <Link key={label} href={href} onClick={() => { if (menu.current) menu.current.open = false; }}>{label}</Link>)}
        {shortcuts?.entries.map(({ id, name, filters }) => {
          const url = new URLSearchParams(baseHref.split("?")[1]);
          for (const [key, value] of new URLSearchParams(cleanFilters(new URLSearchParams(filters)))) url.set(key, value);
          return <Link key={id} href={`${shortcuts.path}?${url}` as Route} onClick={() => { if (menu.current) menu.current.open = false; }}>{name}</Link>;
        })}
        <button type="button" disabled={!shortcuts?.ready} onClick={() => {
          if (menu.current) menu.current.open = false;
          setError("");
          dialog.current?.showModal();
        }}><GearSix size={16} aria-hidden="true" /> Tùy chỉnh</button>
      </div>
    </details>
    <ModalDialog title="Tùy chỉnh lối tắt" className={styles.exportDialog} ref={dialog} onCloseRequest={() => { if (!busy) dialog.current?.close(); }}>
      <div className={styles.exportFields}>
        {shortcuts?.entries.length ? <ul className={styles.shortcutList}>{shortcuts.entries.map(({ id, name }) => <li key={id}>
          <span>{name}</span>
          <IconButton label={`Xóa lối tắt ${name}`} disabled={busy} onClick={() => void remove(id)}><Trash size={16} /></IconButton>
        </li>)}</ul> : <p>Chưa có lối tắt.</p>}
        {error && <p role="alert">{error}</p>}
      </div>
    </ModalDialog>
  </>;
}
