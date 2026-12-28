import Link from "next/link";
import type { ReactNode } from "react";
import { GearSix } from "@/lib/icons";
import { planningHref, type PlanningPage } from "@/lib/shift-planning";
import { PlanningPages } from "./shift-plan-view-menu";
import ui from "@/components/attendance/timesheet.module.css";
import styles from "./shift-planning.module.css";

export function PlanningSettingsLink() {
  return <Link href="/user/attendance/settings/shifts" className={ui.action}><GearSix size={16} aria-hidden="true" />Cài đặt</Link>;
}

export function PlanningPagination({ path, query, data, leading, trailing, count = (text) => <span>{text}</span> }: {
  path: string; query: URLSearchParams; data: PlanningPage<unknown>; leading?: ReactNode; trailing?: ReactNode; count?: (text: string) => ReactNode;
}) {
  return <div className={styles.pageNav}>
    <div className={styles.recordTools}>
      {leading}
      {count(`Hiển thị ${data.total ? `${(data.page - 1) * data.limit + 1} - ${Math.min(data.page * data.limit, data.total)}` : "0"} / ${data.total} bản ghi`)}
      {data.pageCount > 1 && <PlanningPages path={path} query={query.toString()} page={data.page} pageCount={data.pageCount} />}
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
      {children}{selected && query.has("sort") ? direction === "asc" ? " ↑" : " ↓" : ""}
    </Link>
  </th>;
}
