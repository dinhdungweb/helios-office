"use client";
import {startImportAction} from "@/lib/import-upload";
// AT-40 Chấm công → Import (1Office): instructions, the template, one file, then the job is checked
// and written. The four kinds Trial lists share this page; ?type= picks one.
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { commitImportAction, downloadImportTemplateAction, getImportAction, type ImportJobView, type MappingField } from "@/lib/import-export-actions";
import {startAttendanceTemplateImport} from "@/lib/import-upload";
import { TIMESHEET_IMPORTS, type TimesheetImportType } from "./timesheet-imports";
import css from "./timesheet-workday-import.module.css";

// Spreadsheet columns the user may point a field at, as 1Office lists them.
const COLUMN_LETTERS = Array.from({ length: 52 }, (_, index) => (index < 26 ? String.fromCharCode(65 + index) : `A${String.fromCharCode(39 + index)}`));

export function TimesheetWorkdayImport({ month, type, fields = [],template:templateContext }: { month: string; type: TimesheetImportType; fields?: MappingField[];template?:{id:string;name:string;from:string;to:string} }) {
  const kind = TIMESHEET_IMPORTS[type];
  const required = fields.filter((field) => field.required);
  const [pairs, setPairs] = useState(() => (required.length ? required.map((field) => ({ field: field.key, column: "" })) : [{ field: "", column: "" }]));
  const [fromRow, setFromRow] = useState("2");
  const [toRow, setToRow] = useState("");
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<ImportJobView["errors"]>([]);
  const [done, setDone] = useState<Record<string, number> | null>(null);
  const active = useRef(true);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const back = templateContext?`/user/attendance/timesheet/boards?template=${templateContext.id}&month=${month}` as const:`/user/attendance/timesheet?month=${month}` as const;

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
      const options = kind.mapping
        ? { fromRow: Number(fromRow) || 0, toRow: toRow.trim() === "" ? null : Number(toRow), mapping: pairs.filter((pair) => pair.field && pair.column) }
        : undefined;
      const started = templateContext?await startAttendanceTemplateImport(type,new FormData(event.currentTarget),templateContext.id,month,options):await startImportAction(type, new FormData(event.currentTarget), options);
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
      {templateContext&&<p className={css.lead}>{templateContext.name}: {templateContext.from.split("-").reverse().join("/")} – {templateContext.to.split("-").reverse().join("/")}</p>}
      {kind.mapping ? <>
        <p className={css.lead}>Chú ý: Chọn các trường dữ liệu tương ứng từ file excel bạn có để thực hiện import hàng loạt</p>
        <div className={css.rows}>
          <label className={css.field}><span>Từ hàng</span><input type="number" min={1} value={fromRow} disabled={busy} onChange={(event) => setFromRow(event.target.value)} /></label>
          <label className={css.field}><span>Đến hàng</span><input type="number" min={1} value={toRow} disabled={busy} placeholder="Đến hết file" onChange={(event) => setToRow(event.target.value)} /></label>
        </div>
        {pairs.map((pair, index) => {
          const chosen = fields.find((field) => field.key === pair.field);
          return <div className={css.rows} key={index}>
            <label className={css.field}><span>Trường{chosen?.required ? " *" : ""}</span>
              <select value={pair.field} disabled={busy || chosen?.required} onChange={(event) => setPairs(pairs.map((item, at) => at === index ? { ...item, field: event.target.value } : item))}>
                <option value="">Trường dữ liệu</option>
                {fields.filter((field) => field.key === pair.field || !pairs.some((item) => item.field === field.key)).map((field) => <option key={field.key} value={field.key}>{field.label}{field.required ? " *" : ""}</option>)}
              </select>
            </label>
            <label className={css.field}><span>Cột{chosen?.required ? " *" : ""}</span>
              <select value={pair.column} disabled={busy} onChange={(event) => setPairs(pairs.map((item, at) => at === index ? { ...item, column: event.target.value } : item))}>
                <option value="">Cột</option>
                {COLUMN_LETTERS.map((letter) => <option key={letter} value={letter}>{letter}</option>)}
              </select>
            </label>
            {chosen?.required ? null : <button type="button" className={css.remove} title="Bỏ trường này" disabled={busy} onClick={() => setPairs(pairs.filter((_, at) => at !== index))}>✕</button>}
          </div>;
        })}
        <p><button type="button" className={css.add} disabled={busy || pairs.length >= fields.length} onClick={() => setPairs([...pairs, { field: "", column: "" }])}>+ Thêm trường</button></p>
      </> : <>
        <p className={css.lead}>Hệ thống sẽ bắt đầu import từ dòng thứ 3. Các cột import của file excel bao gồm:</p>
        {kind.columns.map((column) => <p key={column}>{column}</p>)}
        <p>Bạn có thể tải file mẫu <button type="button" className={css.link} onClick={template}>tại đây</button></p>
      </>}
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
