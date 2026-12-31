"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";
import { FormSelect } from "@/components/ui/form-controls";
import { CollapseButton } from "@/components/user/collapse-button";
import { ClipboardText } from "@/lib/icons";
import { workFilters, type HomeWorkItem } from "@/lib/personal-home-work";
import css from "./personal-work-panel.module.css";

const SHOWN = 5;
const dateFormat = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });

export function PersonalWorkPanel({ id, title, emptyMessage, items, failed, allHref }: {
  id: string; title: string; emptyMessage: string; items: HomeWorkItem[]; failed: boolean; allHref: string;
}) {
  const [type, setType] = useState("");
  const [expanded, setExpanded] = useState(false);
  const filters = workFilters(items);
  const selected = filters.some(({ value }) => value === type) ? type : "";
  const matching = items.filter((item) => !selected || item.type === selected);
  const shown = expanded ? matching : matching.slice(0, SHOWN);

  return (
    <section className="user-panel" aria-labelledby={`${id}-title`}>
      <header className="user-panel-header">
        <h2 id={`${id}-title`} className={css.title}>{title}</h2>
        <div className="user-panel-tools">
          <FormSelect floating className={css.filter} ariaLabel={`Lọc ${title}`} menuLabel={title} placeholder="Tất cả"
            value={selected} onValueChange={setType} options={filters} />
          <CollapseButton label={title} />
        </div>
      </header>
      {failed && <p className="admin-home-message" role="alert">Một phần công việc chưa tải được. Tải lại trang để thử lại.</p>}
      {shown.length > 0 ? <>
        <ul className={css.list}>
          {shown.map((item) => (
            <li key={`${item.type}:${item.id}`}>
              <Link href={item.href as Route} prefetch={false}>
                <strong>{item.title}</strong>
                <span className={css.status}>{item.status}</span>
                <small>{[item.typeLabel, item.person, dateFormat.format(new Date(item.date))].filter(Boolean).join(" · ")}</small>
              </Link>
            </li>
          ))}
        </ul>
        <footer className={css.footer}>
          {matching.length > SHOWN && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Thu gọn" : `Xem thêm ${matching.length - SHOWN}`}
          </button>}
          <Link href={allHref as Route} prefetch={false}>Xem danh sách đơn từ</Link>
        </footer>
      </> : !failed && (
        <div className="user-empty-state">
          <ClipboardText size={36} weight="duotone" aria-hidden="true" />
          <p>{emptyMessage}</p>
        </div>
      )}
    </section>
  );
}
