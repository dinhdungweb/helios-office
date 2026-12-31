"use client";

import { CatalogEditDialog } from "@/components/admin/catalog-edit-dialog";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { FormField, FormInput, ModalDialog, StateBlock } from "@/components/ui/primitives";
import { datedCsvFilename, exportCsv } from "@/lib/csv-export";
import { Export, FileText, Plus, Trash, X } from "@/lib/icons";
import { createSalaryComponentsAction, deleteSalaryComponentsAction } from "@/lib/salary-profile-actions";
import { SALARY_KIND_LABEL, type SalaryComponent, type SalaryComponentKind } from "@/lib/salary-profiles";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

// PY-05 (minimal, Phase 4 task 4): salary and allowance items, laid out like the other personnel
// catalogs (Chế độ phúc lợi…). Creating / editing needs permission.salary.manage (checked by the API).

type DraftRow = { id: string; name: string; kind: SalaryComponentKind; taxable: boolean; insurable: boolean; description: string };

const KIND_OPTIONS = (Object.keys(SALARY_KIND_LABEL) as SalaryComponentKind[]).map((kind) => ({ value: kind, label: SALARY_KIND_LABEL[kind] }));
const emptyRow = (id: string): DraftRow => ({ id, name: "", kind: "allowance", taxable: true, insurable: false, description: "" });
const normalize = (value: string) => value.trim().toLocaleLowerCase("vi");
const yesNo = (value: boolean) => (value ? "Có" : "Không");

function CreateDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const router = useRouter();
  const [rows, setRows] = useState<DraftRow[]>([emptyRow("row-1")]);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, startSaving] = useTransition();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const update = (id: string, change: Partial<DraftRow>) => setRows((current) => current.map((row) => (row.id === id ? { ...row, ...change } : row)));

  const save = () => {
    setError(null);
    startSaving(async () => {
      const result = await createSalaryComponentsAction(rows.map(({ name, kind, taxable, insurable, description }) => ({ name, kind, taxable, insurable, description })));
      if (!result.ok) return setError(result.error);
      router.refresh();
      onClose();
    });
  };

  return (
    <ModalDialog className="position-catalog-dialog salary-component-dialog" ref={dialogRef} title="Tạo mới Thành phần lương" onCloseRequest={onClose}>
      <div className="account-dialog-form position-catalog-dialog-form">
        <div className="salary-component-create-rows">
          {rows.map((row) => (
            <div className="salary-component-create-row" key={row.id}>
              <FormField label={<>Tên khoản <b>*</b></>}>
                <FormInput placeholder="VD: Phụ cấp ăn trưa" value={row.name} minLength={2} onChange={(event) => update(row.id, { name: event.target.value })} />
              </FormField>
              <FormField label={<>Loại <b>*</b></>}>
                <FormSelect ariaLabel="Chọn loại" defaultValue={row.kind} menuLabel="Loại" options={KIND_OPTIONS} placeholder="Loại" onValueChange={(value) => update(row.id, { kind: value as SalaryComponentKind })} />
              </FormField>
              <FormCheckbox label="Tính thuế TNCN" checked={row.taxable} onChange={(event) => update(row.id, { taxable: event.target.checked })} />
              <FormCheckbox label="Tính vào lương đóng BHXH" checked={row.insurable} onChange={(event) => update(row.id, { insurable: event.target.checked })} />
              <button className="personnel-title-remove-row" type="button" aria-label="Xóa dòng" onClick={() => setRows((current) => (current.length === 1 ? [emptyRow(current[0].id)] : current.filter((item) => item.id !== row.id)))}>
                <X size={19} weight="duotone" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
        <button className="personnel-title-add-row" type="button" aria-label="Thêm dòng" onClick={() => setRows((current) => [...current, emptyRow(`row-${crypto.randomUUID()}`)])}>
          <Plus size={17} weight="duotone" aria-hidden="true" />
        </button>
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions position-catalog-dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose}>HỦY BỎ</button>
          <button className="primary-button" disabled={isSaving} type="button" onClick={save}>{isSaving ? "ĐANG CẬP NHẬT..." : "CẬP NHẬT"}</button>
        </div>
      </div>
    </ModalDialog>
  );
}

export function SalaryComponentSettingsBoard({ components, error, query = "" }: { components: SalaryComponent[]; error?: string; query?: string }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<SalaryComponent | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [isDeleting, startDeleting] = useTransition();
  const visible = useMemo(() => {
    const needle = normalize(query);
    return needle ? components.filter((item) => [item.name, item.code, SALARY_KIND_LABEL[item.kind]].some((value) => normalize(value).includes(needle))) : components;
  }, [components, query]);
  const allSelected = visible.length > 0 && visible.every((item) => selectedIds.includes(item.id));

  const deleteSelected = () => {
    if (!selectedIds.length || !window.confirm(`Xóa ${selectedIds.length} khoản đã chọn? Khoản đã dùng trong hồ sơ lương không xóa được, hãy chuyển sang Không hoạt động.`)) return;
    setMessage(null);
    startDeleting(async () => {
      const result = await deleteSalaryComponentsAction(selectedIds);
      if (!result.ok) return setMessage(result.error);
      setSelectedIds([]);
      router.refresh();
    });
  };

  const exportRows = () =>
    exportCsv({
      filename: datedCsvFilename("thanh-phan-luong"),
      rows: visible,
      columns: [
        { header: "Mã", value: (item) => item.code },
        { header: "Tên khoản", value: (item) => item.name },
        { header: "Loại", value: (item) => SALARY_KIND_LABEL[item.kind] },
        { header: "Tính thuế TNCN", value: (item) => yesNo(item.taxable) },
        { header: "Tính BHXH", value: (item) => yesNo(item.insurable) },
        { header: "Trạng thái", value: (item) => (item.status === "active" ? "Hoạt động" : "Không hoạt động") }
      ]
    });

  return (
    <section className="personnel-catalog-panel personnel-title-catalog-panel salary-component-panel" aria-labelledby="salary-component-title">
      <header className="personnel-catalog-header personnel-title-catalog-header">
        {selectedIds.length ? (
          <div className="personnel-catalog-selection-heading">
            <h2 className="sr-only" id="salary-component-title">Thành phần lương</h2>
            <button className="personnel-catalog-selection-action" disabled={isDeleting} type="button" onClick={deleteSelected}>
              <Trash size={16} weight="duotone" aria-hidden="true" />
              {isDeleting ? "Đang xóa" : "Xóa"}
            </button>
          </div>
        ) : (
          <div className="personnel-title-tabs" role="tablist" aria-label="Danh mục lương">
            <a aria-selected="true" className="is-active" href="/admin/settings/salary-components" id="salary-component-title" role="tab">Thành phần lương</a>
          </div>
        )}
        <ToolbarMenu className="personnel-catalog-actions">
          <button type="button" onClick={() => setCreating(true)}>
            <Plus size={16} weight="duotone" aria-hidden="true" />
            Tạo mới
          </button>
          <button type="button" onClick={exportRows}>
            <Export size={16} weight="duotone" aria-hidden="true" />
            Export
          </button>
        </ToolbarMenu>
      </header>

      {message ? <p className="personnel-catalog-message is-error" role="alert">{message}</p> : null}
      {error ? (
        <StateBlock tone="error" title="Chưa tải được danh mục thành phần lương">{error}</StateBlock>
      ) : visible.length === 0 ? (
        <div className="personnel-level-empty workplace-empty">
          <FileText size={32} weight="duotone" aria-hidden="true" />
          <span>Không tìm thấy kết quả nào</span>
        </div>
      ) : (
        <div className="personnel-catalog-table-shell" tabIndex={0} aria-label="Bảng thành phần lương có thể cuộn ngang">
          <table className="personnel-catalog-table salary-component-table">
            <thead>
              <tr>
                <th scope="col">
                  <FormCheckbox label={<span className="sr-only">Chọn tất cả</span>} checked={allSelected} onChange={() => setSelectedIds(allSelected ? [] : visible.map((item) => item.id))} />
                </th>
                <th scope="col">Tên khoản</th>
                <th scope="col">Loại</th>
                <th scope="col">Tính thuế TNCN</th>
                <th scope="col">Tính BHXH</th>
                <th scope="col">Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => (
                <tr className={item.status === "archived" ? "is-archived" : undefined} key={item.id}>
                  <td>
                    <FormCheckbox
                      label={<span className="sr-only">Chọn {item.name}</span>}
                      checked={selectedIds.includes(item.id)}
                      onChange={() => setSelectedIds((current) => (current.includes(item.id) ? current.filter((id) => id !== item.id) : [...current, item.id]))}
                    />
                  </td>
                  <td>
                    <button className="catalog-edit-link" type="button" title="Sửa" aria-label={`Sửa ${item.name}`} onClick={() => setEditing(item)}>
                      <strong>{item.name}</strong>
                    </button>
                    <small>{item.code}</small>
                  </td>
                  <td>{SALARY_KIND_LABEL[item.kind]}</td>
                  <td>{yesNo(item.taxable)}</td>
                  <td>{yesNo(item.insurable)}</td>
                  <td><span className="internal-penalty-status">{item.status === "active" ? "Hoạt động" : "Không hoạt động"}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {creating ? <CreateDialog onClose={() => setCreating(false)} /> : null}
      {editing ? (
        <CatalogEditDialog
          resource="salary-components"
          itemId={editing.id}
          title="Sửa thành phần lương"
          fields={[
            { name: "name", label: "Tên khoản", required: true },
            { name: "kind", label: "Loại", type: "select", options: KIND_OPTIONS },
            { name: "taxable", label: "Tính thuế TNCN", type: "select", options: [{ value: "true", label: "Có" }, { value: "false", label: "Không" }] },
            { name: "insurable", label: "Tính vào lương đóng BHXH", type: "select", options: [{ value: "true", label: "Có" }, { value: "false", label: "Không" }] },
            { name: "description", label: "Mô tả" }
          ]}
          initial={{ ...editing, taxable: String(editing.taxable), insurable: String(editing.insurable) }}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </section>
  );
}
