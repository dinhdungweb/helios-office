"use client";

import { useEffect, useId, useRef, useState } from "react";
import { bindAssignmentPickerDismissal } from "@/components/hcns/assignment-picker-dismissal";
import { useFloatingMenu } from "@/components/ui/form-controls";
import { filterFormulaTargets, type formulaTarget } from "@/lib/attendance-template-keyword-docs";
import { CaretDown, X } from "@/lib/icons";
import css from "./attendance-template.module.css";

type Target = ReturnType<typeof formulaTarget>;
type Props = {
  line: number;
  options: Target[];
  value?: string;
  onSelect: (target?: Target) => void;
};

export function FormulaTargetPicker({ line, options, value, onSelect }: Props) {
  const id = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const open = query !== null;
  const selected = options.find(option => option.value === value);
  const choices = filterFormulaTargets(options, query ?? "");
  const active = choices[index];
  useFloatingMenu(open, anchor, menu);
  useEffect(() => {
    if (open && anchor.current) {
      return bindAssignmentPickerDismissal(document, anchor.current, () => setQuery(null), () => input.current?.focus());
    }
  }, [open]);
  useEffect(() => {
    if (open) menu.current?.children[index]?.scrollIntoView({ block: "nearest" });
  }, [open, index, query]);

  function show() {
    if (open) return;
    setQuery("");
    setIndex(selected ? options.indexOf(selected) : 0);
  }
  function choose(target?: Target) {
    setQuery(null);
    input.current?.focus();
    onSelect(target);
  }

  return <div ref={anchor} className={css.templatePicker}>
    <input ref={input} className={css.targetInput} role="combobox" autoComplete="off"
      aria-label={`Tên cột/ô dòng ${line}`} aria-autocomplete="list" aria-expanded={open}
      aria-controls={open ? id : undefined} aria-activedescendant={open && active ? id + "-" + index : undefined}
      placeholder={open ? "Tìm theo tên hoặc mã" : "Tên cột/ô"}
      value={query ?? selected?.label ?? value ?? ""} title={selected?.label}
      onClick={show} onChange={event => { setQuery(event.target.value); setIndex(0); }}
      onFocus={event => event.currentTarget.select()}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === "ArrowDown" || event.key === "ArrowUp") {
          event.preventDefault();
          if (!open) show();
          else if (choices.length) setIndex((index + (event.key === "ArrowDown" ? 1 : -1) + choices.length) % choices.length);
        } else if (open && event.key === "Enter") {
          event.preventDefault();
          if (active) choose(active);
        } else if (event.key === "Tab") setQuery(null);
      }}/>
    {value && !open
      ? <button type="button" className={css.targetClear} aria-label={`Bỏ lựa chọn tên cột dòng ${line}`} onClick={() => choose()}><X size={15}/></button>
      : <CaretDown className={css.targetCaret} size={15} aria-hidden="true"/>}
    {open && <div id={id} ref={menu} role="listbox" aria-label="Tên cột/ô"
      className={`form-select-menu form-menu-floating ${css.templatePickerMenu}`}>
      {choices.map((option, i) => <button key={option.value} type="button" tabIndex={-1}
        id={id + "-" + i} role="option" aria-selected={option.value === value}
        className={css.pickerOption} data-active={i === index || undefined}
        onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}>
        <span>{option.label}</span><small>{option.value}</small>
      </button>)}
      {!choices.length && <p className={css.pickerEmpty} role="status">Không tìm thấy kết quả.</p>}
    </div>}
  </div>;
}
