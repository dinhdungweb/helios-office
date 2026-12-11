"use client";
// AT-40 Chấm công → Import (1Office): instructions, the template, one file, then the job is checked
// and written. The four kinds Trial lists share this page; ?type= picks one.
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { commitImportAction, downloadImportTemplateAction, getImportAction, startImportAction, type ImportJobView } from "@/lib/import-export-actions";
import { TIMESHEET_IMPORTS, type TimesheetImportType } from "./timesheet-imports";
import css from "./timesheet-workday-import.module.css";

export function TimesheetWorkdayImport({ month, type }: { month: string; type: TimesheetImportType }) {
  const kind = TIMESHEET_IMPORTS[type];
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<ImportJobView["errors"]>([]);
  const [done, setDone] = useState<Record<string, number> | null>(null);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const back = `/user/attendance/timesheet?month=${month}` as const;

  const poll = async (id: string, status: ImportJobView["status"]) => {
    for (let i = 0; i < 180 && active.current; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      const result = await getImportAction(id);
      if (!result.ok) throw new Error(result.error);
      if (result.data.status !== status) return result.data;
    }
    throw new Error("Xử lý lâu hơn dự kiến. Mở lại bảng chấm công sau ít phút để xem kết quả.");
  };

  const template = async () => {
    setError("");
    const result = await downloadImportTemplateAction(type);
    if (!result.ok) { setError(result.error); return; }
    const bytes = Uint8Array.from(atob(result.data.base64), (char) => char.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = kind.file; anchor.click();
    URL.revokeObjectURL(url);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true); setError(""); setIssues([]); setDone(null);
    try {
      const started = await startImportAction(type, new FormData(event.currentTarget));
      if (!started.ok) throw new Error(started.error);
      const checked = started.data.status === "validating" ? await poll(started.data.id, "validating") : started.data;
      if (checked.status !== "validated") {
        setIssues(checked.errors);
        throw new Error(checked.error ?? "File có dữ liệu chưa hợp lệ, chưa có gì được ghi.");
      }
      const saved = await commitImportAction(checked.id, false);
      if (!saved.ok) throw new Error(saved.error);
      const result = saved.data.status === "committing" ? await poll(saved.data.id, "committing") : saved.data;
      if (result.status !== "committed") throw new Error(result.error ?? kind.failed);
      setDone(result.result ?? {});
      router.refresh();
    } catch (caught) {
      if (active.current) setError(caught instanceof Error ? caught.message : kind.failed);
    } finally {
      if (active.current) setBusy(false);
    }
  };

  return <form className={css.page} onSubmit={submit}>
    <div className={css.body}>
      <p className={css.lead}>Hệ thống sẽ bắt đầu import từ dòng thứ 3. Các cột import của file excel bao gồm:</p>
      {kind.columns.map((column) => <p key={column}>{column}</p>)}
      <p>Bạn có thể tải file mẫu <button type="button" className={css.link} onClick={template}>tại đây</button></p>
      <p className={css.lead}>Những lưu ý khi import:</p>
      {kind.notes.map((note, index) => <p key={index}>{index + 1}. {note}</p>)}
      <label className={css.file}><span>Đính kèm file excel .xlsx</span><input type="file" name="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required disabled={busy} /></label>
      {error ? <p className={css.error} role="alert">{error}</p> : null}
      {issues.length ? <ul className={css.issues}>{issues.slice(0, 50).map((issue, index) => <li key={index}>Dòng {issue.row}: {issue.message}</li>)}</ul> : null}
      {done ? <p className={css.done} role="status">{kind.done(done)}</p> : null}
    </div>
    <footer className={css.footer}>
      <button type="submit" className={css.submit} disabled={busy}>{busy ? "ĐANG XỬ LÝ..." : "CẬP NHẬT"}</button>
      <Link className={css.cancel} href={back}>HỦY BỎ</Link>
    </footer>
  </form>;
}
