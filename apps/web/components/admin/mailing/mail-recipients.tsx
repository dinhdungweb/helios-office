"use client";
import { useId, useRef, useState } from "react";
import { MagnifyingGlass, X } from "@/lib/icons";
import { useFloatingMenu } from "@/components/ui/form-controls";
import type { Accounts } from "./mail-types";
import css from "./mail.module.css";

export const recipientList = (text: string) => text.split(/[;,\s]+/).filter(Boolean);
const valid = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);

export function checkEnvelope(subject: string, list: { to: string[]; cc: string[]; bcc: string[] }) {
  const errors: string[] = [];
  if (!subject.trim()) errors.push("Tiêu đề chưa nhập");
  if (subject.length > 350) errors.push("Tiêu đề không được vượt quá 350 ký tự");
  if (!list.to.length) errors.push("Tới địa chỉ chưa nhập");
  if (Object.values(list).some((row) => row.length > 50)) errors.push("Mỗi trường chỉ nhận tối đa 50 địa chỉ");
  if (
    Object.values(list)
      .flat()
      .some((v) => !valid(v))
  )
    errors.push("Địa chỉ email không hợp lệ");
  return errors;
}

export function RecipientField({
  label,
  required,
  options,
  value,
  set,
}: {
  label: string;
  required: boolean;
  options: Accounts["options"];
  value: string;
  set: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null),
    root = useRef<HTMLDivElement>(null),
    menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const [editing, edit] = useState(false),
    [index, select] = useState(-1);
  const parts = value.split(";"),
    query = parts.pop() || "",
    entries = parts.filter(Boolean);
  const word = query.trim().toLocaleLowerCase("vi");
  const matches =
    editing && word
      ? options.filter((o) => o.email && (o.name + " " + o.email).toLocaleLowerCase("vi").includes(word)).slice(0, 8)
      : [];
  if (editing && valid(query) && !matches.some((o) => o.email?.toLowerCase() === word))
    matches.unshift({ id: "manual", email: query, name: "Liên hệ" });
  const open = matches.length > 0;
  useFloatingMenu(open, root, menu, undefined, Math.min(260, 60 * matches.length + 16));
  function update(rows: string[], draft = "") {
    set([...rows, draft].join(";"));
    select(-1);
  }
  function commit(text: string) {
    update([...new Set([...entries, ...recipientList(text)])]);
  }
  return (
    <div
      ref={root}
      className={css.recipient}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          edit(false);
          if (query) commit(query);
        }
      }}
    >
      <div
        className={css.chips}
        onClick={(e) => {
          if (e.target === e.currentTarget) input.current?.focus();
        }}
      >
        <span>
          {label}
          {required && <b> *</b>}
        </span>
        {entries.map((item, i) => (
          <button
            key={item}
            type="button"
            aria-label={"Bỏ " + item}
            data-invalid={!valid(item)}
            onClick={() => {
              update(
                entries.filter((_, j) => i !== j),
                query,
              );
              input.current?.focus();
            }}
          >
            {item}
            <X size={13} />
          </button>
        ))}
        <input
          ref={input}
          role="combobox"
          aria-label={label}
          aria-required={required}
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-autocomplete="list"
          aria-activedescendant={open && index >= 0 ? id + "-" + index : undefined}
          autoComplete="off"
          placeholder={entries.length ? "" : "Tìm kiếm"}
          value={query}
          onFocus={() => edit(true)}
          onChange={(e) => {
            const v = e.target.value;
            edit(true);
            if (/[;,\s]/.test(v) && v.includes("@")) commit(v);
            else update(entries, v.replaceAll(";", ""));
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Escape" && open) {
              e.preventDefault();
              edit(false);
              select(-1);
            }
            if (open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
              e.preventDefault();
              const next =
                index < 0
                  ? e.key === "ArrowUp"
                    ? matches.length - 1
                    : 0
                  : (index + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
              select(next);
              menu.current?.children[next]?.scrollIntoView({ block: "nearest" });
            }
            if (e.key === "Enter") {
              e.preventDefault();
              commit((open && matches[index]?.email) || query);
            }
            if (e.key === "Backspace" && !query && entries.length) update(entries.slice(0, -1));
          }}
        />
        <MagnifyingGlass size={18} />
      </div>
      {open && (
        <div className={css.recipientList} id={id} role="listbox" aria-label={"Danh bạ " + label} ref={menu}>
          {matches.map((o, i) => (
            <button
              role="option"
              aria-selected={index === i}
              id={id + "-" + i}
              key={o.id}
              tabIndex={-1}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                commit(o.email!);
                input.current?.focus();
              }}
            >
              {o.email}
              <small>{o.name}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
