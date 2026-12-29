"use client";
import { useEffect, useId, useRef, useState } from "react";
import { CaretDown, X } from "@/lib/icons";
import { FormCheckbox, useFloatingMenu } from "@/components/ui/form-controls";
import styles from "./shift-assignment-form.module.css";
import { bindAssignmentPickerDismissal } from "./assignment-picker-dismissal";
export function AssignmentMultiSelect({ label, placeholder, options, value, onChange, disabled, shifts = false, plainList = false }: { plainList?: boolean; label: string; placeholder?: string; options: Array<{ value: string; label: string; description?: string; chipLabel?: string }>; value: string[]; onChange: (value: string[]) => void; disabled?: boolean; shifts?: boolean }) {
  const [open, setOpen] = useState(false); const [search, setSearch] = useState("");
  const anchor = useRef<HTMLDivElement>(null); const menu = useRef<HTMLDivElement>(null); const trigger = useRef<HTMLButtonElement>(null); const id = useId();
  useFloatingMenu(open, anchor, menu, undefined);
  useEffect(() => {
    if (!open) return;
    const root = anchor.current;
    if (!root) return;
    return bindAssignmentPickerDismissal(document, root, () => setOpen(false), () => trigger.current?.focus());
  }, [open]);
  const toggle = (key: string) => {
    const specials = ["off", "cancel", "auto"];
    onChange(value.includes(key) ? value.filter(v => v !== key) : shifts && specials.includes(key) ? [key] : [...(shifts ? value.filter(v => !specials.includes(v)) : value), key]);
  };
  return <div className={plainList ? styles.plainList : styles.multiSelect} ref={anchor}>
    <div className={styles.chipControl}>
      <div className={styles.chips}>{value.map(v => <span key={v}>{(option => option?.chipLabel ?? option?.label ?? v)(options.find(o => o.value === v))}<button type="button" aria-label={`Bỏ ${options.find(o => o.value === v)?.label ?? v}`} disabled={disabled} onClick={() => toggle(v)}><X size={12} /></button></span>)}</div>
      <button ref={trigger} type="button" aria-label={label} aria-expanded={open} aria-controls={id} disabled={disabled} onClick={() => setOpen(v => !v)}>{!value.length && <span data-placeholder>{placeholder ?? (shifts ? "Chọn ca" : label)}</span>}<CaretDown size={15} /></button>
    </div>
    {open ? <div className={styles.multiMenu} ref={menu} id={id} role="group" aria-label={label}><input autoFocus type="search" aria-label={`Tìm ${label.toLowerCase()}`} placeholder={plainList ? "Tìm kiếm..." : "Tìm kiếm"} value={search} onChange={e => setSearch(e.target.value)} />{options.filter(o => `${o.label} ${o.description ?? ""}`.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi"))).map(o => plainList ?
      <button type="button" key={o.value} aria-pressed={value.includes(o.value)} disabled={disabled} onClick={()=>toggle(o.value)}>{o.label}</button> :
      <div key={o.value}><FormCheckbox checked={value.includes(o.value)} label={<span>{o.label}{o.description ? <small>{o.description}</small> : null}</span>} onChange={() => toggle(o.value)} /></div>)}{!plainList && <button className="text-button" type="button" onClick={() => { setOpen(false); trigger.current?.focus(); }}>XONG</button>}</div> : null}
  </div>;
}
