"use client";

import { useEffect, useRef, useState } from "react";
import { CaretRight, DotsThree, List, MagnifyingGlass, SlidersHorizontal, TextAlignLeft, X } from "@/lib/icons";
import css from "./admin-list-filter.module.css";

export type SortDirection = "asc" | "desc";
export type ListSort<K extends string> = { key: K; direction: SortDirection } | null;
type Column<K extends string> = { key: K; label: string };

// The sort and column menu at the start of a user list's toolbar, as on 1Office.
export function AdminListFilter<K extends string>({ label, columns, sortColumns, sort, onSort, visible, defaultVisible, onVisible }: {
  label: string;
  columns: Column<K>[];
  sortColumns: Column<K>[];
  sort: ListSort<K>;
  onSort: (sort: ListSort<K>) => void;
  visible: Set<K>;
  defaultVisible: K[];
  onVisible: (visible: Set<K>) => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<"sort" | "columns" | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    const close = () => { setOpen(false); setPanel(null); };
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) close(); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("keydown", escape);
    };
  }, [open]);

  const found = columns.filter((column) => column.label.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi")));
  const toggle = (key: K) => {
    const next = new Set(visible);
    if (!next.delete(key)) next.add(key);
    // A table keeps at least one column.
    if (next.size) onVisible(next);
  };
  const row = (column: Column<K>) => <label className="admin-user-column-toggle" key={column.key}>
    <span className="admin-user-column-handle" aria-hidden="true">{visible.has(column.key) ? <DotsThree size={15} weight="duotone" /> : null}</span>
    <span>{column.label}</span>
    <input type="checkbox" checked={visible.has(column.key)} onChange={() => toggle(column.key)} />
    <span className="admin-user-column-switch" aria-hidden="true" />
  </label>;
  const item = (key: "sort" | "columns", text: string, Icon: typeof List) => <button type="button" role="menuitem"
    className={panel === key ? "is-active" : undefined} aria-expanded={panel === key}
    onMouseEnter={() => setPanel(key)} onFocus={() => setPanel(key)} onClick={() => setPanel(key)}>
    <Icon size={17} weight="duotone" aria-hidden="true" /><span>{text}</span><CaretRight size={15} weight="duotone" aria-hidden="true" />
  </button>;

  return <div className={`admin-user-filter-wrap ${css.wrap}`} ref={root}>
    <button className={open ? "admin-user-filter-trigger is-active" : "admin-user-filter-trigger"} type="button"
      aria-label={sort ? "Bộ lọc danh sách, đang sắp xếp" : "Bộ lọc danh sách"} aria-expanded={open}
      onClick={() => { setOpen(!open); setPanel(null); }}>
      <SlidersHorizontal size={19} strokeWidth={1.8} aria-hidden="true" />
      {sort ? <i className={css.dot} aria-hidden="true" /> : null}
    </button>
    {open ? <div role="menu" aria-label={label}
      className={`admin-user-filter-popover ${css.popover}${panel === "columns" ? " has-column-panel" : panel ? " has-submenu" : ""}`}>
      <div className="admin-user-filter-menu">
        {item("sort", "Sắp xếp danh sách", TextAlignLeft)}
        {item("columns", "Chọn cột hiển thị", List)}
        <button type="button" role="menuitem" onMouseEnter={() => setPanel(null)} onFocus={() => setPanel(null)}
          onClick={() => { onSort(null); setOpen(false); setPanel(null); }}>
          <X size={17} weight="duotone" aria-hidden="true" /><span>Bỏ sắp xếp</span>
        </button>
      </div>
      {panel === "sort" ? <div className="admin-user-submenu" role="group" aria-label="Chọn cột sắp xếp">
        {sortColumns.map((column) => <button type="button" key={column.key} className={sort?.key === column.key ? "is-selected" : undefined}
          onClick={() => onSort(nextSort(sort, column.key))}>
          <span>{column.label}</span>
          {sort?.key === column.key ? <CaretRight className={sort.direction === "desc" ? "is-desc" : undefined} size={15} weight="duotone" aria-hidden="true" /> : null}
        </button>)}
      </div> : null}
      {panel === "columns" ? <section className="admin-user-column-panel" aria-label="Trường hiển thị">
        <header>
          <h3>Trường hiển thị</h3>
          <button className="icon-button" type="button" aria-label="Đóng trường hiển thị" onClick={() => setPanel(null)}><X size={18} weight="duotone" aria-hidden="true" /></button>
        </header>
        <label className="admin-user-column-search">
          <span className="sr-only">Tìm kiếm trường</span>
          <input value={query} type="search" placeholder="Tìm kiếm trường" onChange={(event) => setQuery(event.target.value)} />
          <MagnifyingGlass size={18} weight="duotone" aria-hidden="true" />
        </label>
        <div className="admin-user-column-list">
          {found.filter(({ key }) => visible.has(key)).map(row)}
          <h4>Đang ẩn</h4>
          {found.filter(({ key }) => !visible.has(key)).map(row)}
          {!found.length ? <p className="admin-user-column-empty">Không có trường phù hợp.</p> : null}
        </div>
        <footer><button type="button" onClick={() => { onVisible(new Set(defaultVisible)); setQuery(""); }}>Mặc định</button></footer>
      </section> : null}
    </div> : null}
  </div>;
}

export function nextSort<K extends string>(sort: ListSort<K>, key: K): ListSort<K> {
  return { key, direction: sort?.key === key && sort.direction === "asc" ? "desc" : "asc" };
}
