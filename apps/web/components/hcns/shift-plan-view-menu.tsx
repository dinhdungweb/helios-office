"use client";

import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import automatic from "@/components/attendance/automatic-attendance.module.css";
import { useAttendanceToolsMenu } from "@/components/attendance/attendance-tools-menu";
import { ListPagination } from "@/components/ui/list-pagination";
import { Columns } from "@/lib/icons";
import { planningHref } from "@/lib/shift-planning";

export type PlanView = "default" | "slide" | "split";

// "Chọn kiểu xem" on Trial: open slips on their own page, over the list, or beside it.
export function ShiftPlanViewMenu({ path, query, view }: { path: string; query: string; view: PlanView }) {
  const { ref, onAction } = useAttendanceToolsMenu();
  return <details ref={ref} className={automatic.viewMenu} onClick={onAction}>
    <summary aria-label="Chọn kiểu xem" title="Chọn kiểu xem"><Columns size={16} aria-hidden="true" /></summary>
    <div role="menu"><strong>Chọn kiểu xem</strong>
      {([["default", "Mặc định"], ["slide", "Trượt qua"], ["split", "Chia đôi"]] as const).map(([key, label]) =>
        <Link key={key} role="menuitem" scroll={false} aria-current={view === key ? "true" : undefined}
          href={planningHref(path, new URLSearchParams(query), { view: key === "default" ? undefined : key }) as Route}>{label}</Link>)}
    </div>
  </details>;
}

export function PlanningPages({ path, query, page, pageCount }: { path: string; query: string; page: number; pageCount: number }) {
  const router = useRouter();
  return <ListPagination currentPage={page} pageCount={pageCount} onPageChange={(target) => router.push(planningHref(path, new URLSearchParams(query), { page: target > 1 ? target : undefined }))} />;
}
