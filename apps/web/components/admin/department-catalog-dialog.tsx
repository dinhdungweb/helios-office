"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { FormSelect } from "@/components/ui/form-controls";
import { FormField, FormInput, ModalDialog } from "@/components/ui/primitives";
import { catalogOptions } from "@/lib/department-directory";
import { saveDepartmentCatalogAction, type SavedDepartmentCatalog } from "@/lib/department-tools-actions";
import type { CatalogKind, DepartmentCatalogItem } from "@/lib/org-chart-api";

const words = {
  businessUnit: { create: "Tạo mới nghiệp vụ", edit: "Sửa nghiệp vụ", quick: "Tạo mới khối nghiệp vụ", name: "Tên nghiệp vụ", quickName: "Tên nghiệp vụ" },
  departmentType: { create: "Tạo mới loại phòng ban", edit: "Sửa loại phòng ban", quick: "Loại phòng ban", name: "Tiêu đề", quickName: "Loại phòng ban" }
} satisfies Record<CatalogKind, Record<string, string>>;

export function useModal() {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  return dialog;
}

// HR-09: form of a "Khối nghiệp vụ" or "Loại phòng ban". `quick` is the short one opened by "+" in a department form.
export function DepartmentCatalogDialog({ kind, item, quick = false, title, onClose, onSaved }: {
  kind: CatalogKind;
  item?: { id?: string; name: string; active: boolean };
  quick?: boolean;
  title?: string;
  onClose: () => void;
  onSaved: (saved: SavedDepartmentCatalog) => void;
}) {
  const dialog = useModal();
  const [name, setName] = useState(item?.name ?? "");
  const [status, setStatus] = useState(item && !item.active ? "inactive" : "active");
  const [error, setError] = useState("");
  const [saving, save] = useTransition();
  const text = words[kind];
  const label = quick ? text.quickName : text.name;

  // In a portal: a form cannot sit inside the department form.
  return createPortal(
    <ModalDialog ref={dialog} className="business-unit-dialog org-department-dialog org-department-dialog--quick" title={title ?? (quick ? text.quick : item?.id ? text.edit : text.create)}
      onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }} onCloseRequest={() => { if (!saving) onClose(); }}>
      <form className="account-dialog-form org-department-form business-unit-form" autoComplete="off" onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setError("");
        save(async () => {
          const result = await saveDepartmentCatalogAction(kind, { name: name.trim(), active: status === "active" }, item?.id);
          if (result.ok) onSaved(result.data);
          else setError(result.error);
        });
      }}>
        <div className="account-dialog-grid org-department-form-grid business-unit-form-grid">
          <FormField label={<>{label} <b aria-hidden="true">*</b></>} wide>
            <FormInput autoFocus required pattern=".*\S.*" maxLength={200} placeholder={label} value={name} onChange={(event) => setName(event.target.value)} />
          </FormField>
          {quick ? null : <FormField label="Trạng thái" wide>
            <FormSelect ariaLabel="Chọn trạng thái" menuLabel="Trạng thái" placeholder="Trạng thái" value={status} onValueChange={setStatus}
              options={[{ label: "Hoạt động", value: "active" }, { label: "Không hoạt động", value: "inactive" }]} />
          </FormField>}
        </div>
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions org-department-actions business-unit-actions">
          <button className="secondary-button" type="button" onClick={onClose} disabled={saving}>HỦY BỎ</button>
          <button className="primary-button" type="submit" disabled={saving}>{saving ? "ĐANG XỬ LÝ" : "CẬP NHẬT"}</button>
        </div>
      </form>
    </ModalDialog>, document.body
  );
}

// The choice in a department form, with "+" to add a missing one on the spot.
export function DepartmentCatalogSelect({ kind, catalogs, defaultValue }: { kind: CatalogKind; catalogs: DepartmentCatalogItem[]; defaultValue?: string | null }) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [added, setAdded] = useState<{ value: string; label: string }[]>([]);
  const [creating, setCreating] = useState<string | null>(null);
  const title = kind === "businessUnit" ? "khối nghiệp vụ" : "loại phòng ban";
  const known = catalogOptions(catalogs, kind, value);

  return <>
    <FormSelect creatable registeredOnly clearable maxLength={200} name={kind} ariaLabel={`Chọn ${title}`} menuLabel={`Danh sách ${title}`}
      placeholder={kind === "businessUnit" ? "Khối nghiệp vụ" : "Loại phòng ban"} value={value} onValueChange={setValue}
      options={[...known, ...added.filter((option) => !known.some((other) => other.value === option.value))]}
      onCreateOption={setCreating} createOptionLabel={kind === "businessUnit" ? "Tạo mới khối nghiệp vụ" : "Tạo mới loại phòng ban"} />
    {creating !== null ? <DepartmentCatalogDialog quick kind={kind} item={{ name: creating, active: true }} onClose={() => setCreating(null)}
      onSaved={(saved) => {
        setAdded((options) => [...options, { value: saved.id, label: saved.name }]);
        setValue(saved.id);
        setCreating(null);
      }} /> : null}
  </>;
}

export function DepartmentConfirmDialog({ children, pending, onConfirm, onClose }: { children: string; pending: boolean; onConfirm: () => void; onClose: () => void }) {
  const dialog = useModal();
  return (
    <ModalDialog ref={dialog} className="department-bulk-confirm-dialog" title="Xác nhận"
      onCancel={(event) => { event.preventDefault(); if (!pending) onClose(); }} onCloseRequest={() => { if (!pending) onClose(); }}>
      <div className="department-bulk-confirm-form">
        <p>{children}</p>
        <footer className="account-dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose} disabled={pending}>HỦY BỎ</button>
          <button className="primary-button" type="button" onClick={onConfirm} disabled={pending}>{pending ? "ĐANG XỬ LÝ" : "ĐỒNG Ý"}</button>
        </footer>
      </div>
    </ModalDialog>
  );
}
