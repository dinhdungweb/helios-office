"use client";

import type { Route } from "next";
import Link from "next/link";
import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { CaretDown, Export, FileDownload, Trash } from "@/lib/icons";
import { FormCheckbox } from "@/components/ui/form-controls";
import { Button, ModalDialog, ToolbarActions } from "@/components/ui/primitives";
import { payrollExportsPath, payrollListKinds, type PayrollExportKind } from "@/lib/payroll-list-kinds";
import { PayrollStatusMenu, usePayrollRecords } from "./payroll-records";
import { PayrollCycleMutationAction } from "./payroll-cycle-mutation";
import detailStyles from "./payroll-detail.module.css";
import styles from "./payroll-list.module.css";

type Selection = {
  ids: string[];
  selected: string[];
  toggle: (ids: string[], shouldSelect: boolean) => void;
};

const SelectionContext = createContext<Selection | null>(null);

export function PayrollCycleSelection({ ids, children }: { ids: string[]; children: ReactNode }) {
  const [selection, setSelection] = useState<string[]>([]);
  const selected = selection.filter((id) => ids.includes(id));

  function toggle(targets: string[], shouldSelect: boolean) {
    setSelection((current) => shouldSelect
      ? [...new Set([...current, ...targets])]
      : current.filter((id) => !targets.includes(id)));
  }

  return <SelectionContext.Provider value={{ ids, selected, toggle }}>{children}</SelectionContext.Provider>;
}

export function PayrollCycleCheckbox({ label, ids }: { label: string; ids?: string[] }) {
  const selection = useContext(SelectionContext);
  if (!selection) return null;
  const targets = ids ?? selection.ids;
  const count = targets.filter((id) => selection.selected.includes(id)).length;

  return <input
    type="checkbox"
    aria-label={label}
    checked={targets.length > 0 && count === targets.length}
    disabled={!targets.length}
    ref={(element) => {
      if (element) element.indeterminate = count > 0 && count < targets.length;
    }}
    onChange={(event) => selection.toggle(targets, event.target.checked)}
  />;
}

export function PayrollMemberSelectionBar({ cycleId, count, allowRemove }: { cycleId: string; count: number; allowRemove: boolean }) {
  const selection = useContext(SelectionContext);
  const selected = selection?.selected ?? [];
  return <>
    {selected.length > 0 && <div className={detailStyles.memberSelectionActions} role="group" aria-label="Thao tác với nhân sự đã chọn">
      {allowRemove && <PayrollCycleMutationAction change={{ operation: "remove", id: cycleId, employeeIds: selected }}
        onSaved={() => selection?.toggle(selected, false)}>
        <Trash size={15} aria-hidden="true" /> Xóa
      </PayrollCycleMutationAction>}
      <button type="button" disabled><FileDownload size={15} aria-hidden="true" /> Xuất phiếu lương hàng loạt</button>
    </div>}
    <div className={detailStyles.recordCount} role="status">
      {selected.length ? `Đã chọn ${selected.length} bản ghi` : `Hiển thị ${count ? `1 - ${count}` : "0"} / ${count} bản ghi`}
    </div>
  </>;
}

// Selecting rows swaps the tab row for the bulk actions, like Trial.
export function PayrollSelectionSwitch({ children, selected }: { children: ReactNode; selected: ReactNode }) {
  return useContext(SelectionContext)?.selected.length ? selected : children;
}

export function PayrollSelectionCount({ children }: { children: ReactNode }) {
  const count = useContext(SelectionContext)?.selected.length;
  return count ? <span role="status">Đã chọn <strong>{count}</strong> bản ghi</span> : <span>{children}</span>;
}

