"use client";

import { useId, useRef, useState } from "react";
import { useFloatingMenu } from "@/components/ui/form-controls";
import { MagnifyingGlass, X } from "@/lib/icons";
import { findPeople } from "@/lib/shift-schedule-filter";
import type { AssignmentOptions } from "@/lib/assignment-plan";
import styles from "./shift-assignment-form.module.css";

// Trial's "Nhân sự" box: type a name or a code to get the list; the X lets go of the person chosen.
export function AssignmentEmployeePicker({ label, value, employees, onChange, disabled }: { label: string; value?: string; employees: AssignmentOptions["employees"]; onChange: (id: string | undefined) => void; disabled: boolean }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const menuId = useId();
  const chosen = employees.find(({ id }) => id === value);
  const open = !chosen && !disabled && Boolean(query.trim());
  const matches = open ? findPeople(employees, query) : [];
  useFloatingMenu(open, root, menu);

  const search = (text: string) => { setQuery(text); setActive(-1); };
  const choose = (id: string) => { onChange(id); search(""); };
  const clear = () => { onChange(undefined); search(""); input.current?.focus(); };
  const move = (step: number) => {
    const next = active < 0 ? (step > 0 ? 0 : matches.length - 1) : (active + step + matches.length) % matches.length;
    setActive(next);
    menu.current?.children[next]?.scrollIntoView({ block: "nearest" });
  };

  return <div className={styles.person} ref={root}>
    <input ref={input} role="combobox" aria-label={label} aria-expanded={open} aria-controls={menuId} aria-autocomplete="list"
      aria-activedescendant={open && active >= 0 ? `${menuId}-${active}` : undefined} autoComplete="off" placeholder="Chọn nhân sự"
      value={chosen?.fullName ?? query} title={chosen?.fullName} readOnly={Boolean(chosen)} disabled={disabled}
      onChange={(event) => search(event.target.value)} onBlur={() => search("")}
      onKeyDown={(event) => {
        if (event.key === "Enter") { event.preventDefault(); if (matches[active]) choose(matches[active].id); }
        else if (event.key === "Escape") search("");
        else if (chosen && (event.key === "Backspace" || event.key === "Delete")) { event.preventDefault(); clear(); }
        else if (matches.length && (event.key === "ArrowDown" || event.key === "ArrowUp")) { event.preventDefault(); move(event.key === "ArrowDown" ? 1 : -1); }
      }} />
    {chosen ? <button type="button" aria-label={`Bỏ chọn ${chosen.fullName}`} disabled={disabled} onClick={clear}><X size={15} aria-hidden="true" /></button> : <MagnifyingGlass size={17} aria-hidden="true" />}
    {/* Pressing inside the list must not blur the box, or the list would close before the click. */}
    {open && <div ref={menu} id={menuId} role="listbox" aria-label="Chọn nhân sự" className={`form-select-menu form-menu-floating ${styles.personMenu}`} onMouseDown={(event) => event.preventDefault()}>
      {matches.map(({ id, fullName, code }, index) => <div key={id} id={`${menuId}-${index}`} role="option" aria-selected={index === active} title={code} onClick={() => choose(id)}>{fullName}</div>)}
      {!matches.length && <p>Không có kết quả nào</p>}
    </div>}
  </div>;
}
