"use client";

import {useLayout,LayoutEditor,ConfirmContractDelete} from "./contract-preferences";
import { Fragment, useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import css from "./contracts.module.css";
import { commentOnContract, deleteContractScanAction, terminateContractAction, uploadContractScanAction } from "@/lib/contract-actions";
import { renderContractTemplate } from "@/lib/contract-template-actions";
import type { ContractTemplate } from "@/lib/contract-templates-api";
import type { ContractFormOptions } from "@/lib/contract-form-options";
import { TERMINATION_REASON_LABEL, type ContractDetail, type TerminationReason } from "@/lib/contracts";

import { PaperPlaneTilt, ArchiveRestore, CaretDown, Certificate, FormTemplate, LinkSimple, PencilSimple, Paperclip, Plus, Trash } from "@/lib/icons";
import { AppendixDialog } from "./appendix-editor";


// Phase 4 task 5: the interactive parts of the contract page (like 1Office: Thanh lý / Tạo mới /
// Phụ lục in the top bar, appendices and attachments panels).

function Dialog({ title, className, onClose, children }: { title: string; className?: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement | null>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, []);
  return (
    <ModalDialog className={["contract-dialog", className].filter(Boolean).join(" ")} ref={ref} title={title} onCloseRequest={onClose}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.querySelector(".form-menu-floating")) event.preventDefault();
      }}>
      {children}
    </ModalDialog>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return (
    <label className="salary-editor-field contract-dialog-field">
      <span>
        {label}
        {required ? <b> *</b> : null}
      </span>
      {children}
    </label>
  );
}

const REASON_OPTIONS = (Object.keys(TERMINATION_REASON_LABEL) as TerminationReason[]).map((reason) => ({ value: reason, label: TERMINATION_REASON_LABEL[reason] }));

