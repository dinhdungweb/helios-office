"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type CSSProperties } from "react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DepartmentConfirmDialog } from "@/components/admin/department-catalog-dialog";
import { departmentExport } from "@/components/admin/department-exports";
import { DepartmentDialog } from "@/components/admin/org-chart-settings-board";
import { PayrollRowMenu, usePayrollRowMenu } from "@/components/payroll/payroll-row-menu";
import { PageToasts, type PageNotice } from "@/components/ui/page-toasts";
import { ContractExportMenu } from "@/components/user/contract-export-menu";
import { ArrowsIn, ArrowsOut, Buildings, Export, Hierarchy, ListBullets, MagnifyingGlass, Minus, PencilLine, PencilSimple, Plus, Trash, UploadSimple } from "@/lib/icons";
import { closeOrDeleteDepartmentsAction } from "@/lib/department-tools-actions";
import { chartTree, childOfDepartment, typedCode, type ChartNode } from "@/lib/department-directory";
import type { DepartmentRecord, OrgChartData } from "@/lib/org-chart-api";
import css from "./department-chart.module.css";

const ZOOM_STEP = 10;
const MIN_ZOOM = 50;
const MAX_ZOOM = 130;
const ROOT_ACCENT = "#e2571e";
const BRANCH_ACCENTS = ["#2dbd6e", "#f0ad2e", "#3b7ddd", "#8b5cf6", "#14a3b8", "#ef6c9a"];

const listHref = (tab?: string) => `/admin/settings/org-chart${tab ? `?tab=${tab}` : ""}` as Route;
const flatten = (nodes: ChartNode[], depth = 0): { department: DepartmentRecord; depth: number }[] =>
  nodes.flatMap(({ department, children }) => [{ department, depth }, ...flatten(children, depth + 1)]);

type Dialog = { mode: "child" | "edit" | "delete"; department: DepartmentRecord };

