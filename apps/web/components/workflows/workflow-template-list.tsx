"use client";
import { PhoneSearch } from "@/components/ui/phone-search";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Plus } from "@/lib/icons";
import { deleteWorkflowTemplate, setWorkflowTemplateStatus } from "@/lib/workflow-actions";
import { formatDateTime, type WorkflowTemplateList, type WorkflowTemplateSummary } from "@/lib/workflows";
import css from "./workflow.module.css";

const initials = (name: string | null) => name?.split(" ").filter(Boolean).slice(-1)[0]?.[0]?.toUpperCase() ?? "A";
const count = (value: number) => (value ? String(value) : "--");

// Trial's "+" on this page: Quy trình tự động (Thêm mới) and Quy trình duyệt.
export function WorkflowCreateMenu({admin=true, warningOnly=false}:{admin?:boolean; warningOnly?:boolean}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  return <div className="user-quick-create-wrap" ref={root} onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}>
    <button className="icon-button user-quick-create is-admin-mode" type="button" aria-label="Thêm mới quy trình" aria-expanded={open} onClick={() => setOpen(!open)}><Plus size={18} /></button>
    {open && <div className={css.rowMenu} style={{ top: 52, left: 70 }} role="menu">
      {!warningOnly && <><Link role="menuitem" href={"/apps/workflow-workflow-workflow/add" as Route}>Quy trình tự động — Thêm mới</Link>
      <Link role="menuitem" href={"/admin/settings/approval-workflows/new" as Route}>Quy trình duyệt</Link></>}
      {admin && <Link role="menuitem" href={"/apps/workflow-warnings-warning/add" as Route}>Cảnh báo thông minh</Link>}
    </div>}
  </div>;
}

export function WorkflowTemplateListBoard({ data, status, query, error }: { data?: WorkflowTemplateList; status: "active" | "paused" | "all"; query: string; error?: string }) {
  const router = useRouter();
  const [menu, setMenu] = useState<{ item: WorkflowTemplateSummary; x: number; y: number } | null>(null);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    menuRef.current?.querySelector<HTMLElement>("a,button")?.focus();
    const close = (event: PointerEvent) => { if (!menuRef.current?.contains(event.target as Node)) setMenu(null); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);
  const tab = (key: "active" | "paused" | "all", label: string, total?: number) => {
    const href = `/workflow?status=${key}${query ? `&q=${encodeURIComponent(query)}` : ""}`;
    return <Link href={href as Route} aria-current={status === key ? "page" : undefined}>{label} ({total ?? 0})</Link>;
  };
  const run = (work: () => Promise<{ ok: boolean; error?: string }>) => {
    setMenu(null);
    setMessage("");
    start(async () => {
      const result = await work();
      if (!result.ok) setMessage(result.error ?? "Không thực hiện được.");
      else router.refresh();
    });
  };
  const items = data?.items ?? [];
  return <main className={css.page}>
    <nav className={css.tabs} aria-label="Trạng thái quy trình">
      {tab("active", "Hoạt động", data?.counts.active)}
      {tab("paused", "Tạm dừng", data?.counts.paused)}
      {tab("all", "Tất cả", data?.counts.all)}
    </nav>
    <div className={css.toolbar}>
      <span>Hiển thị {items.length ? `1 - ${items.length}` : "0"} / {items.length} bản ghi</span>
      <span className={css.spacer} />
      <PhoneSearch><form action="/workflow" role="search"><input type="hidden" name="status" value={status} /><input className="form-input" type="search" name="q" defaultValue={query} placeholder="Tìm kiếm" aria-label="Tìm quy trình" /></form></PhoneSearch>
    </div>
    {(error || message) && <p className={css.error} role="alert">{error ?? message}</p>}
    <div className={css.card}>
      <div className={css.tableScroll}>
        <table className={css.table} aria-busy={pending}>
          <thead><tr>
            <th className={css.center}>Ngày tạo</th><th className={css.center}>Tạo bởi</th><th>Mã quy trình</th><th>Nhóm quy trình</th><th>Tên quy trình</th>
            <th className={css.center}>Phiên bản</th><th className={css.center}>Tổng đã chạy</th><th className={css.center}>Thành công</th><th className={css.center}>Thất bại</th><th className={css.center}>Chạy lần cuối</th><th>Mô tả</th>
          </tr></thead>
          <tbody>
            {items.map((item) => <tr key={item.id} onContextMenu={(event) => { event.preventDefault(); setMenu({ item, x: event.clientX, y: event.clientY }); }}>
              <td className={css.center}>{formatDateTime(item.createdAt)}</td>
              <td className={css.center}><span className={css.avatar} title={item.createdBy ?? undefined}>{initials(item.createdBy)}</span></td>
              <td>{item.code || "--"}</td>
              <td>{item.groupName || "--"}</td>
              <td className={css.wrap}>
                <Link href={`/apps/workflow-workflow-workflow/view?ID=${item.id}` as Route}>{item.name}</Link>
                <button className="icon-button" type="button" aria-label={`Thao tác ${item.name}`} onClick={(event) => { const box = event.currentTarget.getBoundingClientRect(); setMenu({ item, x: box.left, y: box.bottom }); }}>⋯</button>
              </td>
              <td className={css.center}>{item.status === "active" ? <span className={css.live}>Dùng thật</span> : <span className={css.pill} data-status="paused">Tạm dừng</span>}</td>
              <td className={css.center}>{count(item.runCount)}</td>
              <td className={css.center}>{count(item.completedCount)}</td>
              <td className={css.center}>{count(item.cancelledCount)}</td>
              <td className={css.center}>{item.lastRunAt ? formatDateTime(item.lastRunAt) : "--"}</td>
              <td className={css.wrap}>{item.description || "--"}</td>
            </tr>)}
            {!items.length && <tr><td className={css.empty} colSpan={11}>Không có quy trình nào.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
    {menu && <div className={css.rowMenu} ref={menuRef} role="menu" style={{ top: menu.y, left: menu.x }} onKeyDown={(event) => { if (event.key === "Escape") setMenu(null); }}>
      <Link role="menuitem" href={`/apps/workflow-workflow-workflow/view?ID=${menu.item.id}` as Route}>Xem chi tiết</Link>
      <Link role="menuitem" href={`/apps/workflow-workflow-workflow/update?ID=${menu.item.id}` as Route}>Cài đặt</Link>
      <button role="menuitem" type="button" onClick={() => { const item = menu.item; run(() => setWorkflowTemplateStatus(item.id, item.status === "active" ? "paused" : "active", item.version)); }}>{menu.item.status === "active" ? "Tạm dừng" : "Hoạt động"}</button>
      <button role="menuitem" type="button" className={css.danger} onClick={() => { const item = menu.item; if (window.confirm(`Xóa quy trình ${item.name}?`)) run(() => deleteWorkflowTemplate(item.id, item.version)); else setMenu(null); }}>Xóa</button>
    </div>}
  </main>;
}
