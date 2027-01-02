"use client";

import {useLayout,LayoutEditor,ConfirmContractDelete} from "./contract-preferences";
import { Fragment, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import { RecordDiscussion } from "@/components/discussion/record-discussion";
import { formatDateTime } from "@/lib/request-format";
import { useRouter } from "next/navigation";
import { FormDatePicker, FormSelect } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import css from "./contracts.module.css";
import { commentOnContract, deleteContractScanAction, readContractDiscussion, terminateContractAction, uploadContractScanAction } from "@/lib/contract-actions";
import { AppendixTemplates } from "./appendix-templates";
import type { ContractTemplate } from "@/lib/contract-templates-api";
import type { ContractFormOptions } from "@/lib/contract-form-options";
import { TERMINATION_REASON_LABEL, type ContractDetail, type TerminationReason } from "@/lib/contracts";

import { ArchiveRestore, CaretDown, Certificate, CloudUpload, LinkSimple, PencilSimple, Paperclip, Plus, Trash } from "@/lib/icons";
import { ContractFileMenu, ContractScanPanel } from "./contract-scans";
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
    if(!action || (action!=="template"&&!contract.permissions.canManage)) return;
    url.searchParams.delete("action");
    window.history.replaceState(window.history.state,"",url);
    if(action==="template") actions.current?.querySelector<HTMLButtonElement>("button[data-template-trigger]")?.click();
  },[contract.permissions.canManage]);
  const {groups}=useLayout(accountKey,"detail");
  const [editing,setEditing]=useState<"detail"|null>(null);
  const [deleting,setDeleting]=useState(false);
  const more=useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const menu = more.current;
    if (!menu) return;
    function outside(event: Event) {
      const target = event.target;
      if (menu?.open && target instanceof Element && !menu.contains(target) && !target.closest("[data-scan-menu]")) {
        menu.open = false;
      }
    }
    function escape(event: KeyboardEvent) {
      if (!menu?.open || event.key !== "Escape" || event.defaultPrevented) return;
      // Let the nested picker handle Escape first, keeping the preview open.
      event.preventDefault();
      if (menu.querySelector('[aria-expanded="true"]')) return;
      menu.open = false;
      menu.querySelector("summary")?.focus();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [contract.permissions.canManage]);
  const manage=contract.permissions.canManage;
  const button="admin-account-action-button";
  const items:Record<string,ReactNode>={
   sign:manage&&<button type="button" className={button} disabled title="Chưa kết nối nhà cung cấp ký số"><Certificate size={16}/>Ký số</button>,
   terminate:open&&<button type="button" className={button} onClick={()=>setDialog("terminate")}><ArchiveRestore size={16}/>Thanh lý</button>,
   create:open&&<a className={button} href={"/apps/personnel-contract-contract/add?renewFrom="+contract.id}><Plus size={16}/>Tạo mới</a>,
   appendix:open&&<button type="button" className={button} onClick={()=>setDialog("appendix")}><LinkSimple size={16}/>Phụ lục</button>,
   template:<AppendixTemplates key={contract.id} isContract manage={manage} canPay={contract.permissions.canViewSalary} item={{id:contract.id,code:contract.code??"HD"}} templates={templates} templateError={templateError}/>,
   file:manage&&<ContractFileMenu id={contract.id}/>,
   edit:open&&<a className={button} href={"/apps/personnel-contract-contract/add?edit="+contract.id}><PencilSimple size={16}/>Sửa</a>,
   remove:open&&<button className={button} type="button" disabled={!contract.updatedAt} onClick={()=>setDeleting(true)}><Trash size={16}/>Xóa</button>,
   copy:open&&<a className={button} href={"/apps/personnel-contract-contract/add?copy="+contract.id}>Nhân bản</a>,
   history:<button type="button" className={button} onClick={()=>window.dispatchEvent(new CustomEvent("contract-history",{detail:contract.id}))}>Lịch sử hoạt động</button>,
   layout:<button className={button} type="button" onClick={()=>window.dispatchEvent(new CustomEvent("contract-layout-edit",{detail:contract.id}))}>Sắp xếp bố cục</button>
  };
  // Trial keeps the read-only toolbar in a fixed order. Never attach write handlers or
  // upload inputs to its disabled actions, even if the user saved a manager layout.
  if (!manage) {
    const locked = (label: string, icon?: ReactNode, title?: string) => (
      <button type="button" className={button} disabled title={title}>{icon}{label}</button>
    );
    return (
      <div ref={actions} className={"admin-group-detail-actions personnel-contract-detail-actions " + css.readOnlyActions} aria-label="Tác vụ hợp đồng">
        {locked("Ký số", <Certificate size={16} />)}
        {locked("Thanh lý", <ArchiveRestore size={16} />)}
        {locked("Tạo mới", <Plus size={16} />, "Tạo mới hợp đồng")}
        {items.template}
        {locked("Tải lên", <CloudUpload size={16} />, "Thêm tài liệu")}
        <details ref={more} className={css.more}>
          <summary aria-label="Thao tác khác"><CaretDown size={15} /></summary>
          <div className={css.menu} onClick={() => { if (more.current) more.current.open = false; }}>
            {locked("Sửa", <PencilSimple size={16} />)}
            {locked("Nhân bản")}
            {items.history}
            <hr />
            {locked("Sắp xếp bố cục")}
            <hr />
            {locked("Tùy chỉnh")}
          </div>
        </details>
      </div>
    );
  }
  const visible=groups.map(g=>g.filter(id=>items[id]));
  const inline=visible.flat().slice(0,5);
  const rest=visible.map(g=>g.filter(id=>!inline.includes(id))).filter(g=>g.length);
  const render=(id:string)=><Fragment key={id}>{items[id]}</Fragment>;
  return (
    <div ref={actions} className="admin-group-detail-actions personnel-contract-detail-actions" aria-label="Tác vụ hợp đồng">
      {inline.map(render)}
      {manage&&<details ref={more} className={css.more}>
        <summary aria-label="Thao tác khác"><CaretDown size={15}/></summary>
        <div className={css.menu} onClick={e=>{if(more.current && !(e.target as Element).closest("[data-template-menu],[data-scan-menu]"))more.current.open=false}}>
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
  return appendix ? <AppendixFilesPanel contract={contract} /> : <ContractScanPanel contract={contract} />;
}

function AppendixFilesPanel({contract}: {contract: ContractDetail}) {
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
              accept="application/pdf,image/png,image/jpeg,image/webp"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                const body = new FormData();
                body.append("file", file);
                setError(null);
                start(async () => {
                  const result = await uploadContractScanAction(contract.id, body, true);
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
  "contract_appendix.comment.reply":"Trả lời bình luận", "contract.comment.reply":"Trả lời bình luận",
  "contract_appendix.comment.edit":"Sửa bình luận", "contract.comment.edit":"Sửa bình luận",
  "contract_appendix.comment.delete":"Xóa bình luận", "contract.comment.delete":"Xóa bình luận",
  "contract.create":"Tạo hợp đồng", "contract.update":"Sửa hợp đồng", "contract.renew":"Gia hạn hợp đồng",
  "contract.import":"Import hợp đồng","contract.terminate":"Thanh lý hợp đồng","contract.comment":"Thảo luận"
};

export function ContractDiscussion({
  id, code, employee, comments, history, appendix = false
}: Pick<ContractDetail, "id" | "code" | "employee" | "comments" | "history"> & { appendix?: boolean }) {
  const [tab, setTab] = useState("comments");
  type Activity = Awaited<ReturnType<typeof readContractDiscussion>>;
  const [snapshot, setSnapshot] = useState<{ source: typeof comments; activity: NonNullable<Activity> } | null>(null);
  const [failed, setFailed] = useState(false);
  const sequence = useRef(0);
  const current = snapshot && snapshot.source === comments ? snapshot.activity : { comments: comments ?? [], history: history ?? [] };
  function apply(request: number, activity: Activity) {
    if (request !== sequence.current) return;
    setFailed(!activity);
    if (activity) setSnapshot({ source: comments, activity });
  }
  function reload() {
    const request = ++sequence.current;
    void readContractDiscussion(id, appendix).then(result => apply(request, result)).catch(() => apply(request, null));
  }
  async function send(html?: string, files?: FormData, parentId?: string) {
    const result = await commentOnContract(id, "", appendix, html, files, parentId);
    if (result.ok) apply(++sequence.current, result.activity);
    return result;
  }
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const show = (event: Event) => {
      if ((event as CustomEvent).detail !== id) return;
      setTab("history");
      panel.current?.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("contract-history", show);
    return () => window.removeEventListener("contract-history", show);
  }, [id]);
  const messages = current.comments.map(({ authorName, createdAt, ...entry }) => ({
    ...entry, at: createdAt, author: { fullName: authorName }
  }));
  return (
    <Tabs.Root asChild value={tab} onValueChange={setTab}>
      <section ref={panel} className={css.discussion} aria-label="Thảo luận và lịch sử hoạt động">
        <Tabs.List className={css.discussionTabs} aria-label="Hoạt động">
          <Tabs.Trigger value="comments">Thảo luận</Tabs.Trigger>
          <Tabs.Trigger value="history">Lịch sử hoạt động</Tabs.Trigger>
        </Tabs.List>
        {failed && <p role="alert">Đã lưu thay đổi. Chưa tải được thảo luận mới.{" "}
          <button type="button" onClick={reload}>Tải lại</button>
        </p>}
        <Tabs.Content forceMount value="comments" className={css.discussionBody}>
          <RecordDiscussion key={id} channel={appendix ? "contract-appendices" : "contracts"}
            recordId={id} comments={messages} canComment logClassName={css.discussionLog} onSend={send} onChange={reload}
            keywords={{ [appendix ? "Mã phụ lục" : "Mã HĐ"]: code ?? "", "Tên nhân sự": employee.fullName }} />
        </Tabs.Content>
        <Tabs.Content value="history" className={css.discussionLog}>
          {!current.history.length && <p>Chưa có hoạt động</p>}
          {current.history.map(row => (
            <article key={row.id}>
              <strong>{row.authorName}</strong> <time dateTime={row.createdAt}>{formatDateTime(row.createdAt)}</time>
              <div>{eventNames[row.action] ?? "Cập nhật hợp đồng"}</div>
            </article>
          ))}
        </Tabs.Content>
      </section>
    </Tabs.Root>
  );
}
