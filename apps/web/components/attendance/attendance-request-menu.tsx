"use client";

import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Briefcase, CalendarBlank, CaretDown, Clock, Copy, FileClock, FileText, Star, Umbrella } from "@/lib/icons";
import type { AttendanceRequestOptions } from "@/lib/attendance-request-options";
import css from "./attendance-request.module.css";

const Form = dynamic(() => import("./attendance-request-form"), { ssr: false });
const items = [
  ["checkin_out", "Đơn checkin/out", FileClock],
  ["leave", "Đơn xin nghỉ", Umbrella],
  ["absence", "Đơn vắng mặt", CalendarBlank],
  ["overtime", "Đơn làm thêm", Star],
  ["business_trip", "Đơn công tác", Briefcase],
  ["shift_change", "Đơn đổi ca", Copy],
  ["shift_extension", "Đơn tăng ca", FileText],
  ["work_regime", "Đơn làm theo chế độ", Clock]
] as const;
export const calendarRequestLabels: Record<string, string> = Object.fromEntries(items.map(([type, label]) => [type, label]));
export type CalendarRequestType = (typeof items)[number][0];

export function AttendanceRequestMenu({
  options,
  date,
  close
}: {
  options: AttendanceRequestOptions;
  date: string;
  close: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [selected, select] = useState<CalendarRequestType>();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const choices = items.filter(([key]) => options.rules.types[key]?.enabled);
  const current = choices.find(([key]) => key === selected);

  useLayoutEffect(() => {
    if (!open || !trigger.current || !menu.current) return;
    const element = menu.current;
    const button = trigger.current;
    function place() {
      const rect = button.getBoundingClientRect();
      const below = window.innerHeight - rect.bottom - 8;
      const above = rect.top - 8;
      const up = element.scrollHeight > below && above > below;
      element.style.maxHeight = Math.max(0, up ? above : below) + "px";
      element.style.top = (up ? rect.top - element.offsetHeight : rect.bottom) + "px";
      element.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - element.offsetWidth - 8)) + "px";
    }
    place();
    element.querySelector("button")?.focus({ preventScroll: true });
    const dismiss = (e: PointerEvent) => {
      if (!element.contains(e.target as Node) && !button.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", dismiss);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [open]);

  if (!choices.length) return null;
  return (
    <footer className={css.footer}>
      <span>Tạo đơn cho ngày {date.split("-").reverse().join("/")}</span>
      <button type="button" ref={trigger} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        Tạo đơn <CaretDown size={14} aria-hidden />
      </button>
      {open &&
        createPortal(
          <div
            className={css.menu}
            data-attendance-popup
            ref={menu}
            role="group"
            aria-label="Loại đơn"
            onKeyDown={(event) => {
              if (!["ArrowDown", "ArrowUp"].includes(event.key)) return;
              event.preventDefault();
              const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
              const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
              buttons[(index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
            }}
          >
            {choices.map(([type, label, Icon]) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  setOpen(false);
                  select(type);
                }}
              >
                <Icon size={16} aria-hidden />
                {label}
              </button>
            ))}
          </div>,
          document.body
        )}
      {current && (
        <Form
          date={date}
          type={current[0]}
          title={"Tạo mới " + current[1].toLocaleLowerCase("vi")}
          close={close}
          options={options}
        />
      )}
    </footer>
  );
}
