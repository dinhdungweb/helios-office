"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Clock } from "@/lib/icons";
import { useFloatingMenu } from "./form-controls";

const timePattern = "([01][0-9]|2[0-3]):[0-5][0-9]";
const validTime = new RegExp(`^${timePattern}$`);
const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, "0"));
const minutes = Array.from({ length: 60 }, (_, index) => String(index).padStart(2, "0"));

export function FormTimePicker({ ariaLabel, value, onValueChange, required = false }: {
  ariaLabel: string;
  value: string;
  onValueChange: (value: string) => void;
  required?: boolean;
}) {
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const clockRef = useRef<HTMLButtonElement>(null);
  const hourRef = useRef<HTMLSelectElement>(null);
  const [parts, setParts] = useState<{ hour: string; minute: string } | null>(null);
  const [draft, setDraft] = useState("");
  const isOpen = parts !== null;
  useFloatingMenu(isOpen, rootRef, menuRef, 248);

  useEffect(() => {
    if (!isOpen) return;
    hourRef.current?.focus();

    function dismiss(event: Event) {
      if (!rootRef.current?.contains(event.target as Node)) setParts(null);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [isOpen]);

  function apply(hour: string, minute: string) {
    setDraft("");
    onValueChange(`${hour}:${minute}`);
    setParts(null);
    clockRef.current?.focus();
  }

  return (
    <div className="form-time-picker" ref={rootRef} onKeyDown={(event) => {
      if (event.key === "Escape" && isOpen) {
        event.stopPropagation();
        setParts(null);
        clockRef.current?.focus();
      }
    }}>
      <input
        className="form-input"
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        autoComplete="off"
        placeholder="hh:mm"
        pattern={timePattern}
        title="Nhập giờ theo dạng 24 giờ, ví dụ 08:30"
        required={required}
        value={value || draft}
        onChange={(event) => {
          const typed = event.currentTarget.value.replace(/[^0-9:]/g, "").slice(0, 5);
          const next = /^\d{3,4}$/.test(typed) ? `${typed.slice(0, 2)}:${typed.slice(2)}` : typed;
          const valid = validTime.test(next);
          setDraft(valid ? "" : next);
          onValueChange(valid ? next : "");
        }}
      />
      <button
        ref={clockRef}
        className="icon-button form-time-trigger"
        type="button"
        aria-label={`Mở bộ chọn giờ: ${ariaLabel}`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={() => {
          if (isOpen) setParts(null);
          else {
            const [hour = "00", minute = "00"] = value ? value.split(":") : [];
            setParts({ hour, minute });
          }
        }}
      >
        <Clock size={16} aria-hidden="true" />
      </button>
      {parts && (
        <div className="form-time-menu form-menu-floating" role="dialog" ref={menuRef} id={menuId} aria-label={ariaLabel}>
          <div className="form-time-columns">
            <label>
              Giờ
              <select aria-label="Giờ" ref={hourRef} size={5} value={parts.hour} onChange={(event) => setParts({ ...parts, hour: event.target.value })}>
                {hours.map((hour) => <option key={hour}>{hour}</option>)}
              </select>
            </label>
            <label>
              Phút
              <select aria-label="Phút" size={5} value={parts.minute} onChange={(event) => setParts({ ...parts, minute: event.target.value })}>
                {minutes.map((minute) => <option key={minute}>{minute}</option>)}
              </select>
            </label>
          </div>
          <button type="button" className="primary-button" onClick={() => apply(parts.hour, parts.minute)}>Chọn giờ</button>
        </div>
      )}
    </div>
  );
}
