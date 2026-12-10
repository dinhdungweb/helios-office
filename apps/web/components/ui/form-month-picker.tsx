"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CalendarBlank, CaretDown } from "@/lib/icons";
import { FormInput } from "@/components/ui/primitives";
import { useFloatingMenu } from "@/components/ui/form-controls";

const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));

export function FormMonthPicker({
  label, currentYear, value, onChange, disabled, required = true, compact = false
}: { label: string; currentYear: number; value: string; onChange: (value: string) => void; disabled?: boolean; required?: boolean; compact?: boolean }) {
  const [year, setYear] = useState(currentYear);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const compactTrigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  useFloatingMenu(open, root, menu, 300);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  function showPicker() {
    const parsed = value.match(/^(?:0[1-9]|1[0-2])\/(20\d{2}|2100)$/);
    setYear(parsed ? Number(parsed[1]) : currentYear);
    setOpen(true);
  }

  return (
    <div className={`form-field form-month-picker${compact ? " is-compact" : ""}`} ref={root} onKeyDown={(event) => {
      if (event.key === "Escape" && open) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        (field.current ?? compactTrigger.current)?.focus();
      }
    }}>
      {!compact && <label htmlFor={id}>{label}</label>}
      {compact ? <button ref={compactTrigger} className="form-month-picker-trigger" type="button" aria-label={label} aria-expanded={open} aria-controls={`${id}-calendar`} disabled={disabled} onClick={(event) => { event.currentTarget.focus(); if (open) setOpen(false); else showPicker(); }}><CalendarBlank size={16} aria-hidden="true"/><span>{label}</span></button> : <div className="form-month-picker-input">
        <FormInput id={id} ref={field} value={value} placeholder="mm/yyyy" maxLength={7} disabled={disabled} required={required}
          pattern="(0[1-9]|1[0-2])/(20[0-9]{2}|2100)" onChange={(event) => onChange(event.target.value)}
          onClick={showPicker} />
        <button type="button" aria-label="Mở lịch chọn tháng" aria-expanded={open} aria-controls={`${id}-calendar`}
          disabled={disabled} onClick={(event) => { event.currentTarget.focus(); if (open) setOpen(false); else showPicker(); }}>
          <CalendarBlank size={18} aria-hidden="true" />
        </button>
      </div>}
      {open && (
        <div className="form-date-menu employee-date-menu form-menu-floating is-below" ref={menu} id={`${id}-calendar`}
          role="group" aria-label="Lịch chọn tháng">
          <header>
            <button type="button" aria-label="Năm trước" disabled={year === 2000} onClick={() => setYear(year - 1)}>
              <CaretDown size={18} aria-hidden="true" />
            </button>
            <strong aria-live="polite">{year}</strong>
            <button type="button" aria-label="Năm sau" disabled={year === 2100} onClick={() => setYear(year + 1)}>
              <CaretDown size={18} aria-hidden="true" />
            </button>
          </header>
          <div className="form-date-grid employee-date-grid form-month-picker-grid">
            {months.map((month) => {
              const next = `${month}/${year}`;
              const selected = next === value;
              return (
                <button key={month} type="button" aria-label={`Tháng ${Number(month)} năm ${year}`} aria-pressed={selected}
                  className={selected ? "is-active" : undefined} onClick={() => {
                    onChange(next);
                    setOpen(false);
                    (field.current ?? compactTrigger.current)?.focus();
                  }}>{Number(month)}</button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