// HR-09: "Sơ đồ" of the Phòng ban page, following 1Office Trial's admin-department/tree.
export function DepartmentCanvasBoard({ data }: { data: OrgChartData }) {
  const router = useRouter();
  const menu = usePayrollRowMenu<DepartmentRecord>();
  const stage = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(100);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [target, setTarget] = useState<{ id: string } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<PageNotice | null>(null);
  const [deleting, startDelete] = useTransition();
  const tree = useMemo(() => chartTree(data.departments), [data.departments]);
  const rows = useMemo(() => flatten(tree), [tree]);
  const parents = useMemo(() => new Map(data.departments.map(({ id, parentId }) => [id, parentId])), [data.departments]);
  const count = (kind: string) => data.catalogs.filter((item) => item.kind === kind).length;

  // Runs after the branches above the chosen department have been opened.
  useEffect(() => {
    const area = stage.current;
    const box = target && area?.querySelector(`[data-department="${CSS.escape(target.id)}"]`)?.getBoundingClientRect();
    if (!area || !box) return;
    const view = area.getBoundingClientRect();
    area.scrollBy({
      left: box.left + box.width / 2 - view.left - view.width / 2, top: box.top + box.height / 2 - view.top - view.height / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
    });
  }, [target]);

  const show = (id: string) => {
    const open = new Set(collapsed);
    for (let above = parents.get(id); above; above = parents.get(above)) open.delete(above);
    setCollapsed(open);
    setTarget({ id });
  };
  const toggle = (id: string) => {
    const next = new Set(collapsed);
    if (!next.delete(id)) next.add(id);
    setCollapsed(next);
  };
  const closeDialog = () => { setDialog(null); router.refresh(); };
  const remove = (id: string) => startDelete(async () => {
    const { done, errors } = await closeOrDeleteDepartmentsAction([id], "delete");
    setDialog(null);
    setNotice({ id: crypto.randomUUID(), tone: done ? "success" : "error", text: done ? "Xóa thành công 1 bản ghi" : errors.join(" ") });
    router.refresh();
  });
  const pick = (mode: Dialog["mode"]) => {
    if (menu.menu) setDialog({ mode, department: menu.menu.row });
    menu.close();
  };

  const branch = (nodes: ChartNode[], depth: number, accent?: string) => <ul className={depth ? css.branch : css.roots} data-single={nodes.length === 1 || undefined}>
    {nodes.map(({ department, children }, index) => {
      const color = depth === 0 ? ROOT_ACCENT : accent ?? BRANCH_ACCENTS[index % BRANCH_ACCENTS.length];
      const closed = collapsed.has(department.id);
      const code = typedCode(department.code);
      const Icon = department.permissionStructure === "company" ? Buildings : Hierarchy;
      return <li key={department.id}>
        <div className={css.node} data-department={department.id} style={{ "--accent": color } as CSSProperties}
          onContextMenu={(event) => menu.open(event, department, true)}>
          <span className={css.icon}><Icon size={16} aria-hidden="true" /></span>
          <span className={css.name}>{department.name}{code ? <small>#{code}</small> : null}</span>
          {children.length ? <button type="button" className={css.toggle} aria-expanded={!closed} aria-label={`${closed ? "Mở" : "Thu gọn"} ${department.name}`}
            onClick={() => toggle(department.id)}>{closed ? <Plus size={12} aria-hidden="true" /> : <Minus size={12} aria-hidden="true" />}</button> : null}
        </div>
        {children.length && !closed ? branch(children, depth + 1, depth === 0 ? undefined : color) : null}
      </li>;
    })}
  </ul>;

  return (
    <main className="admin-user-list-page department-directory-page department-canvas-page" aria-label="Sơ đồ phòng ban">
      <PageToasts items={[
        ...(data.source === "unavailable" ? [{ id: "api", tone: "error" as const, title: "Chưa kết nối được API phòng ban", text: data.error ?? "Hãy tải lại trang." }] : []),
        ...(notice ? [notice] : [])
      ]} />

      <section className="department-canvas-view-actions" aria-label="Thao tác sơ đồ phòng ban">
        <Link href={listHref()}><ListBullets size={16} weight="duotone" aria-hidden="true" /><span>Danh sách</span></Link>
        <button type="button" disabled={!rows.length} onClick={() => setExporting(true)}><Export size={16} weight="duotone" aria-hidden="true" /><span>Export</span></button>
        <Link href={"/admin/settings/org-chart/import" as Route}><UploadSimple size={16} weight="duotone" aria-hidden="true" /><span>Import</span></Link>
      </section>

      {/* Only departments have a chart: the other tabs open their list. */}
      <nav className="department-directory-tabs" aria-label="Nhóm sơ đồ phòng ban">
        <button className="is-active" type="button" aria-current="page">Phòng ban, chi nhánh ({rows.length})</button>
        <button type="button" onClick={() => router.push(listHref("businessUnit"))}>Khối nghiệp vụ ({count("businessUnit")})</button>
        <button type="button" onClick={() => router.push(listHref("departmentType"))}>Loại phòng ban ({count("departmentType")})</button>
        <button type="button" onClick={() => router.push(listHref("inactive"))}>Phòng ban không hoạt động ({data.departments.length - rows.length})</button>
      </nav>

      <section className="department-canvas-shell" aria-label="Canvas sơ đồ phòng ban">
        <div className="department-canvas-controls" aria-label="Điều khiển sơ đồ">
          <DepartmentPicker rows={rows} onPick={show} />
          <button type="button" aria-label="Mở rộng tất cả" title="Mở rộng tất cả" onClick={() => setCollapsed(new Set())}><ArrowsOut size={17} aria-hidden="true" /></button>
          <button type="button" aria-label="Thu gọn tất cả" title="Thu gọn tất cả" onClick={() => setCollapsed(new Set(rows.map(({ department }) => department.id)))}><ArrowsIn size={17} aria-hidden="true" /></button>
          <span className="department-canvas-control-divider" aria-hidden="true" />
          <div className="department-canvas-zoom-control" aria-label="Thu phóng sơ đồ">
            <button type="button" aria-label="Thu nhỏ sơ đồ" disabled={zoom <= MIN_ZOOM} onClick={() => setZoom(zoom - ZOOM_STEP)}><Minus size={16} aria-hidden="true" /></button>
            <strong>{zoom}%</strong>
            <button type="button" aria-label="Phóng to sơ đồ" disabled={zoom >= MAX_ZOOM} onClick={() => setZoom(zoom + ZOOM_STEP)}><Plus size={16} aria-hidden="true" /></button>
          </div>
        </div>
        <div className="department-canvas-stage" ref={stage} tabIndex={0} aria-label="Sơ đồ phòng ban có thể cuộn">
          <div className={css.canvas} style={{ zoom: zoom / 100 }}>{branch(tree, 0)}</div>
        </div>
      </section>

      <PayrollRowMenu controller={menu} label="Thao tác phòng ban">
        <button className="org-directory-edit" type="button" onClick={() => pick("child")}><PencilLine size={16} aria-hidden="true" />Thêm mới phòng ban con</button>
        <button className="org-directory-edit" type="button" onClick={() => pick("edit")}><PencilSimple size={16} aria-hidden="true" />Sửa</button>
        {/* The company itself holds the whole tree, so it cannot be deleted. */}
        <button className="org-directory-edit" type="button" disabled={menu.menu?.row.permissionStructure === "company"} onClick={() => pick("delete")}><Trash size={16} aria-hidden="true" />Xóa</button>
      </PayrollRowMenu>
      {exporting ? <ContractExportMenu fieldsOnly source={departmentExport} selection={{ left: 0, top: 0, params: { status: "active" } }} close={() => setExporting(false)} /> : null}
      {dialog && dialog.mode !== "delete" ? <DepartmentDialog key={dialog.mode + dialog.department.id} directory mode={dialog.mode === "edit" ? "edit" : "create"}
        department={dialog.mode === "edit" ? dialog.department : childOfDepartment(dialog.department)}
        departments={data.departments} catalogs={data.catalogs} employees={data.employees} onClose={closeDialog} /> : null}
      {dialog?.mode === "delete" ? <DepartmentConfirmDialog pending={deleting} onClose={() => setDialog(null)} onConfirm={() => remove(dialog.department.id)}>
        Bạn có chắc chắn muốn thực hiện hành động này?
      </DepartmentConfirmDialog> : null}
    </main>
  );
}

// The first button of the chart: find a department and bring it to the middle. It stays open, as on 1Office, to jump again.
function DepartmentPicker({ rows, onPick }: { rows: { department: DepartmentRecord; depth: number }[]; onPick: (id: string) => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wanted = query.trim().toLocaleLowerCase("vi");
  const found = rows.filter(({ department }) => `${department.code} ${department.name}`.toLocaleLowerCase("vi").includes(wanted));

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return <div ref={root} className={css.picker}>
    <button type="button" aria-label="Chọn phòng ban" title="Chọn phòng ban" aria-expanded={open} onClick={() => setOpen(!open)}><Hierarchy size={17} aria-hidden="true" /></button>
    {open ? <div className={css.panel} role="group" aria-label="Danh sách phòng ban trên sơ đồ">
      <label><input autoFocus type="search" aria-label="Tìm phòng ban" placeholder="Tìm kiếm" value={query} onChange={(event) => setQuery(event.target.value)} />
        <MagnifyingGlass size={16} aria-hidden="true" /></label>
      <ul>
        {found.map(({ department, depth }) => <li key={department.id}>
          <button type="button" title={department.name} onClick={() => onPick(department.id)}>{depth ? <i aria-hidden="true">{"— ".repeat(depth)}</i> : null}{department.name}</button>
        </li>)}
        {found.length ? null : <li className={css.none}>Không tìm thấy kết quả nào</li>}
      </ul>
    </div> : null}
  </div>;
}
