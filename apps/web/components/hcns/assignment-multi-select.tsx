"use client";
import { useEffect, useId, useRef, useState } from "react";
import { CaretDown, X } from "@/lib/icons";
import { FormCheckbox, useFloatingMenu } from "@/components/ui/form-controls";
import styles from "./shift-assignment-form.module.css";
export function AssignmentMultiSelect({ label, options, value, onChange, disabled, shifts = false }: { label: string; options: Array<{ value: string; label: string; description?: string }>; value: string[]; onChange: (value: string[]) => void; disabled?: boolean; shifts?: boolean }) {
  const [open, setOpen] = useState(false); const [search, setSearch] = useState("");
  const anchor = useRef<HTMLDivElement>(null); const menu = useRef<HTMLDivElement>(null); const trigger = useRef<HTMLButtonElement>(null); const id = useId();
  useFloatingMenu(open, anchor, menu, undefined);
  useEffect(() => {
    if (!open) return;
    // Label clicks briefly blur the search before focusing their checkbox. Close on the next actual focus target instead.
    const outside = (event: Event) => { if (!anchor.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);
  const toggle = (key: string) => {
    const specials = ["off", "cancel", "auto"];
    onChange(value.includes(key) ? value.filter(v => v !== key) : shifts && specials.includes(key) ? [key] : [...(shifts ? value.filter(v => !specials.includes(v)) : value), key]);
  };
  return <div className={styles.multiSelect} ref={anchor}>
    <div className={styles.chipControl}>
      <div className={styles.chips}>{value.map(v => <span key={v}>{options.find(o => o.value === v)?.label ?? v}<button type="button" aria-label={`Bỏ ${options.find(o => o.value === v)?.label ?? v}`} disabled={disabled} onClick={() => toggle(v)}><X size={12} /></button></span>)}</div>
      <button ref={trigger} type="button" aria-label={label} aria-expanded={open} aria-controls={id} disabled={disabled} onClick={() => setOpen(v => !v)}>{!value.length ? (shifts ? "Chọn ca" : label) : ""}<CaretDown size={15} /></button>
    </div>
    {open ? <div className={styles.multiMenu} ref={menu} id={id} role="group" aria-label={label}><input autoFocus type="search" aria-label={`Tìm ${label.toLowerCase()}`} placeholder="Tìm kiếm" value={search} onChange={e => setSearch(e.target.value)} />{options.filter(o => `${o.label} ${o.description ?? ""}`.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi"))).map(o => <div key={o.value}><FormCheckbox checked={value.includes(o.value)} label={<span>{o.label}{o.description ? <small>{o.description}</small> : null}</span>} onChange={() => toggle(o.value)} /></div>)}<button className="text-button" type="button" onClick={() => { setOpen(false); trigger.current?.focus(); }}>XONG</button></div> : null}
  </div>;
}
