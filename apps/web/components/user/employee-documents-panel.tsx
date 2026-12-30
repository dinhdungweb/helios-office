"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {RequestCloudPicker} from "./request-cloud-picker";
import css from "./admin-profile.module.css";
import { CollapseButton } from "@/components/user/collapse-button";
import { FormSelect } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import type { EmployeeDirectoryRecord } from "@/lib/employee-directory-api";
import { deleteEmployeeDocumentAction, uploadEmployeeDocumentAction } from "@/lib/employee-profile-actions";
import { FileText, Trash, UploadSimple } from "@/lib/icons";

type ProfileDocument = NonNullable<EmployeeDirectoryRecord["documents"]>[number];
type DocumentAction = { kind: "upload" } | { kind: "delete"; document: ProfileDocument };

const IMAGE_OPTIONS = [
  { value: "identityFrontImage", label: "Ảnh CC/CCCD/CMND mặt trước" },
  { value: "identityBackImage", label: "Ảnh CC/CCCD/CMND mặt sau" },
  { value: "passportImage", label: "Ảnh hộ chiếu" }
];
const CERTIFICATES = { value: "certificateAttachment", label: "Bằng cấp, chứng chỉ" };
const OTHER_DOCUMENTS = { value: "attachments", label: "Tài liệu đính kèm" };
const UPLOAD_OPTIONS = [OTHER_DOCUMENTS, ...IMAGE_OPTIONS, CERTIFICATES];
const IMAGE_FIELDS = new Set(IMAGE_OPTIONS.map((option) => option.value));
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function documentHref(employeeId: string, documentId: string) {
  return `/api/employees/${encodeURIComponent(employeeId)}/documents/${encodeURIComponent(documentId)}`;
}

export function EmployeeDocumentDialog({ employeeId, action, onClose, fromLibrary=false }: {
  fromLibrary?:boolean;
  employeeId: string;
  action: DocumentAction;
  onClose: () => void;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [picked,pick]=useState<File>();
  const [fieldName, setFieldName] = useState(UPLOAD_OPTIONS[0].value);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if(fromLibrary&&action.kind==="upload"){
      if(!picked)return setError("Chọn tệp từ thư viện HOffice.");
      form.set("file",picked);
    }
    setError("");
    start(async () => {
      const result = action.kind === "upload"
        ? await uploadEmployeeDocumentAction(employeeId, form)
        : await deleteEmployeeDocumentAction(employeeId, action.document.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
      onClose();
    });
  }

  const title = action.kind === "upload" ? "Tải lên tài liệu" : "Xóa tài liệu";
  const close = () => { if (!pending) onClose(); };
  return (
    <ModalDialog ref={dialogRef} title={title} className="employee-document-dialog" onCloseRequest={close}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.querySelector(".form-control[aria-expanded='true']")) event.preventDefault();
      }}
      onCancel={(event) => { event.preventDefault(); close(); }}>
      <form className="account-dialog-form" onSubmit={submit}>
        {action.kind === "upload" ? (
          <>
            <div className="account-dialog-field">
              <span>Nhóm tài liệu</span>
              <FormSelect floating name="fieldName" ariaLabel="Nhóm tài liệu" menuLabel="Nhóm tài liệu"
                options={UPLOAD_OPTIONS} defaultValue={fieldName} placeholder="Chọn nhóm tài liệu"
                onValueChange={setFieldName} disabled={pending} />
            </div>
            {fromLibrary ? (
              <div className={css.library}>
                {picked ? <p>{picked.name} <button type="button" disabled={pending} className="secondary-button" onClick={()=>pick(undefined)}>Chọn lại</button></p>
                : <RequestCloudPicker id="profile-admin-library" disabled={pending} onSelect={pick} onClose={close}/>}
              </div>
            ) : <label className="account-dialog-field">
              <span>Tệp đính kèm</span>
              <input name="file" type="file" required disabled={pending}
                accept={IMAGE_FIELDS.has(fieldName) ? IMAGE_TYPES.join(",") : ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"} />
            </label>}
            <p className="password-dialog-target">Dung lượng tối đa 5 MB mỗi tệp.</p>
          </>
        ) : <p>Bạn muốn xóa <strong>{action.document.fileName}</strong> khỏi hồ sơ?</p>}
        {error ? <p role="alert" className="account-dialog-error">{error}</p> : null}
        <div className="account-dialog-actions">
          <button type="button" className="secondary-button" disabled={pending} onClick={close}>Hủy</button>
          <button type="submit" className="primary-button" disabled={pending || (fromLibrary && !picked)}>
            {pending ? "Đang xử lý…" : action.kind === "upload" ? "Tải lên" : "Xóa tài liệu"}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function EmployeeDocumentsPanel({ employeeId, documents = [], canManage = false }: {
  employeeId: string;
  documents?: ProfileDocument[];
  canManage?: boolean;
}) {
  const [action, setAction] = useState<DocumentAction | null>(null);
  const sections = [
    ...IMAGE_OPTIONS.map((option) => ({ ...option, files: documents.filter((file) => file.fieldName === option.value) })),
    { ...CERTIFICATES, files: documents.filter((file) => file.fieldName === CERTIFICATES.value) },
    { ...OTHER_DOCUMENTS, files: documents.filter((file) => !IMAGE_FIELDS.has(file.fieldName) && file.fieldName !== CERTIFICATES.value) }
  ];

  return (
    <section className="employee-profile-panel" aria-labelledby="profile-resume-documents">
      <header className="employee-profile-panel-header">
        <h2 id="profile-resume-documents">Tài liệu hồ sơ</h2>
        <div className="profile-document-actions">
          {canManage ? (
            <button type="button" className="secondary-button" aria-haspopup="dialog" onClick={() => setAction({ kind: "upload" })}>
              <UploadSimple size={16} aria-hidden="true" /> Tải lên
            </button>
          ) : null}
          <CollapseButton label="Tài liệu hồ sơ" />
        </div>
      </header>
      <div className="profile-document-list">
        {sections.filter(section => section.files.length).map((section) => (
          <section className="profile-document-section" aria-labelledby={`profile-document-${section.value}`} key={section.value}>
            <h3 id={`profile-document-${section.value}`}>{section.label}</h3>
            {section.files.length ? (
              <ul className="contract-file-list profile-document-files">
                {section.files.map((file) => {
                  const href = documentHref(employeeId, file.id);
                  const image = IMAGE_TYPES.includes(file.mimeType);
                  return (
                    <li key={file.id}>
                      <FileText size={17} aria-hidden="true" />
                      <a href={image ? `${href}?inline=1` : href} target="_blank" rel="noreferrer">{file.fileName}</a>
                      {image ? <a href={href} aria-label={`Tải xuống ${file.fileName}`}>Tải xuống</a> : null}
                      {canManage ? (
                        <button type="button" className="contract-row-action" aria-label={`Xóa ${file.fileName}`}
                          onClick={() => setAction({ kind: "delete", document: file })}>
                          <Trash size={15} aria-hidden="true" />
                        </button>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : <p className="profile-document-empty">{IMAGE_FIELDS.has(section.value) ? "Chưa có ảnh" : "Chưa có tài liệu"}</p>}
          </section>
        ))}
      </div>
      {action ? <EmployeeDocumentDialog employeeId={employeeId} action={action} onClose={() => setAction(null)} /> : null}
    </section>
  );
}
