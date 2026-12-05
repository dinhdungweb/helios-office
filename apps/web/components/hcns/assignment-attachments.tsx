"use client";
import { useEffect, useRef, useState } from "react";
import { ModalDialog } from "@/components/ui/primitives";
import { FormCheckbox } from "@/components/ui/form-controls";
import { CloudUpload, X } from "@/lib/icons";
import { assignmentFilesAction, uploadAssignmentFileAction } from "@/lib/assignment-plan-actions";
import type { AssignmentFile } from "@/lib/assignment-plan";
import styles from "./shift-assignment-form.module.css";
export function AssignmentAttachments({ files, onChange, disabled, onBusy }: { files: AssignmentFile[]; onChange: (files: AssignmentFile[]) => void; disabled: boolean; onBusy: (busy: boolean) => void }) {
  const input = useRef<HTMLInputElement>(null); const dialog = useRef<HTMLDialogElement>(null);
  const [busy,setBusy] = useState(false); const [error,setError] = useState(""); const [library,setLibrary] = useState<AssignmentFile[] | null>(null); const [picked,setPicked] = useState<string[]>([]); const [query,setQuery] = useState("");
  const matchingFiles = library?.filter(file => file.fileName.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi"))) ?? [];
  useEffect(() => { if(library) dialog.current?.showModal(); else dialog.current?.close(); }, [library]);
  const upload = async (selected: File[]) => {
    setError(""); setBusy(true); onBusy(true);
    const added: AssignmentFile[] = [];
    try { if (selected.length + files.length > 20) throw new Error("Tối đa 20 tệp đính kèm."); for (const file of selected) { const data = new FormData(); data.set("file",file); const result = await uploadAssignmentFileAction(data); if (!result.ok) throw new Error(result.error); added.push(result.file); } }
    catch(e) { setError(e instanceof Error ? e.message : "Không tải được tệp."); }
    finally { onChange([...files,...added]); setBusy(false); onBusy(false); if(input.current) input.current.value = ""; }
  };
  return <section className={styles.attachments} aria-label="Đính kèm"><span>Đính kèm</span><div className={styles.dropZone} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if(!disabled && !busy) void upload([...e.dataTransfer.files]); }}><CloudUpload size={34} /><div><p>Kéo thả file vào đây để tải lên hoặc</p><div className={styles.uploadActions}><button className="primary-button" type="button" onClick={() => input.current?.click()} disabled={disabled || busy}>CHỌN TỪ MÁY</button><button className="secondary-button" type="button" disabled={disabled || busy} onClick={async () => { setError(""); const result = await assignmentFilesAction(); if(result.ok) { setPicked(files.map(f => f.id)); setQuery(""); setLibrary(result.files); } else setError(result.error); }}>CHỌN TỪ CLOUD</button></div><small>{busy ? "Đang tải lên…" : "Tối đa 10 MB mỗi tệp"}</small></div></div><input ref={input} type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.webp" hidden onChange={e => void upload([...(e.target.files ?? [])])} />
    {files.map(file => <div className={styles.fileRow} key={file.id}><a href={`/api/files/${file.id}`} target="_blank" rel="noreferrer">{file.fileName}</a><small>{Math.ceil(file.size / 1024)} KB</small><button className="icon-button" type="button" aria-label={`Bỏ đính kèm ${file.fileName}`} disabled={disabled || busy} onClick={() => onChange(files.filter(f => f.id !== file.id))}><X size={14} /></button></div>)}
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    <ModalDialog ref={dialog} title="Chọn tệp từ Cloud" className={styles.library} onCloseRequest={() => setLibrary(null)} onCancel={() => setLibrary(null)}><div><input type="search" className="form-input" placeholder="Tìm tệp" aria-label="Tìm tệp từ Cloud" value={query} onChange={e => setQuery(e.target.value)} />{library?.length === 0 ? <p>Chưa có tệp phân ca trong thư viện của bạn.</p> : null}{library && library.length > 0 && matchingFiles.length === 0 ? <p>Không tìm thấy tệp.</p> : null}{matchingFiles.map(file => <div key={file.id}><FormCheckbox label={`${file.fileName} (${Math.ceil(file.size/1024)} KB)`} checked={picked.includes(file.id)} onChange={() => setPicked(picked.includes(file.id) ? picked.filter(id => id !== file.id) : [...picked,file.id])} /></div>)}</div><footer><button type="button" className="primary-button" disabled={picked.length > 20} onClick={() => { onChange([...files.filter(f => picked.includes(f.id)), ...(library ?? []).filter(f => picked.includes(f.id) && !files.some(v => v.id === f.id))]); setLibrary(null); }}>CHỌN</button><button className="secondary-button" type="button" onClick={() => setLibrary(null)}>HỦY BỎ</button></footer></ModalDialog>
  </section>;
}
