import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { CaretLeft, CaretRight, GearSix, MagnifyingGlass } from "@/lib/icons";
import type { PlanningPage } from "@/lib/shift-planning";
import ui from "@/components/attendance/timesheet.module.css";
import styles from "./shift-planning.module.css";

export function PlanningSearch({ action, query, label }: { action: string; query: URLSearchParams; label: string }) {
  return <form className={`user-top-search ${ui.search}`} action={action} role="search" aria-label={label}>
    <MagnifyingGlass size={17} aria-hidden="true" />
    <input aria-label={label} type="search" name="q" maxLength={160} defaultValue={query.get("q") ?? ""} placeholder="Tìm kiếm" />
    {[...query].filter(([key]) => key !== "q" && key !== "page").map(([key, value]) => <input key={key} type="hidden" name={key} value={value} />)}
  </form>;
}

export function PlanningSettingsLink() {
  return <Link href="/user/attendance/settings/shifts" className={ui.action}><GearSix size={16} aria-hidden="true" />Cài đặt</Link>;
}

export function planningHref(path: string, query: URLSearchParams, changes: Record<string, string | number | undefined>): Route {
  const params = new URLSearchParams(query);
  for (const [key, value] of Object.entries(changes)) {
    if (value) params.set(key, String(value));
    else params.delete(key);
  }
  return (params.size ? `${path}?${params}` : path) as Route;
}

export function PlanningPagination({ path, query, data, leading, trailing }: {
  path: string; query: URLSearchParams; data: PlanningPage<unknown>; leading?: ReactNode; trailing?: ReactNode;
}) {
  return <div className={styles.pageNav}>
    <div className={styles.recordTools}>
      {leading}
      <span>Hiển thị {data.total ? `${(data.page - 1) * data.limit + 1}–${Math.min(data.page * data.limit, data.total)}` : "0"} / {data.total} bản ghi</span>
      {data.pageCount > 1 && <nav className={styles.paginationControls} aria-label="Phân trang">
        {data.page > 1
          ? <Link className={ui.action} aria-label="Trang trước" href={planningHref(path, query, { page: data.page - 1 })}><CaretLeft size={16} aria-hidden="true" /></Link>
          : <button type="button" disabled aria-label="Trang trước"><CaretLeft size={16} aria-hidden="true" /></button>}
        <span>Trang {data.page} / {data.pageCount}</span>
        {data.page < data.pageCount
          ? <Link className={ui.action} aria-label="Trang sau" href={planningHref(path, query, { page: data.page + 1 })}><CaretRight size={16} aria-hidden="true" /></Link>
          : <button type="button" disabled aria-label="Trang sau"><CaretRight size={16} aria-hidden="true" /></button>}
      </nav>}
    </div>
    {trailing}
  </div>;
}

export function PlanningSort({ path, query, field, children, defaultSort, defaultDirection = "asc", className, directionKey = "direction", rowSpan }: {
  path: string; query: URLSearchParams; field: string; children: ReactNode; defaultSort: string; defaultDirection?: "asc" | "desc"; className?: string; directionKey?: "order" | "direction"; rowSpan?: number;
}) {
  const currentSort = query.get("sort") ?? defaultSort;
  const direction = query.get(directionKey) ?? (query.has("sort") ? "asc" : defaultDirection);
  const selected = currentSort === field;
  return <th scope="col" rowSpan={rowSpan} className={className} aria-sort={selected ? direction === "desc" ? "descending" : "ascending" : undefined}>
    <Link href={planningHref(path, query, { sort: field, [directionKey]: selected && direction === "asc" ? "desc" : "asc", page: undefined })}>
      {children}{selected ? direction === "asc" ? " ↑" : " ↓" : ""}
    </Link>
  </th>;
}
