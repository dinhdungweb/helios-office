"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { FormSwitch } from "@/components/ui/form-controls";
import { FormInput, ModalDialog } from "@/components/ui/primitives";
import { ListBullets, ListNumbers, MagnifyingGlass, SlidersHorizontal } from "@/lib/icons";
import type { ListColumn } from "./payroll-list-controls";
import styles from "./payroll-list.module.css";

type Props = {
  columns: readonly ListColumn[];
  visible: string[];
  baseUrl: string;
  sorts: { label: string; href: Route; current: boolean }[];
  grouping?: { options: Props["sorts"]; clear?: Route };
};

export function PayrollCycleColumnMenu({ columns, visible, baseUrl, sorts, grouping }: Props) {
  const router = useRouter();
  const menu = useRef<HTMLDetailsElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const dragged = useRef<string | null>(null);
  const [shown, setShown] = useState(visible);
  const [query, setQuery] = useState("");
  const [section, setSection] = useState<"sort" | "group" | null>(null);
  const byId = new Map(columns.map((column) => [column.id, column]));
  const matches = (column: ListColumn) => column.label.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi"));
  const visibleColumns = shown.flatMap((id) => byId.get(id) ?? []).filter(matches);
  const hiddenColumns = columns.filter((column) => !shown.includes(column.id) && matches(column));

  function update(ids: string[], reset = false) {
    setShown(ids);
    const url = new URL(baseUrl, window.location.origin);
    if (reset) url.searchParams.delete("cols");
    else url.searchParams.set("cols", ids.join(","));
    router.replace(`${url.pathname}${url.search}` as Route, { scroll: false });
  }

  function move(id: string, target: string) {
    if (id === target || !shown.includes(id) || !shown.includes(target)) return;
    const next = shown.filter((value) => value !== id);
    next.splice(shown.indexOf(target), 0, id);
    update(next);
  }

  return <>
    <details className={styles.menu} ref={menu} onToggle={(event) => { if (!event.currentTarget.open) setSection(null); }}>
      <summary aria-label="Sắp xếp và chọn cột" title="Sắp xếp và chọn cột"><SlidersHorizontal size={16} /></summary>
      <div className={`${styles.options} ${styles.commands}`}>
        <button type="button" aria-expanded={section === "sort"} onClick={() => setSection(section === "sort" ? null : "sort")}>
          <ListNumbers size={16} aria-hidden="true" /> Sắp xếp danh sách
        </button>
        {section === "sort" && <div className={styles.sortOptions}>{sorts.map(({ label, href, current }) => (
          <Link key={label} href={href} scroll={false} aria-current={current ? "true" : undefined}
            onClick={() => { if (menu.current) menu.current.open = false; }}>{label}</Link>
        ))}</div>}
        {grouping && <button type="button" aria-expanded={section === "group"}
          onClick={() => setSection(section === "group" ? null : "group")}><ListBullets size={16} /> Gộp nhóm theo</button>}
        {section === "group" && grouping && <div className={styles.sortOptions}>{grouping.options.map(({ label, href, current }) => (
          <Link key={href} href={href} scroll={false} aria-current={current ? "true" : undefined}
            onClick={() => { if (menu.current) menu.current.open = false; }}>{label}</Link>
        ))}</div>}
        <button type="button" onClick={() => {
          setQuery("");
          setShown(visible);
          if (menu.current) menu.current.open = false;
          dialog.current?.showModal();
        }}><ListBullets size={16} aria-hidden="true" /> Chọn cột hiển thị</button>
        {grouping?.clear && <Link href={grouping.clear} scroll={false} onClick={() => { if (menu.current) menu.current.open = false; }}>Bỏ gộp</Link>}
      </div>
    </details>
    <ModalDialog className={styles.columnsDrawer} ref={dialog} title="Trường hiển thị" onCloseRequest={() => dialog.current?.close()}>
      <div className={styles.fieldSearch}>
        <FormInput type="search" aria-label="Tìm kiếm trường" placeholder="Tìm kiếm trường" value={query} onChange={(event) => setQuery(event.target.value)} />
        <MagnifyingGlass size={16} aria-hidden="true" />
      </div>
      <div className={styles.columnSections}>
        {visibleColumns.length > 0 && <section aria-label="Hiển thị">
          <h3>Hiển thị</h3>
          {visibleColumns.map((column) => <div key={column.id} className={styles.columnRow}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => { event.preventDefault(); if (dragged.current) move(dragged.current, column.id); dragged.current = null; }}>
            <button type="button" aria-label={`Di chuyển ${column.label}`} title="Kéo thả hoặc dùng phím mũi tên"
              draggable onDragStart={(event) => { dragged.current = column.id; event.dataTransfer.setData("text/plain", column.id); }}
              onDragEnd={() => { dragged.current = null; }} onKeyDown={(event) => {
                const direction = event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
                if (!direction) return;
                event.preventDefault();
                const target = shown[shown.indexOf(column.id) + direction];
                if (target) move(column.id, target);
              }}>⠿</button>
            <FormSwitch label={column.label} checked disabled={column.required}
              onChange={() => update(shown.filter((value) => value !== column.id))} />
          </div>)}
        </section>}
        {hiddenColumns.length > 0 && <section aria-label="Đang ẩn">
          <h3>Đang ẩn</h3>
          {hiddenColumns.map((column) => <div key={column.id} className={styles.columnRow}>
            <FormSwitch label={column.label} checked={false} disabled={column.unavailable}
              title={column.unavailable ? "Chưa có dữ liệu cho trường này trong Helios" : undefined}
              onChange={() => update([...shown, column.id])} />
          </div>)}
        </section>}
        {!visibleColumns.length && !hiddenColumns.length && <p>Không tìm thấy trường.</p>}
      </div>
      <button type="button" className={styles.columnsReset} onClick={() => update(columns.filter((column) => !column.optional).map(({ id }) => id), true)}>Mặc định</button>
    </ModalDialog>
  </>;
}
