"use client";
import { useImportFileNotice } from "@/components/attendance/import-file-notice";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, UploadSimple, X } from "@/lib/icons";
import { MachineSelect } from "./attendance-machine-select";
import { excelColumn } from "@/lib/attendance-device-import-format";
import {
  LEAVE_IMPORT_FIELDS,
  type LeaveColumnMapping,
  type LeaveImportHistory,
} from "@/lib/leave-report-format";
import { leaveImportDecision } from "@/lib/leave-import-decision";
import { startLeaveImportAction } from "@/lib/leave-report-import-action";
import {
  commitImportAction,
  getImportAction,
  type ImportJobView,
} from "@/lib/import-export-actions";
import styles from "./leave-reports.module.css";
import results from "./machine-import-results.module.css";
export function LeaveReportImport() {
  const missingFile = useImportFileNotice();
  const router = useRouter();
  const [mapping, setMapping] = useState<LeaveColumnMapping[]>([
    { field: "code", column: "A" },
    { field: "annual", column: "E" },
    { field: "date", column: "F" },
  ]);
  const [from, setFrom] = useState("2"),
    [to, setTo] = useState("2"),
    [file, setFile] = useState(""),
    [error, setError] = useState(""),
    [issues, setIssues] = useState<ImportJobView["errors"]>([]),
    [busy, setBusy] = useState(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const poll = async (id: string, status: ImportJobView["status"]) => {
    for (let i = 0; i < 120 && active.current; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      const result = await getImportAction(id);
      if (!result.ok) throw new Error(result.error);
      if (result.data.status !== status) return result.data;
    }
    throw new Error("Xử lý lâu hơn dự kiến. Kiểm tra lại lịch sử import sau.");
  };
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setIssues([]);
    try {
      const start = await startLeaveImportAction(
        new FormData(e.currentTarget),
        mapping,
        Number(from),
        to ? Number(to) : undefined,
      );
      if (!start.ok) throw new Error(start.error);
      const checked = await poll(start.data.id, "validating");
      const decision = leaveImportDecision(checked);
      if (decision === "stop") {
        setIssues(checked.errors);
        throw new Error(checked.error ?? "File có dữ liệu chưa hợp lệ.");
      }
      if (decision !== "detail") {
        const saved = await commitImportAction(checked.id, decision === "commit-valid");
        if (!saved.ok) throw new Error(saved.error);
        const result = await poll(checked.id, "committing");
        if (result.status !== "committed")
          throw new Error(result.error ?? "Không cập nhật được phép.");
      }
      if (active.current)
        router.push(`/user/attendance/leave-balances/import-histories?job=${encodeURIComponent(checked.id)}`);
    } catch (e) {
      if (active.current)
        setError(e instanceof Error ? e.message : "Không import được phép.");
    } finally {
      if (active.current) setBusy(false);
    }
  };
  const change = (i: number, key: keyof LeaveColumnMapping, value: string) =>
    setMapping((prev) =>
      prev.map((m, n) => (i === n ? { ...m, [key]: value } : m)),
    );
  return (
    <main className={styles.importShell}>
      <header className={styles.importHeading}>
        <span>Import bảng tổng hợp phép</span>
        <span>
          <UploadSimple size={15} />
          Import
        </span>
      </header>
      <form className={styles.importForm} onSubmit={submit}>
      {missingFile.notice}

        <div className={styles.importContent}>
          <p>
            Chú ý: Chọn các trường dữ liệu tương ứng từ file excel bạn có để
            thực hiện import hàng loạt
          </p>
          <div className={styles.importFields}>
            <div className={styles.importRange}>
              <label>
                <span>Từ hàng</span>
                <input
                  type="number"
                  aria-label="Từ hàng"
                  min={2}
                  max={1048576}
                  value={from}
                  required
                  disabled={busy}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label>
                <span>Đến hàng</span>
                <input
                  aria-label="Đến hàng"
                  type="number"
                  min={Number(from) || 2}
                  max={1048576}
                  value={to}
                  disabled={busy}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
            </div>
            <div className={styles.importLabels}>
              <span>
                Trường <b>*</b>
              </span>
              <span>
                Cột <b>*</b>
              </span>
            </div>
            {mapping.map((m, i) => (
              <div className={styles.importMapping} key={i}>
                <MachineSelect searchable
                  placeholder="Trường dữ liệu" label={`Trường ${i + 1}`}
                  value={m.field}
                  options={LEAVE_IMPORT_FIELDS.filter(
                    (f) =>
                      m.field === f.value ||
                      !mapping.some((x) => x.field === f.value),
                  )}
                  disabled={busy}
                  onChange={(v) => change(i, "field", v)}
                />
                <MachineSelect searchable
                  placeholder="Cột" label={`Cột ${i + 1}`}
                  value={m.column}
                  options={Array.from({ length: 120 }, (_, n) => ({
                    value: excelColumn(n),
                    label: excelColumn(n),
                  }))}
                  disabled={busy}
                  onChange={(v) => change(i, "column", v)}
                />
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Xóa ánh xạ ${i + 1}`}
                  onClick={() =>
                    setMapping((prev) => prev.filter((_, n) => n !== i))
                  }
                  disabled={busy}
                >
                  <X size={19} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className={styles.addRow}
              aria-label="Thêm trường import"
              disabled={busy || mapping.length >= 7}
              onClick={() =>
                setMapping((prev) => [
                  ...prev,
                  { field: "", column: "" },
                ])
              }
            >
              <Plus size={16} />
            </button>
            <label className={styles.importFile}>
              <span>{file || "Đính kèm file excel .xlsx"}</span>
              <UploadSimple size={18} />
              <input
                type="file" onInvalid={missingFile.onInvalid}
                name="file"
                aria-label="Đính kèm file excel .xlsx"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                required
                disabled={busy}
                onChange={(e) => setFile(e.target.files?.[0]?.name ?? "")}
              />
            </label>
          </div>
          {busy ? <p role="status">Đang cập nhật...</p> : null}
          {error ? (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          ) : null}
          {issues.length ? (
            <ul className={styles.error}>
              {issues.map((issue, i) => (
                <li key={i}>
                  Hàng {issue.row}: {issue.message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <footer className={styles.importFooter}>
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? "ĐANG CẬP NHẬT..." : "CẬP NHẬT"}
          </button>
          <Link
            href="/user/attendance/leave-balances"
            className="secondary-button"
            aria-disabled={busy}
            onClick={(e) => {
              if (busy) e.preventDefault();
            }}
          >
            HỦY BỎ
          </Link>
        </footer>
      </form>
    </main>
  );
}
const date = (v: string) => {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit",
    day: "2-digit", month: "2-digit", year: "numeric", hour12: false,
  }).formatToParts(new Date(v));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(p => p.type === type)?.value ?? "";
  return `${part("hour")}:${part("minute")} ${part("day")}/${part("month")}/${part("year")}`;
};
export function LeaveReportImportHistories({
  items,
}: {
  items: LeaveImportHistory[];
}) {
  const router = useRouter();
  return (
    <main className={styles.importShell}>
      <header className={styles.importHeading}>
        <span>Lịch sử import Bảng tổng hợp phép</span>
        <Link href="/user/attendance/leave-balances/import">
          <UploadSimple size={15} />
          Import
        </Link>
      </header>
      <div className={styles.historyShell}>
        <table className={styles.history}>
          <thead>
            <tr>
              {[
                "Bắt đầu",
                "Cập nhật",
                "Thành công",
                "Trạng thái",
                "Tiến độ",
                "Thực hiện",
              ].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((job) => (
              <tr key={job.id} onClick={()=>router.push(`/user/attendance/leave-balances/import-histories?job=${job.id}`)}>
                <td><Link onClick={e=>e.stopPropagation()} href={`/user/attendance/leave-balances/import-histories?job=${job.id}`}>{date(job.createdAt)}</Link></td>
                <td>{date(job.updatedAt)}</td>
                <td>
                  {job.status === "committed" ? job.validRows : 0}/
                  {job.totalRows}
                </td>
                <td>
                  {(
                    {
                      validating: "Đang kiểm tra",
                      validated: "Đã kiểm tra",
                      invalid: "Dữ liệu lỗi",
                      committing: "Đang cập nhật",
                      committed: "Kết thúc",
                      failed: "Thất bại",
                    } as Record<string, string>
                  )[job.status] ?? job.status}
                </td>
                <td>
                  {["committed", "failed", "invalid"].includes(job.status)
                    ? "100%"
                    : "--"}
                </td>
                <td>{job.createdBy.displayName}</td>
              </tr>
            ))}
            {!items.length ? (
              <tr>
                <td colSpan={6}>Chưa có lịch sử import.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </main>
  );
}

export type LeaveImportDetail = Omit<LeaveImportHistory,"result"> & {
  fields:{key:string;label:string}[];
  issues:string[];
  rows:{row:number;cells:string[];issues:string[]}[];
};
const precise = (raw:string) => new Intl.DateTimeFormat("en-GB",{
  timeZone:"Asia/Ho_Chi_Minh",hour:"2-digit",minute:"2-digit",second:"2-digit"
}).format(new Date(raw))+" "+date(raw).split(" ")[1];

export function LeaveImportDetailView({data}:{data:LeaveImportDetail}) {
  const [open,toggle]=useState<number|null>(null);
  const committed=data.status==="committed";
  return <main className={styles.importShell}>
    <header className={styles.importHeading}>
      <span>Chi tiết import Bảng tổng hợp phép</span>
      <Link href="/user/attendance/leave-balances/import"><UploadSimple size={15}/> Import</Link>
    </header>
    {data.issues.map((message,i)=><p role="alert" key={i}>{message}</p>)}
    <div className={styles.historyShell}>
      <table className={`${results.grid} ${results.leaveDetail}`}>
        <thead><tr><th>STT</th><th>Kết quả</th>{data.fields.map(f=><th key={f.key}>{f.label}</th>)}</tr></thead>
        <tbody>{data.rows.map((entry,i)=><tr key={entry.row}>
          <td>{i+1}</td>
          <td>{entry.issues.length ? <>
            <button type="button" className={`${results.failed} ${results.importFail}`} aria-expanded={open===entry.row} onClick={()=>toggle(open===entry.row?null:entry.row)}>LỖI ({entry.issues.length})</button>
            {open===entry.row && <div className={results.rowIssues}>{entry.issues.map((s,k)=><p key={k}>{s}</p>)}</div>}
          </> : committed ? <span className={results.importOk}>THAY ĐỔI</span> : "Chưa ghi"}</td>
          {entry.cells.map((value,j)=><td title={value} key={data.fields[j].key}>{value}</td>)}
        </tr>)}</tbody>
        <tfoot><tr><td colSpan={data.fields.length+2}>Người thực hiện: {data.createdBy.displayName} | Bắt đầu: {precise(data.createdAt)} | Kết thúc: {precise(data.updatedAt)} | Thời lượng: {Number(((Date.parse(data.updatedAt)-Date.parse(data.createdAt))/60000).toFixed(2))} phút | Thành công: {committed?data.validRows:0}/{data.totalRows} bản ghi</td></tr></tfoot>
      </table>
    </div>
  </main>
}