function TerminateDialog({ contract, onClose }: { contract: ContractDetail; onClose: () => void }) {
  const router = useRouter();
  const [date, setDate] = useState("");
  const [reason, setReason] = useState<TerminationReason | "">("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const save = () => {
    if (!date) return setError("Chọn ngày thanh lý.");
    if (!reason) return setError("Chọn lý do thanh lý.");
    setError(null);
    start(async () => {
      const result = await terminateContractAction(contract.id, { terminatedAt: date, reason, note: note.trim() || undefined });
      if (!result.ok) return setError(result.error);
      router.refresh();
      onClose();
    });
  };
  return (
    <Dialog title="Thanh lý hợp đồng" onClose={onClose}>
      <div className="account-dialog-form contract-dialog-form">
        <Field label="Ngày thanh lý" required>
          <FormDatePicker placeholder="dd/mm/yyyy" onValueChange={setDate} />
        </Field>
        <Field label="Lý do thanh lý" required>
          <FormSelect ariaLabel="Chọn lý do thanh lý" menuLabel="Lý do thanh lý" options={REASON_OPTIONS} placeholder="Chọn lý do thanh lý" onValueChange={(value) => setReason(value as TerminationReason)} />
        </Field>
        {reason ? (
          <Field label={reason === "resignation" ? "Lý do thôi việc" : "Ghi chú"}>
            <input value={note} maxLength={2000} placeholder="Nhập" onChange={(event) => setNote(event.target.value)} />
          </Field>
        ) : null}
        <p className="salary-dialog-hint">Hợp đồng áp dụng tới hết ngày thanh lý. Thao tác này không hoàn tác được.</p>
        {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
        <div className="account-dialog-actions">
          <button className="secondary-button" type="button" onClick={onClose}>HỦY BỎ</button>
          <button className="primary-button" disabled={saving} type="button" onClick={save}>{saving ? "ĐANG LƯU..." : "CẬP NHẬT"}</button>
        </div>
      </div>
    </Dialog>
  );
}

function ContractTemplateMenu({ contractId, templates, error }: {
  contractId: string; templates: ContractTemplate[]; error?: string;
}) {
  const router = useRouter();
  const menuId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [download, setDownload] = useState("");
  const [failure, setFailure] = useState("");
  const [pending, start] = useTransition();

  useEffect(() => {
    const popup = menu.current;
    const anchor = trigger.current;
    if (!popup || !anchor) return;

    function placeMenu() {
      if (!popup || !anchor) return;
      const rect = anchor.getBoundingClientRect();
      const margin = 8;
      const width = Math.min(280, document.documentElement.clientWidth - margin * 2);
      const left = Math.max(margin, rect.right - width);
      const below = window.innerHeight - rect.bottom - margin * 2;
      const above = rect.top - margin * 2;
      const openAbove = below < 160 && above > below;
      Object.assign(popup.style, {
        width: `${width}px`,
        left: `${left}px`,
        top: openAbove ? "auto" : `${rect.bottom + 4}px`,
        bottom: openAbove ? `${window.innerHeight - rect.top + 4}px` : "auto",
        maxHeight: `${Math.min(360, Math.max(0, openAbove ? above : below))}px`
      });
    }

    const reposition = () => { if (popup.matches(":popover-open")) placeMenu(); };
    popup.addEventListener("beforetoggle", placeMenu);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      popup.removeEventListener("beforetoggle", placeMenu);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, []);

  function exportWord(templateId: string) {
    setFailure("");
    setDownload("");
    start(async () => {
      const result = await renderContractTemplate(contractId, templateId);
      if (!result.ok) {
        setFailure(result.error);
        return;
      }
      const href = `/api/files/${encodeURIComponent(result.id)}?download=1`;
      setDownload(href);
      router.refresh();
      window.location.assign(href);
    });
  }

  return (
    <div className="admin-account-action-menu-wrap">
      <button className="admin-account-action-button" type="button" ref={trigger} popoverTarget={menuId}>
        <FormTemplate size={16} weight="duotone" aria-hidden="true" />
        Biểu mẫu
        <CaretDown size={13} aria-hidden="true" />
      </button>
      <div className="admin-account-action-menu contract-template-menu" id={menuId} ref={menu} popover="auto" aria-label="Biểu mẫu hợp đồng">
        {error ? <p className="contract-template-menu-message" role="alert">{error}</p> :
          templates.length ? templates.map((template) => (
            <button key={template.id} type="button" onClick={() => exportWord(template.id)} disabled={pending}
              aria-label={`Xuất Word theo mẫu ${template.name}`}>
              <FormTemplate size={16} aria-hidden="true" />
              <span>{template.name}</span>
            </button>
          )) : <p className="contract-template-menu-message">Chưa có mẫu phù hợp.</p>}
        {pending ? <p className="contract-template-menu-message" role="status">Đang tạo tệp Word…</p> : null}
        {failure ? <p className="contract-template-menu-message" role="alert">{failure}</p> : null}
        {download ? <a href={download}><span>Tải tệp Word</span></a> : null}
        <span className="admin-account-action-menu-separator" aria-hidden="true" />
        <a href="/apps/personnel-contract-contract/templates">Cài đặt biểu mẫu</a>
      </div>
    </div>
  );
}

export function ContractDetailActions({ accountKey, initialAction, contract, options, templates, templateError }: {
  accountKey:string; initialAction?: string;
  contract: ContractDetail; options: ContractFormOptions; templates: ContractTemplate[]; templateError?: string;
}) {
  const open = contract.permissions.canManage && contract.storedStatus === "active";
  const [dialog, setDialog] = useState<"terminate" | "appendix" | null>(
    open && (initialAction === "terminate" || initialAction === "appendix") ? initialAction : null
  );
  const actions = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const url = new URL(window.location.href);
    const action = url.searchParams.get("action");
    if(!action || !contract.permissions.canManage) return;
    url.searchParams.delete("action");
    window.history.replaceState(window.history.state,"",url);
    if(action==="template") actions.current?.querySelector<HTMLButtonElement>("button[popovertarget]")?.click();
  },[contract.permissions.canManage]);
  const {groups}=useLayout(accountKey,"detail");
  const [editing,setEditing]=useState<"detail"|null>(null);
  const [deleting,setDeleting]=useState(false);
  const more=useRef<HTMLDetailsElement>(null);
  const manage=contract.permissions.canManage;
  const button="admin-account-action-button";
  const items:Record<string,ReactNode>={
   sign:manage&&<button type="button" className={button} disabled title="Chưa kết nối nhà cung cấp ký số"><Certificate size={16}/>Ký số</button>,
   terminate:open&&<button type="button" className={button} onClick={()=>setDialog("terminate")}><ArchiveRestore size={16}/>Thanh lý</button>,
   create:open&&<a className={button} href={"/apps/personnel-contract-contract/add?renewFrom="+contract.id}><Plus size={16}/>Tạo mới</a>,
   appendix:open&&<button type="button" className={button} onClick={()=>setDialog("appendix")}><LinkSimple size={16}/>Phụ lục</button>,
   template:manage&&<ContractTemplateMenu key={contract.id} contractId={contract.id} templates={templates} error={templateError}/>,
   file:manage&&<a className={button} href="#contract-files-title"><Paperclip size={16}/>Thêm tài liệu</a>,
   edit:open&&<a className={button} href={"/apps/personnel-contract-contract/add?edit="+contract.id}><PencilSimple size={16}/>Sửa</a>,
   remove:open&&<button className={button} type="button" disabled={!contract.updatedAt} onClick={()=>setDeleting(true)}><Trash size={16}/>Xóa</button>,
   copy:open&&<a className={button} href={"/apps/personnel-contract-contract/add?copy="+contract.id}>Nhân bản</a>,
   history:<button type="button" className={button} onClick={()=>window.dispatchEvent(new CustomEvent("contract-history",{detail:contract.id}))}>Lịch sử hoạt động</button>,
   layout:<button className={button} type="button" onClick={()=>window.dispatchEvent(new CustomEvent("contract-layout-edit",{detail:contract.id}))}>Sắp xếp bố cục</button>
  };
  const visible=groups.map(g=>g.filter(id=>items[id]));
  const inline=visible.flat().slice(0,5);
  const rest=visible.map(g=>g.filter(id=>!inline.includes(id))).filter(g=>g.length);
  const render=(id:string)=><Fragment key={id}>{items[id]}</Fragment>;
  return (
    <div ref={actions} className="admin-group-detail-actions personnel-contract-detail-actions" aria-label="Tác vụ hợp đồng">
      {inline.map(render)}
      {manage&&<details ref={more} className={css.more}>
        <summary aria-label="Thao tác khác"><CaretDown size={15}/></summary>
        <div className={css.menu} onClick={e=>{if(more.current && !(e.target as Element).closest("[popovertarget]"))more.current.open=false}}>
          {rest.map((g,i)=><Fragment key={i}>{g.map(render)}<hr/></Fragment>)}
          <button type="button" onClick={()=>setEditing("detail")}>Tùy chỉnh</button>
        </div>
      </details>}
      {editing&&<LayoutEditor area={editing} account={accountKey} close={()=>setEditing(null)}/>}
      {deleting&&open&&<ConfirmContractDelete row={contract} close={()=>setDeleting(false)}/>}
      {dialog === "terminate" ? <TerminateDialog contract={contract} onClose={() => setDialog(null)} /> : null}
      {dialog === "appendix" ? <AppendixDialog contract={contract} options={options} onClose={() => setDialog(null)} /> : null}
    </div>
  );
}

