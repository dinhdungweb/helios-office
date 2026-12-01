"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { FormSelect } from "@/components/ui/form-controls";
import { FormField, FormInput, ModalDialog, StateBlock } from "@/components/ui/primitives";
import { deleteContractTemplate, saveContractTemplate } from "@/lib/contract-template-actions";
import type { ContractTemplate, ContractTemplatesData } from "@/lib/contract-templates-api";
import type { ContractType } from "@/lib/contracts";
import { FileText, PencilSimple, Plus, Trash } from "@/lib/icons";

function TemplateEditor({ template, types, fields, onClose }: {
  template: ContractTemplate | null;
  types: ContractType[];
  fields: Record<string, string>;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("file");
    if (file instanceof File && file.size > 5 * 1024 * 1024) {
      setError("Tệp mẫu lớn hơn 5 MB.");
      return;
    }
    setError("");
    start(async () => {
      const result = await saveContractTemplate(template?.id ?? null, data);
      if (!result.ok) return setError(result.error);
      router.refresh();
      onClose();
    });
  }

  function close() {
    if (!pending) onClose();
  }

  return (
    <ModalDialog ref={dialogRef} className="contract-dialog contract-template-editor-dialog" title={template ? "Cập nhật mẫu hợp đồng" : "Tạo mẫu hợp đồng"} onCloseRequest={close}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.querySelector(".form-control[aria-expanded='true']")) event.preventDefault();
      }}
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <form className="account-dialog-form contract-dialog-form" onSubmit={submit}>
        <FormField label="Tên mẫu">
          <FormInput name="name" maxLength={160} required defaultValue={template?.name} />
        </FormField>
        <div className="form-field">
          <span>Loại hợp đồng</span>
          <FormSelect floating name="contractTypeId" ariaLabel="Loại hợp đồng" menuLabel="Loại hợp đồng" placeholder="Tất cả loại hợp đồng"
            defaultValue={template?.contractType?.id ?? ""} options={[
              { value: "", label: "Tất cả loại hợp đồng" },
              ...(template?.contractType && !types.some((type) => type.id === template.contractType?.id)
                ? [{ value: template.contractType.id, label: template.contractType.name }] : []),
              ...types.map((type) => ({ value: type.id, label: type.name }))
            ]} />
        </div>
        <div className="form-field">
          <span>Trạng thái</span>
          <FormSelect floating name="status" ariaLabel="Trạng thái" menuLabel="Trạng thái" placeholder="Chọn trạng thái" defaultValue={template?.status ?? "active"}
            options={[{ value: "active", label: "Hoạt động" }, { value: "archived", label: "Không hoạt động" }]} />
        </div>
        <FormField label={template ? "Thay tệp Word" : "Tệp Word (.docx)"}>
          <input type="file" name="file" accept=".docx" required={!template} />
        </FormField>
        {template ? <p className="salary-dialog-hint">Tệp hiện tại là {template.fileName}.</p> : null}
        <details>
          <summary>Danh sách từ khóa</summary>
          <dl className="contract-template-fields">
            {Object.entries(fields).map(([name, label]) => (
              <div key={name}><dt><code>{`{{${name}}}`}</code></dt><dd>{label}</dd></div>
            ))}
          </dl>
        </details>
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions">
          <button className="secondary-button" type="button" disabled={pending} onClick={close}>Đóng</button>
          <button className="primary-button" type="submit" disabled={pending}>{pending ? "Đang lưu…" : "Cập nhật"}</button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function ContractTemplateCatalog({ data, types }: { data: ContractTemplatesData; types: ContractType[] }) {
  const router = useRouter();
  const [editor, setEditor] = useState<{ template: ContractTemplate | null } | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <main className="personnel-contract-page" aria-label="Mẫu hợp đồng">
      <section className="personnel-catalog-panel personnel-title-catalog-panel" aria-labelledby="contract-template-title">
        <header className="personnel-catalog-header personnel-title-catalog-header">
          <div className="personnel-title-tabs">
            <a href="/apps/personnel-contract-contract">Hợp đồng</a>
            <h2 className="contract-template-heading" id="contract-template-title">Mẫu hợp đồng</h2>
          </div>
          {data.canManage ? (
            <div className="personnel-catalog-actions">
              <button type="button" onClick={() => setEditor({ template: null })}><Plus size={16} aria-hidden="true" /> Tạo mới</button>
            </div>
          ) : null}
        </header>
        {error ? <p className="account-dialog-error contract-panel-message" role="alert">{error}</p> : null}
        {data.error ? <StateBlock tone="error" title="Không tải được mẫu hợp đồng">{data.error}</StateBlock> :
          data.items.length ? (
            <div className="personnel-contract-detail-table-shell" tabIndex={0} aria-label="Bảng mẫu hợp đồng">
              <table className="personnel-contract-detail-table">
                <thead><tr>
                  <th scope="col">Tên mẫu</th><th scope="col">Loại hợp đồng</th><th scope="col">Tệp Word</th><th scope="col">Trạng thái</th>
                  {data.canManage ? <th scope="col">Thao tác</th> : null}
                </tr></thead>
                <tbody>{data.items.map((template) => (
                  <tr key={template.id}>
                    <td>{template.name}</td>
                    <td>{template.contractType?.name ?? "Tất cả"}</td>
                    <td>{data.canManage ? <a href={`/api/files/${encodeURIComponent(template.fileId)}?download=1`}>{template.fileName}</a> : template.fileName}</td>
                    <td>{template.status === "active" ? "Hoạt động" : "Không hoạt động"}</td>
                    {data.canManage ? <td>
                      <button type="button" className="contract-row-action" aria-label={`Sửa ${template.name}`} onClick={() => setEditor({ template })}><PencilSimple size={15} /></button>
                      <button type="button" className="contract-row-action" disabled={pending} aria-label={`Xóa ${template.name}`} onClick={() => {
                        if (!window.confirm(`Xóa mẫu “${template.name}”?`)) return;
                        setError("");
                        start(async () => {
                          const result = await deleteContractTemplate(template.id);
                          if (!result.ok) return setError(result.error);
                          router.refresh();
                        });
                      }}><Trash size={15} /></button>
                    </td> : null}
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <div className="personnel-level-empty workplace-empty"><FileText size={32} aria-hidden="true" /><span>Chưa có mẫu hợp đồng</span></div>}
      </section>
      {editor ? <TemplateEditor template={editor.template} types={types} fields={data.fields} onClose={() => setEditor(null)} /> : null}
    </main>
  );
}
