"use client";
import { PhoneSearch } from "@/components/ui/phone-search";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment } from "react";
import { ListPagination } from "@/components/ui/list-pagination";
import { GearSix, Plus } from "@/lib/icons";
import { RUN_STATUS_LABEL, formatShortDateTime, type WorkflowRunList, type WorkflowRunSummary } from "@/lib/workflows";
import css from "./workflow.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

const initials = (name?: string) => name?.split(" ").filter(Boolean).slice(-1)[0]?.[0]?.toUpperCase() ?? "?";

export function WorkflowRunCreateLink() {
  return <Link className="icon-button user-quick-create" href={"/apps/work-process-process/add" as Route} aria-label="Tạo mới quy trình"><Plus size={18} /></Link>;
}

export function Progress({ value }: { value: number }) {
  return <span className={css.progress} aria-label={`Tiến độ ${value}%`}><span><i style={{ width: `${value}%` }} /></span><b>{value}</b></span>;
}

// WF-05: Trial's "Danh sách quy trình" — grouped by template (DS tên Quy trình) or flat (Tất cả).
export function WorkflowRunListBoard({ data, view, query, error, admin = false }: { data?: WorkflowRunList; view: "group" | "all"; query: string; error?: string; admin?: boolean }) {
  const router = useRouter();
  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const page = data?.page ?? 1;
  const size = data?.pageSize ?? 50;
  const people = data?.referenceLabels.employees ?? {};
  const href = (next: { view?: string; page?: number }) => {
    const params = new URLSearchParams();
    const nextView = next.view ?? view;
    if (nextView !== "group") params.set("view", nextView);
    if (query) params.set("q", query);
    if (next.page && next.page > 1) params.set("page", String(next.page));
    const text = params.toString();
    return `/apps/work-process-process${text ? `?${text}` : ""}` as Route;
  };
  const groups = new Map<string, WorkflowRunSummary[]>();
  items.forEach((item) => groups.set(item.template.id, [...(groups.get(item.template.id) ?? []), item]));
  const row = (item: WorkflowRunSummary) => <tr key={item.id}>
    <td className={css.wrap}><Link href={`/apps/work-process-process/view?ID=${item.id}` as Route}>{item.title}</Link></td>
    <td className={css.center}>{item.assigneeIds.length ? <span className={css.avatars}>{item.assigneeIds.slice(0, 3).map((id) => <span key={id} className={css.avatar} title={people[id]}>{initials(people[id])}</span>)}</span> : "--"}</td>
    <td><Progress value={item.progress} /></td>
    <td className={css.center}><span className={css.pill} data-status={item.status}>{RUN_STATUS_LABEL[item.status]}</span></td>
    <td className={css.center}>{formatShortDateTime(item.endAt)}</td>
    <td className={css.center}>{item.code}</td>
  </tr>;
  return <main className={css.page}>
    <nav className={css.tabs} aria-label="Danh sách quy trình">
      <Link href={href({ view: "group", page: 1 })} aria-current={view === "group" ? "page" : undefined}>DS tên Quy trình ({total})</Link>
      <Link href={href({ view: "all", page: 1 })} aria-current={view === "all" ? "page" : undefined}>Tất cả ({total})</Link>
    </nav>
    <div className={css.toolbar}>
      <span>Hiển thị {total ? `${(page - 1) * size + 1} - ${Math.min(page * size, total)}` : "0"} / {total} bản ghi</span>
      <ListPagination currentPage={page} pageCount={Math.ceil(total / size)} onPageChange={(next) => router.push(href({ page: next }))} />
      <span className={css.spacer} />
      <PhoneSearch><form action="/apps/work-process-process" role="search">{view !== "group" && <input type="hidden" name="view" value={view} />}<input className="form-input" type="search" name="q" defaultValue={query} placeholder="Tìm kiếm" aria-label="Tìm quy trình" /></form></PhoneSearch>
      {admin && <ToolbarMenu><Link className={css.toolLink} href={"/settings/work-task-settings-process_settings" as Route}><GearSix size={16} />Cài đặt</Link></ToolbarMenu>}
    </div>
    {error && <p className={css.error} role="alert">{error}</p>}
    <div className={css.card}>
      <div className={css.tableScroll}>
        <table className={css.table}>
          <thead><tr><th>Tên công việc</th><th className={css.center}>Thực hiện</th><th>Tiến độ</th><th className={css.center}>Trạng thái</th><th className={css.center}>Kết thúc dự kiến</th><th className={css.center}>Mã công việc</th></tr></thead>
          <tbody>
            {view === "group" ? [...groups.values()].map((list) => <Fragment key={list[0].template.id}>
              <tr className={css.groupRow}><td colSpan={6}>{list[0].template.code ? `${list[0].template.code} - ` : ""}{list[0].template.name} ({list.length})</td></tr>
              {list.map(row)}
            </Fragment>) : items.map(row)}
            {!items.length && <tr><td className={css.empty} colSpan={6}>Chưa có quy trình nào.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  </main>;
}
