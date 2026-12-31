"use client";

import { CatalogEditDialog } from "@/components/admin/catalog-edit-dialog";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FormCheckbox } from "@/components/ui/form-controls";
import { FormField, FormInput, ModalDialog, StateBlock } from "@/components/ui/primitives";
import { createContractTypesAction, deleteContractTypesAction } from "@/lib/contract-actions";
import type { ContractType } from "@/lib/contracts";
import { datedCsvFilename, exportCsv } from "@/lib/csv-export";
import { Export, FileText, Plus, Trash, X } from "@/lib/icons";
import { ToolbarMenu } from "@/components/ui/toolbar-menu";

// CT-08 (Phase 4 task 5): contract types, laid out like the other personnel catalogs. The number of
// months suggests a contract's end date; empty = open ended.

type DraftRow = { id: string; name: string; durationMonths: string; isProbation: boolean };

const emptyRow = (id: string): DraftRow => ({ id, name: "", durationMonths: "", isProbation: false });
const normalize = (value: string) => value.trim().toLocaleLowerCase("vi");
const duration = (months: number | null) => (months ? `${months} tháng` : "Không xác định");

function CreateDialog({ onClose }: { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const router = useRouter();
  const [rows, setRows] = useState<DraftRow[]>([emptyRow("row-1")]);
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);

  const update = (id: string, change: Partial<DraftRow>) => setRows((current) => current.map((row) => (row.id === id ? { ...row, ...change } : row)));

  const save = () => {
    const bad = rows.find((row) => row.durationMonths && !/^\d{1,3}$/.test(row.durationMonths));
    if (bad) return setError("Số tháng phải là số nguyên (để trống nếu không xác định thời hạn).");
    setError(null);
    start(async () => {
      const result = await createContractTypesAction(rows.map((row) => ({ name: row.name, durationMonths: row.durationMonths ? Number(row.durationMonths) : undefined, isProbation: row.isProbation })));
      if (!result.ok) return setError(result.error);
      router.refresh();
      onClose();
    });
  };

  return (
    <ModalDialog className="position-catalog-dialog salary-component-dialog" ref={dialogRef} title="Tạo mới Loại hợp đồng" onCloseRequest={onClose}>
      <div className="account-dialog-form position-catalog-dialog-form">
        <div className="salary-component-create-rows">
          {rows.map((row) => (
            <div className="salary-component-create-row contract-type-create-row" key={row.id}>
              <FormField label={<>Tên loại hợp đồng <b>*</b></>}>
                <FormInput placeholder="VD: Hợp đồng xác định thời hạn" value={row.name} minLength={2} onChange={(event) => update(row.id, { name: event.target.value })} />
              </FormField>
              <FormField label="Thời hạn (tháng)">
                <FormInput inputMode="numeric" placeholder="Không xác định" value={row.durationMonths} onChange={(event) => update(row.id, { durationMonths: event.target.value.replace(/[^\d]/g, "") })} />
              </FormField>
              <FormCheckbox label="Hợp đồng thử việc" checked={row.isProbation} onChange={(event) => update(row.id, { isProbation: event.target.checked })} />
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
          <button className="primary-button" disabled={saving} type="button" onClick={save}>{saving ? "ĐANG CẬP NHẬT..." : "CẬP NHẬT"}</button>
        </div>
      </div>
    </ModalDialog>
  );
}

export function ContractTypeSettingsBoard({ types, error, query = "" }: { types: ContractType[]; error?: string; query?: string }) {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<ContractType | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [deleting, start] = useTransition();
  const visible = useMemo(() => {
    const needle = normalize(query);
    return needle ? types.filter((item) => [item.name, item.code].some((value) => normalize(value).includes(needle))) : types;
  }, [types, query]);
  const allSelected = visible.length > 0 && visible.every((item) => selectedIds.includes(item.id));

  const deleteSelected = () => {
    if (!selectedIds.length || !window.confirm(`Xóa ${selectedIds.length} loại hợp đồng đã chọn? Loại đã có hợp đồng không xóa được, hãy chuyển sang Không hoạt động.`)) return;
    setMessage(null);
    start(async () => {
      const result = await deleteContractTypesAction(selectedIds);
      if (!result.ok) return setMessage(result.error);
      setSelectedIds([]);
      router.refresh();
    });
  };

  const exportRows = () =>
    exportCsv({
      filename: datedCsvFilename("loai-hop-dong"),
      rows: visible,
      columns: [
        { header: "Mã", value: (item) => item.code },
        { header: "Tên loại hợp đồng", value: (item) => item.name },
        { header: "Thời hạn", value: (item) => duration(item.durationMonths) },
        { header: "Thử việc", value: (item) => (item.isProbation ? "Có" : "Không") },
        { header: "Trạng thái", value: (item) => (item.status === "active" ? "Hoạt động" : "Không hoạt động") }
      ]
    });

  return (
    <section className="personnel-catalog-panel personnel-title-catalog-panel salary-component-panel" aria-labelledby="contract-type-title">
      <header className="personnel-catalog-header personnel-title-catalog-header">
        {selectedIds.length ? (
          <div className="personnel-catalog-selection-heading">
            <h2 className="sr-only" id="contract-type-title">Loại hợp đồng</h2>
            <button className="personnel-catalog-selection-action" disabled={deleting} type="button" onClick={deleteSelected}>
              <Trash size={16} weight="duotone" aria-hidden="true" />
              {deleting ? "Đang xóa" : "Xóa"}
            </button>
          </div>
        ) : (
          <div className="personnel-title-tabs" role="tablist" aria-label="Danh mục hợp đồng">
            <a aria-selected="true" className="is-active" href="/admin/settings/contract-types" id="contract-type-title" role="tab">Loại hợp đồng</a>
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
        <StateBlock tone="error" title="Chưa tải được danh mục loại hợp đồng">{error}</StateBlock>
      ) : visible.length === 0 ? (
        <div className="personnel-level-empty workplace-empty">
          <FileText size={32} weight="duotone" aria-hidden="true" />
          <span>Không tìm thấy kết quả nào</span>
        </div>
      ) : (
        <div className="personnel-catalog-table-shell" tabIndex={0} aria-label="Bảng loại hợp đồng có thể cuộn ngang">
          <table className="personnel-catalog-table salary-component-table">
            <thead>
              <tr>
                <th scope="col">
                  <FormCheckbox label={<span className="sr-only">Chọn tất cả</span>} checked={allSelected} onChange={() => setSelectedIds(allSelected ? [] : visible.map((item) => item.id))} />
                </th>
                <th scope="col">Tên loại hợp đồng</th>
                <th scope="col">Thời hạn</th>
                <th scope="col">Thử việc</th>
                <th scope="col">Mô tả</th>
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
                  <td>{duration(item.durationMonths)}</td>
                  <td>{item.isProbation ? "Có" : "Không"}</td>
                  <td>{item.description ?? "—"}</td>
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
          resource="contract-types"
          itemId={editing.id}
          title="Sửa loại hợp đồng"
          fields={[
            { name: "name", label: "Tên loại hợp đồng", required: true },
            { name: "durationMonths", label: "Thời hạn (tháng)", type: "number" },
            { name: "description", label: "Mô tả" }
          ]}
          initial={editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </section>
  );
}