export function PayrollBulkActions({ kind }: { kind: "templates" | "products" }) {
  const selection = useContext(SelectionContext);
  const { setStatus, askDelete, pending } = usePayrollRecords();
  const selected = selection?.selected ?? [];
  const clear = () => selection?.toggle(selected, false);
  return <div className={styles.bulk} role="group" aria-label="Thao tác với bản ghi đã chọn">
    <PayrollStatusMenu className={styles.menu} panelClassName={`${styles.options} ${styles.commands}`} disabled={pending}
      onSelect={(active) => setStatus(selected, active, clear)} />
    <button type="button" className={styles.toolbarButton} disabled={pending} onClick={() => askDelete(selected, clear)}><Trash size={15} aria-hidden="true" /> Xóa</button>
    <PayrollListExport kind={kind} filteredIds={[]} />
  </div>;
}

export function PayrollListExport({ kind, filteredIds }: { kind: PayrollExportKind; filteredIds: string[] }) {
  const { url: endpoint, idKey, file, label: noun, fields: exportFields } = payrollListKinds[kind];
  const nounText = noun.toLocaleLowerCase("vi");
  const selection = useContext(SelectionContext);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selected = selection?.selected ?? [];
  const menu = useRef<HTMLDetailsElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [fields, setFields] = useState<string[]>([]);
  const ids = selected.length ? selected : filteredIds;

  async function download(requested?: string[]) {
    if (!ids.length || busy) return;
    if (ids.length > 1000) {
      setError(`Chọn hoặc lọc còn tối đa 1.000 ${nounText} để xuất.`);
      return;
    }
    setError("");
    setBusy(true);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [idKey]: ids, fields: requested })
      });
      if (!response.ok) {
        setError(response.status === 403 ? "Cần quyền quản lý lương và xác thực bảo mật." : `Không xuất được danh sách ${nounText}.`);
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = file;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      dialog.current?.close();
    } catch {
      setError(`Không xuất được danh sách ${nounText}.`);
    } finally {
      setBusy(false);
    }
  }

  return <>
    {error && <span role="alert">{error}</span>}
    <details className={`${styles.menu} ${styles.settingsMenu}`} ref={menu}>
      <summary><Export size={15} aria-hidden="true" /> {busy ? "Đang xuất…" : selected.length ? `Export (${selected.length})` : "Export"}</summary>
      <div className={`${styles.options} ${styles.commands}`}>
        <button type="button" disabled={busy || !ids.length} onClick={() => {
          if (menu.current) menu.current.open = false;
          void download();
        }}>{selected.length ? `Xuất các ${nounText} đã chọn` : "Xuất tất cả"}</button>
        <button type="button" disabled={busy || !ids.length} onClick={() => {
          if (menu.current) menu.current.open = false;
          setFields([]);
          setError("");
          dialog.current?.showModal();
        }}>Chọn trường để export</button>
        <Link href={`${payrollExportsPath}?kind=${kind}` as Route}>Lịch sử export {noun}</Link>
      </div>
    </details>
    <ModalDialog ref={dialog} title="Xuất danh sách" className={styles.exportDialog}
      onCloseRequest={() => { if (!busy) dialog.current?.close(); }} onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <div className={styles.exportFields}>
        <details className={styles.scopeChoices}>
          <summary aria-label="Chọn trường">{fields.length ? exportFields.filter(({ key }) => fields.includes(key)).map(({ label }) => label).join(", ") : "Chọn trường"}<CaretDown size={14} /></summary>
          <div className={`${styles.scopeOptions} ${styles.exportChoices}`}>{exportFields.map(({ key, label }) =>
            <FormCheckbox key={key} label={label} checked={fields.includes(key)} disabled={busy} onChange={(event) => {
              const selected = event.target.checked;
              setFields((previous) => selected ? [...previous, key] : previous.filter((value) => value !== key));
            }} />)}</div>
        </details>
        {error && <p role="alert">{error}</p>}
      </div>
      <ToolbarActions className={styles.exportFooter}>
        <Button disabled={busy} onClick={() => dialog.current?.close()}>Hủy bỏ</Button>
        <Button variant="primary" disabled={!fields.length} isLoading={busy}
          onClick={() => void download(exportFields.filter(({ key }) => fields.includes(key)).map(({ key }) => key))}>Cập nhật</Button>
      </ToolbarActions>
    </ModalDialog>
  </>;
}
