"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CaretDown, CaretRight, Check, Clock, CloudUpload, Columns, Copy, FileClock, FileImport, FlowConnection, FormTemplate, Lock, MagicWand, PencilSimple, Reload, Trash, UploadSimple } from "@/lib/icons";
import { payrollCycleEditUrl, payrollCyclePath, type PayrollCycleListUrl, type PayrollCycleSummary } from "@/lib/payroll-cycle";
import { PayrollCycleDisplayEditor, type PayrollDetailAction, type usePayrollCycleDisplay } from "./payroll-cycle-display";
import { PayrollCycleHistory } from "./payroll-cycle-history";
import { PayrollCycleMutation } from "./payroll-cycle-mutation";
import styles from "./payroll-detail.module.css";

type Menu = "import" | "actions";
type Change = "lock" | "unlock" | "recalculate" | "delete" | "activity" | "members" | "layout" | "customize";

export function PayrollCycleToolbarMenus({ id, name, status, canManage, hasTemplate, baseUrl, detailUrl, approvalUrl, display, onUpload, children }: {
  id: string; name: string; status: PayrollCycleSummary["status"];
  canManage: boolean; hasTemplate: boolean; baseUrl: PayrollCycleListUrl; detailUrl: PayrollCycleListUrl;
  display: ReturnType<typeof usePayrollCycleDisplay>;
  approvalUrl?: PayrollCycleListUrl; onUpload: () => void; children: ReactNode;
}) {
  const [open, setOpen] = useState<Menu | null>(null);
  const [documentsOpen, setDocumentsOpen] = useState(false);
  const [change, setChange] = useState<Change | null>(null);
  const importId = useId();
  const actionsId = useId();
  const documentsId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const draft = status === "draft";
  const locked = status === "locked";

  function close() {
    setOpen(null);
    setDocumentsOpen(false);
  }

  function toggle(menu: Menu, button: HTMLButtonElement) {
    trigger.current = button;
    setOpen(open === menu ? null : menu);
    setDocumentsOpen(false);
  }

  function mutate(operation: Change) {
    close();
    setChange(operation);
  }

  function closeDialog() {
    setChange(null);
    trigger.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (!trigger.current?.parentElement?.contains(event.target as Node)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      close();
      trigger.current?.focus();
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  const actions: Record<PayrollDetailAction, ReactNode> = {
    lock: <button type="button" disabled={!draft && !locked} onClick={() => mutate(locked ? "unlock" : "lock")}>
      {locked ? <Lock size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
      {locked ? "Bỏ chốt" : "Chốt"}
    </button>,
    recalculate: <button type="button" disabled={!draft || !hasTemplate} onClick={() => mutate("recalculate")}>
      <Reload size={16} aria-hidden="true" /> Tính lại
    </button>,
    members: <button type="button" onClick={() => mutate("members")}><FileClock size={16} aria-hidden="true" /> Lịch sử cập nhật nhân sự</button>,
    forms: <button type="button" disabled><FormTemplate size={16} aria-hidden="true" /> Biểu mẫu
      <CaretRight className={styles.submenuCaret} size={14} aria-hidden="true" />
    </button>,
    rename: draft ? <Link href={payrollCycleEditUrl(id, detailUrl) as Route} prefetch={false} onClick={close}>
      <PencilSimple size={16} aria-hidden="true" /> Sửa
    </Link> : <button type="button" disabled><PencilSimple size={16} aria-hidden="true" /> Sửa</button>,
    columns: <button type="button" disabled><Reload size={16} aria-hidden="true" /> Cấu hình cột</button>,
    documents: <div className={styles.actionBranch}>
      <button type="button" aria-expanded={documentsOpen} aria-controls={documentsId} onClick={() => setDocumentsOpen(!documentsOpen)}>
        <CloudUpload size={16} aria-hidden="true" /> Thêm tài liệu
        <CaretRight className={styles.submenuCaret} size={14} aria-hidden="true" />
      </button>
      {documentsOpen && <div id={documentsId} className={styles.actionSubmenu} role="group" aria-label="Thêm tài liệu">
        <button type="button" onClick={() => { onUpload(); close(); trigger.current?.focus(); }}>
          <UploadSimple size={16} aria-hidden="true" /> Tải lên trực tiếp
        </button>
        <button type="button" disabled>Chọn từ drive khác</button>
      </div>}
    </div>,
    delete: <button type="button" disabled={!draft} onClick={() => mutate("delete")}><Trash size={16} aria-hidden="true" /> Xóa</button>,
    copy: <button type="button" disabled><Copy size={16} aria-hidden="true" /> Nhân bản</button>,
    activity: <button type="button" onClick={() => mutate("activity")}><Clock size={16} aria-hidden="true" /> Lịch sử hoạt động</button>,
    layout: <button type="button" disabled={!display.ready} onClick={() => mutate("layout")}><Columns size={16} aria-hidden="true" /> Sắp xếp bố cục</button>
  };

  return <>
    {canManage && <div className={styles.cycleActions}>
      <button type="button" aria-expanded={open === "import"} aria-controls={importId}
        onClick={(event) => toggle("import", event.currentTarget)}>
        <FileImport size={16} aria-hidden="true" /> Import
      </button>
      {open === "import" && <div id={importId} className={styles.actionMenu} role="group" aria-label="Import dữ liệu vào kỳ lương">
        <div className={styles.actionGroup}>
          {draft ? <Link href={`${payrollCyclePath}/${encodeURIComponent(id)}/import` as Route} onClick={close}>Import giá trị các trường</Link>
            : <button type="button" disabled>Import giá trị các trường</button>}
          {draft ? <Link href={`${payrollCyclePath}/${encodeURIComponent(id)}/import?mode=notes` as Route} onClick={close}>Import ghi chú các trường</Link>
            : <button type="button" disabled>Import ghi chú các trường</button>}
          {draft && hasTemplate ? <Link href={`${payrollCyclePath}/${encodeURIComponent(id)}/import?mode=data` as Route} onClick={close}>Import dữ liệu tính toán lương</Link>
            : <button type="button" disabled>Import dữ liệu tính toán lương</button>}
        </div>
      </div>}
    </div>}
    {children}
    {(canManage || approvalUrl) && <div className={styles.cycleActions}>
      <button type="button" className={styles.actionToggle} aria-label="Thao tác khác" aria-expanded={open === "actions"}
        aria-controls={actionsId} onClick={(event) => toggle("actions", event.currentTarget)}>
        <CaretDown size={16} aria-hidden="true" />
      </button>
      {open === "actions" && <div id={actionsId} className={styles.actionMenu} role="group" aria-label="Thao tác khác">
        {canManage && display.sections.map((items) => <div className={styles.actionGroup} key={items[0]}>
          {items.map((key) => <div key={key}>{actions[key]}</div>)}
        </div>)}
        <div className={styles.actionGroup}>
          {approvalUrl && <Link href={approvalUrl} prefetch={false} scroll={false} onClick={close}><FlowConnection size={16} aria-hidden="true" /> Quy trình duyệt</Link>}
          {canManage && <button type="button" disabled={!display.ready} onClick={() => mutate("customize")}>
            <MagicWand size={16} aria-hidden="true" /> Tùy chỉnh
          </button>}
        </div>
      </div>}
    </div>}
    {change === "activity" || change === "members"
      ? <PayrollCycleHistory id={id} name={name} kind={change} onClose={closeDialog} />
      : change === "layout" || change === "customize"
        ? <PayrollCycleDisplayEditor kind={change} display={display} onClose={closeDialog} />
        : change && <PayrollCycleMutation change={{ id, name, operation: change, returnTo: baseUrl }} onClose={closeDialog} />}
  </>;
}
