"use client";
import { useState, useEffect, useRef } from "react";
import { X } from "@/lib/icons";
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
    const layout = () => {
      const box = el.parentElement!.getBoundingClientRect();
      el.style.left = Math.max(0, Math.min(window.innerWidth - el.offsetWidth, box.right - el.offsetWidth)) + "px";
    };
    layout();
    window.addEventListener("resize", layout);
    return () => window.removeEventListener("resize", layout);
  }, []);
  const source = Object.hasOwn(vocabulary, object || "") ? vocabulary[object as keyof typeof vocabulary] : defaults;
  const rows = source
    .concat(object === "Hồ sơ nhân sự" ? extra : [])
    .map(([key, name]) => ({ token: "{" + key + "}", name }))
    .filter((r) => fold(r.token + " " + r.name).includes(fold(search.trim())));
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!panel.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [close]);
  return (
    <div
      ref={panel}
      className={css.keywords}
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
          onChange={(e) => filter(e.currentTarget.value)}
        />
        <button type="button" aria-label="Đóng từ khóa" onClick={close}>
          <X size={17} />
        </button>
      </header>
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
      {!rows.length && <p>Không tìm thấy kết quả nào</p>}
    </div>
  );
}
