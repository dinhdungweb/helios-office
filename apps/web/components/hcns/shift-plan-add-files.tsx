"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FormCheckbox } from "@/components/ui/form-controls";
import { ModalDialog } from "@/components/ui/primitives";
import type { AssignmentFile } from "@/lib/assignment-plan";
import { addAssignmentFilesAction, assignmentFilesAction, uploadAssignmentFileAction } from "@/lib/assignment-plan-actions";
import styles from "./shift-assignment-form.module.css";

// AT-58 theo Trial: "Thêm tài liệu" of the right-click menu. With `files` it uploads them at once
// ("Tải lên trực tiếp"); without, it offers the account's own library ("Chọn từ drive khác").
export function ShiftPlanAddFiles({ plan, files, onDone }: { plan: { id: string; title: string }; files?: File[]; onDone: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const started = useRef(false);
  const [library, setLibrary] = useState<AssignmentFile[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(Boolean(files));
  const [error, setError] = useState("");
  const shown = library?.filter(({ fileName }) => fileName.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi"))) ?? [];

  const attach = async (ids: string[]) => {
    const result = await addAssignmentFilesAction(plan.id, ids);
    if (!result.ok) throw new Error(result.error);
    router.refresh();
    onDone();
  };
  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try { await work(); } catch (cause) { setError(cause instanceof Error ? cause.message : "Chưa thêm được tài liệu."); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    dialog.current?.showModal();
    // Strict Mode mounts twice in development; the upload must run once.
    if (started.current) return;
    started.current = true;
    if (!files) {
      void assignmentFilesAction().then((result) => { if (result.ok) setLibrary(result.files); else setError(result.error); })
        .catch(() => setError("Không tải được thư viện."));
      return;
    }
    void run(async () => {
      if (files.length > 20) throw new Error("Tối đa 20 tệp đính kèm.");
      const ids: string[] = [];
      for (const file of files) {
        const data = new FormData();
        data.set("file", file);
        const result = await uploadAssignmentFileAction(data);
        if (!result.ok) throw new Error(`${file.name}: ${result.error}`);
        ids.push(result.file.id);
      }
      await attach(ids);
    });
    // The dialog is mounted for one request only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const close = () => { if (!busy) onDone(); };
  return <ModalDialog ref={dialog} title={files ? "Tải lên trực tiếp" : "Chọn từ drive khác"} className={styles.library} onCloseRequest={close}
    onCancel={(event) => { event.preventDefault(); close(); }}>
    <div>
      <p>{plan.title}</p>
      {files ? <p role="status">{busy ? `Đang tải lên ${files.length} tệp…` : ""}</p> : <>
        <input type="search" className="form-input" placeholder="Tìm tệp" aria-label="Tìm tệp" value={query} onChange={(event) => setQuery(event.target.value)} />
        {!library && !error && <p role="status">Đang tải…</p>}
        {library && !shown.length && <p>{library.length ? "Không tìm thấy tệp." : "Chưa có tệp phân ca trong thư viện của bạn."}</p>}
        {shown.map((file) => <div key={file.id}><FormCheckbox label={`${file.fileName} (${Math.ceil(file.size / 1024)} KB)`} checked={picked.includes(file.id)}
          onChange={(event) => setPicked((ids) => event.target.checked ? [...ids, file.id] : ids.filter((id) => id !== file.id))} /></div>)}
      </>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
    </div>
    <footer>
      {!files && <button type="button" className="primary-button" disabled={busy || !picked.length || picked.length > 20} onClick={() => void run(() => attach(picked))}>CHỌN</button>}
      <button type="button" className="secondary-button" disabled={busy} onClick={close}>{files ? "ĐÓNG" : "HỦY BỎ"}</button>
    </footer>
  </ModalDialog>;
}