function formatSize(size: number) {
  return size >= 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;
}

export function ContractFilesPanel({ contract, appendix = false }: { contract: ContractDetail; appendix?: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const canManage = contract.permissions.canManage;
  return (
    <section className="admin-account-detail-panel personnel-contract-detail-panel contract-files-panel" aria-labelledby="contract-files-title">
      <header className="admin-account-detail-panel-header">
        <h2 id="contract-files-title">Đính kèm</h2>
        {canManage ? (
          <label className="contract-upload-button">
            <Paperclip size={15} weight="duotone" aria-hidden="true" />
            {busy ? "Đang tải lên..." : "Tải bản scan"}
            <input
              type="file"
              accept="application/pdf,image/*"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                const body = new FormData();
                body.append("file", file);
                setError(null);
                start(async () => {
                  const result = await uploadContractScanAction(contract.id, body, appendix);
                  if (!result.ok) return setError(result.error);
                  router.refresh();
                });
              }}
            />
          </label>
        ) : null}
      </header>
      {error ? <p className="account-dialog-error contract-panel-message" role="alert">{error}</p> : null}
      {contract.files.length ? (
        <ul className="contract-file-list">
          {contract.files.map((file) => (
            <li key={file.id}>
              <a href={`/api/files/${encodeURIComponent(file.id)}`} target="_blank" rel="noreferrer">{file.fileName}</a>
              <small>{formatSize(file.size)}</small>
              {canManage ? (
                <button
                  className="contract-row-action"
                  type="button"
                  disabled={busy}
                  aria-label={`Xóa ${file.fileName}`}
                  onClick={() => {
                    if (!window.confirm(`Xóa tệp ${file.fileName}?`)) return;
                    start(async () => {
                      const result = await deleteContractScanAction(file.id);
                      if (!result.ok) return setError(result.error);
                      router.refresh();
                    });
                  }}
                >
                  <Trash size={15} weight="duotone" aria-hidden="true" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <div className="personnel-contract-detail-empty">Bạn không có file đính kèm nào</div>
      )}
    </section>
  );
}

const eventNames:Record<string,string>={
  "contract_appendix.create":"Tạo phụ lục hợp đồng", "contract_appendix.update":"Sửa phụ lục hợp đồng",
  "contract_appendix.terminate":"Thanh lý phụ lục hợp đồng", "contract_appendix.render":"Xuất biểu mẫu phụ lục",
  "contract_appendix.comment":"Thảo luận",
  "contract.create":"Tạo hợp đồng", "contract.update":"Sửa hợp đồng", "contract.renew":"Gia hạn hợp đồng",
  "contract.import":"Import hợp đồng","contract.terminate":"Thanh lý hợp đồng","contract.comment":"Thảo luận"
};

export function ContractDiscussion({id,comments=[],history=[],appendix=false}:Pick<ContractDetail,"id"|"comments"|"history"> & {appendix?:boolean}) {
  const [log,setLog]=useState(false);
  const panel=useRef<HTMLElement>(null);
  useEffect(()=>{
    const show=(event:Event)=>{if((event as CustomEvent).detail===id){setLog(true);panel.current?.scrollIntoView({block:"nearest"})}};
    window.addEventListener("contract-history",show);
    return ()=>window.removeEventListener("contract-history",show);
  },[id]);
  const [text,setText]=useState("");
  const [error,setError]=useState("");
  const [pending,start]=useTransition();
  const router=useRouter();
  const rows=log ? history : comments;
  return <section ref={panel} className={css.discussion}>
    <header><button type="button" aria-pressed={!log} onClick={()=>setLog(false)}>Thảo luận</button>
      <button type="button" aria-pressed={log} onClick={()=>setLog(true)}>Lịch sử hoạt động</button></header>
    <div aria-live="polite">
      {!rows.length && <p>{log ? "Chưa có hoạt động" : "Không có thảo luận nào"}</p>}
      {rows.map(row=><article key={row.id}>
        <strong>{row.authorName}</strong> <time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleString("vi-VN",{timeZone:"Asia/Ho_Chi_Minh"})}</time>
        <div>{"body" in row ? row.body : eventNames[row.action] ?? "Cập nhật hợp đồng"}</div>
      </article>)}
    </div>
    {!log && <form onSubmit={event=>{
      event.preventDefault();
      if(!text.trim()||pending)return;
      setError("");
      start(async()=>{
        const result=await commentOnContract(id,text,appendix);
        if(!result.ok) return setError(result.error);
        setText("");router.refresh();
      });
    }}>
      <textarea rows={1} aria-label="Nội dung thảo luận" placeholder="Viết thảo luận..." maxLength={4000}
        value={text} disabled={pending} onChange={e=>setText(e.target.value)}
        onKeyDown={event=>{
          if(event.key==="Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if(text.trim()) event.currentTarget.form?.requestSubmit();
          }
        }}/>
      <button type="submit" aria-label="Gửi" title="Gửi" disabled={pending||!text.trim()}><PaperPlaneTilt size={18} aria-hidden="true"/></button>
    </form>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
