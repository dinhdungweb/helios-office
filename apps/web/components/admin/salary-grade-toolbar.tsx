"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/primitives";
import { Login, Logout, PlusCircle, Trash } from "@/lib/icons";
import { exportGrades } from "@/lib/personnel-grade-actions";
import catalog from "./minimum-wage-regions.module.css";
import css from "./salary-grade-io.module.css";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

export const gradeBase = "/admin/settings/salary-grades";

export function GradeToolbar({ title, create, remove, selected = [], disabled }: {
  title?: string; create?: () => void; remove?: () => void; selected?: string[]; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const locked = disabled || pending;
  function download() {
    setError("");
    start(async () => {
      try {
        // Trial uses selection for deletion only. Export includes the complete catalogue.
        const result = await exportGrades([]);
        if (!result.ok) return setError(result.error);
        const file = new Blob([Uint8Array.from(atob(result.data), char => char.charCodeAt(0))],
          { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        const anchor = document.createElement("a");
        anchor.href = URL.createObjectURL(file);
        const day = new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Ho_Chi_Minh" }).replaceAll("/", "");
        anchor.download = "ngach_bac_luong_" + day + ".xlsx";
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
      } catch {
        setError("Không tải được tệp Excel.");
      }
    });
  }
  return <>
    <header className={catalog.toolbar + " " + css.toolbar}>
      {title ? <h2>{title}</h2> : selected.length ?
        <Button variant="text" onClick={remove} disabled={locked}><Trash size={16}/>Xóa</Button>
        : <nav className={catalog.tabs} aria-label="Ngạch bậc lương">
          <span className={catalog.tab} aria-current="page">Ngạch bậc lương</span>
        </nav>}
      <ToolbarMenu className={css.actions}>
        {create && <Button variant="text" disabled={locked} onClick={create}><PlusCircle size={16}/>Tạo mới</Button>}
        <div className={css.dropdown} onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }} onKeyDown={event => {
          if (event.key === "Escape") { setOpen(false); toggle.current?.focus(); }
        }}>
          <button type="button" ref={toggle} aria-expanded={open} disabled={locked} onClick={() => setOpen(!open)}>
            <Login size={16} aria-hidden="true"/>Import
          </button>
          {open && <nav aria-label="Import ngạch bậc lương">
            <a href={gradeBase + "/import"}>Import ngạch bậc lương</a>
            <a href={gradeBase + "/importhistories"}>Xem lịch sử import ngạch bậc lương</a>
          </nav>}
        </div>
        <Button variant="text" disabled={locked} onClick={download} title="Xuất toàn bộ ngạch bậc lương"><Logout size={16} aria-hidden="true"/>{pending ? "Đang xuất…" : "Export"}</Button>
      </ToolbarMenu>
    </header>
    {error && <p className={catalog.error} role="alert">{error}</p>}
  </>;
}
