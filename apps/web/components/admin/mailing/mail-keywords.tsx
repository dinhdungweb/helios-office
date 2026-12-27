"use client";
import { useState, useEffect, useRef } from "react";
import { MagnifyingGlass } from "@/lib/icons";
import css from "./mail.module.css";

import vocabulary from "./mail-vocabulary.json";
import { keywordFields } from "./mail-actions";

const defaults = [
  ["name", "Tên người nhận"],
  ["full_name", "Họ và tên"],
  ["branch", "Chi nhánh"],
  ["department", "Phòng ban"],
  ["position", "Vị trí"],
  ["month", "Tháng"],
  ["year", "Năm"],
];
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replaceAll("đ", "d");
export function MailKeywords({
  object,
  insert,
  close,
}: {
  object?: string;
  insert: (token: string) => void;
  close: () => void;
}) {
  const [search, filter] = useState(""),
    panel = useRef<HTMLDivElement>(null);
  const [extra, extend] = useState<string[][]>([]);
  useEffect(() => {
    let active = true;
    if (object === "Hồ sơ nhân sự")
      keywordFields()
        .then((v) => {
          if (active) extend(v);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [object]);
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const anchor = el.parentElement!.querySelector<HTMLElement>('button[aria-label="Từ khóa động"]');
    if (!anchor) return;
    const subject = anchor.hasAttribute("aria-expanded");
    const layout = () => {
      const box = anchor.getBoundingClientRect(),
        w = el.offsetWidth,
        h = el.offsetHeight;
      const left = subject ? box.right - w : box.left;
      const top =
        box.bottom + h <= window.innerHeight
          ? box.bottom
          : box.top >= h
            ? box.top - h
            : Math.max(0, window.innerHeight - h);
      el.style.left = Math.max(0, Math.min(window.innerWidth - w, left)) + "px";
      el.style.top = top + "px";
    };
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(el);
    window.addEventListener("resize", layout);
    window.addEventListener("scroll", layout, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", layout);
      window.removeEventListener("scroll", layout, true);
    };
  }, []);
  const source = Object.hasOwn(vocabulary, object || "")
    ? vocabulary[object as keyof typeof vocabulary]
    : object === ""
      ? []
      : defaults;
  const rows = source
    .concat(object === "Hồ sơ nhân sự" ? extra : [])
    .map(([key, name]) => ({ token: "{" + key + "}", name }))
    .filter((r) => fold(r.token + " " + r.name).includes(fold(search.trim())));
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      const target = event.target as Element;
      if (
        !panel.current?.contains(target) &&
        !panel.current?.parentElement?.querySelector('button[aria-label="Từ khóa động"]')?.contains(target)
      )
        close();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [close]);
  return (
    <div
      ref={panel}
      className={css.keywords}
      data-empty={!rows.length}
      data-filtered={!!search}
      role="dialog"
      aria-label="Từ khóa động"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
      }}
    >
      <header>
        <input
          autoFocus
          aria-label="Tìm kiếm từ khóa"
          placeholder="Tìm kiếm"
          value={search}
          onChange={(e) => {
            filter(e.currentTarget.value);
            panel.current?.querySelector("section")?.scrollTo(0, 0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "Enter") {
              e.preventDefault();
              const first = panel.current?.querySelector<HTMLButtonElement>("section button");
              if (e.key === "Enter") first?.click();
              else first?.focus();
            }
          }}
        />
        <button type="button" aria-label="Đóng từ khóa" onClick={close}>
          <MagnifyingGlass size={18} />
        </button>
      </header>
      <section
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const target = e.target as HTMLElement;
            const next = e.key === "ArrowDown" ? target.nextElementSibling : target.previousElementSibling;
            if (next instanceof HTMLElement) next.focus();
            else panel.current?.querySelector("input")?.focus();
          }
        }}
      >
        {rows.map(({ token, name }) => (
          <button
            type="button"
            key={token}
            onClick={() => {
              insert(token);
              close();
            }}
          >
            {token}
            <small>{name}</small>
          </button>
        ))}
        {!rows.length && (!!search || !!source.length) && <p>Không có kết quả nào</p>}
      </section>
    </div>
  );
}
