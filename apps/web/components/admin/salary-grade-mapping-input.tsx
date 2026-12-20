"use client";

import { useId, useRef, useState } from "react";
import { useFloatingMenu } from "@/components/ui/form-controls";
import { FormInput, IconButton } from "@/components/ui/primitives";
import { CaretDown, X } from "@/lib/icons";
import css from "./salary-grade-io.module.css";

type Option = { value: string; label: string; required?: boolean };
type Props = {
  options: Option[]; value: string; placeholder: string; label: string;
  disabled: boolean; error?: string; onChange: (value: string) => void;
};

function caption(option: Option) {
  return option.required ? <span className={css.mandatory}>{option.label}<sup>*</sup></span> : option.label;
}

// The search lives inside the control. Keep the previous mapping until an option is chosen.
export function GradeMappingInput({ options, value, placeholder, label, disabled, error, onChange }: Props) {
  const id = useId();
  const anchor = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  useFloatingMenu(open, anchor, menu);
  const selected = options.find(item => item.value === value);
  const search = query.trim().toLocaleLowerCase("vi");
  const matches = search ? options.filter(item => item.label.toLocaleLowerCase("vi").includes(search)) : options;
  const optionId = (index: number) => id + "-opt-" + index;

  function close() {
    setOpen(false);
    setQuery("");
    setActive(-1);
  }

  function choose(next: string) {
    onChange(next);
    close();
    input.current?.focus({preventScroll: true});
  }

  return <div className={css.field}>
    <div className={css.combo} ref={anchor} data-invalid={!!error}>
      {selected && !query && <span className={css.selected} aria-hidden>{caption(selected)}</span>}
      <FormInput ref={input} role="combobox" autoComplete="off" aria-autocomplete="list" aria-label={label}
        aria-expanded={open} aria-controls={open ? id : undefined} aria-invalid={!!error}
        aria-describedby={error ? id + "-error" : undefined}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        disabled={disabled} placeholder={selected ? "" : placeholder}
        value={open ? query : selected?.label ?? ""} data-selected={!!selected && !query}
        onFocus={event => event.currentTarget.select()} onClick={() => setOpen(true)} onBlur={close}
        onChange={event => {setQuery(event.target.value); setOpen(true); setActive(-1);}}
        onKeyDown={event => {
          if (event.key === "Escape" && open) {event.preventDefault(); close();}
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setOpen(true);
            if (!matches.length) return;
            const down = event.key === "ArrowDown";
            const next = active < 0 ? (down ? 0 : matches.length - 1) :
              (active + (down ? 1 : -1) + matches.length) % matches.length;
            setActive(next);
            requestAnimationFrame(() => document.getElementById(optionId(next))?.scrollIntoView({block:"nearest"}));
          }
          if (event.key === "Enter") {
            event.preventDefault();
            if (!open) {setOpen(true); return;}
            const match = matches[active] ?? matches.find(item => item.label.toLocaleLowerCase("vi") === search)
              ?? (matches.length === 1 ? matches[0] : undefined);
            if (match) choose(match.value);
          }
        }}/>
      {selected ? <IconButton disabled={disabled} label={"Bỏ chọn " + label.toLocaleLowerCase("vi")}
        onClick={() => choose("")}><X size={16}/></IconButton> : <CaretDown size={16} aria-hidden/>}
      {open && <div id={id} ref={menu} role="listbox" aria-label={placeholder} className={css.options}
        onMouseDown={event => event.preventDefault()}>
        {matches.map((item,index) => <div role="option" id={optionId(index)} key={item.value}
          aria-selected={item.value === value} data-active={active === index} onClick={() => choose(item.value)}>
          {caption(item)}
        </div>)}
        {!matches.length && <p>Không có lựa chọn nào</p>}
      </div>}
    </div>
    {error && <small id={id+"-error"} role="alert">{error}</small>}
  </div>;
}
