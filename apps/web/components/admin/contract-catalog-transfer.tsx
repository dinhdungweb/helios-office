"use client";

import { useRef, useState, useTransition } from "react";
import { Button, ModalDialog } from "@/components/ui/primitives";
import { Login, Logout } from "@/lib/icons";
import type { ContractCatalogKind } from "@/lib/contract-catalogs";
import type { GradeMapping } from "@/lib/salary-grade-mapping";
import { catalogTitles } from "@/lib/contract-catalog-editor";
import { catalogBase, catalogImportFields, requiredCatalogFields } from "@/lib/contract-catalog-import";
import { exportCatalog, importCatalog } from "@/lib/contract-catalog-transfer-actions";
import { GradeImportForm } from "./salary-grade-import";
import css from "./salary-grade-io.module.css";

export function CatalogTransfer({ kind }: { kind: ContractCatalogKind }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const toggle = useRef<HTMLButtonElement>(null);
  const notice = useRef<HTMLDialogElement>(null);
  const title = catalogTitles[kind].toLocaleLowerCase("vi");
  const base = catalogBase(kind);

  const download = () => {
    if (pending) return;
    start(async () => {
      try {
        const result = await exportCatalog(kind);
        if (!result.ok) {
          setError(result.error);
          notice.current?.showModal();
          return;
        }
        const blob = new Blob([Uint8Array.from(atob(result.data.content), c => c.charCodeAt(0))], {
          type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        });
        const anchor = document.createElement("a");
        anchor.href = URL.createObjectURL(blob);
        anchor.download = result.data.filename;
        anchor.click();
        setTimeout(() => URL.revokeObjectURL(anchor.href), 30000);
      } catch {
        setError("Không tải được tệp Excel.");
        notice.current?.showModal();
      }
    });
  };

  const exportButton = <Button variant="text" disabled={pending} onClick={download} title={"Xuất toàn bộ " + title}>
    <Logout size={16} aria-hidden="true"/>{pending ? "Đang xuất…" : "Export"}
  </Button>;

  return <>
    {kind === "salary" && exportButton}
    <div className={css.dropdown} data-catalog={kind} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={event => {
      if (event.key === "Escape") { setOpen(false); toggle.current?.focus(); }
    }}>
      <button type="button" ref={toggle} aria-expanded={open} disabled={pending} onClick={() => setOpen(!open)}>
        <Login size={16} aria-hidden="true"/>Import
      </button>
      {open && <nav aria-label={"Import " + title}>
        <a href={base + "/import"}>Import {title}</a>
        <a href={base + "/importhistories"}>Xem lịch sử import {title}</a>
      </nav>}
    </div>
    {kind === "allowance" && exportButton}
    <ModalDialog ref={notice} className={css.alert} title="Thông báo" onCloseRequest={() => notice.current?.close()}>
      <p role="alert">{error}</p>
    </ModalDialog>
  </>;
}

export function ContractCatalogImport({ kind, previous }: { kind: ContractCatalogKind; previous: GradeMapping[] }) {
  return <GradeImportForm catalog={{
    previous, base: catalogBase(kind), fields: catalogImportFields[kind], required: requiredCatalogFields[kind],
    action: body => importCatalog(kind, body)
  }}/>;
}
