"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { MachineSelect } from "@/components/attendance/attendance-machine-select";
import { useImportFileNotice } from "@/components/attendance/import-file-notice";
import { FormCheckbox } from "@/components/ui/form-controls";
import { CaretDown, UploadSimple, X } from "@/lib/icons";
import { importAccountsAction } from "@/lib/account-access-actions";
import type { AccountImportResult as ImportResult, PermissionGroup } from "@/lib/account-access-api";
import { isStrongPassword, readAccountRows, type AccountImportField, type AccountImportMapping } from "@/lib/account-import-file";
import { excelColumn } from "@/lib/attendance-device-import-format";
import { defaultAccountGroupId } from "./account-provision-dialog";
import shared from "@/components/attendance/attendance-machines.module.css";
import table from "@/components/attendance/machine-import-results.module.css";
import css from "./account-import.module.css";

const list = "/admin/settings/accounts?tab=unprovisioned";
const fields: { value: AccountImportField; label: string }[] = [
  { value: "username", label: "Tên đăng nhập" }, { value: "employee", label: "Email hoặc mã nhân sự" }
];
const cells = Array.from({ length: 120 }, (_, index) => ({ value: excelColumn(index), label: excelColumn(index) }));
const partSize = 10;

export function AccountImport({ groups }: { groups: PermissionGroup[] }) {
  const router = useRouter();
  const missingFile = useImportFileNotice();
  const input = useRef<HTMLInputElement>(null);
  const assignable = groups.filter((group) => group.status === "active" && group.role === "user");
  const [file, setFile] = useState("");
  const [groupId, setGroupId] = useState(defaultAccountGroupId(assignable));
  const [randomPassword, setRandomPassword] = useState(true);
  const [sendEmail, setSendEmail] = useState(true);
  const [password, setPassword] = useState("");
  const [expanded, setExpanded] = useState(true);
  const [from, setFrom] = useState("2");
  const [to, setTo] = useState("");
  const [mapping, setMapping] = useState<AccountImportMapping[]>(fields.map(({ value }, index) => ({ field: value, column: excelColumn(index) })));
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; job?: string } | null>(null);
  const busy = progress !== null;

  const change = (index: number, next: Partial<AccountImportMapping>) =>
    setMapping(mapping.map((item, position) => position === index ? { ...item, ...next } : item));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setProgress("Đang đọc file…");
    let job: string | undefined;
    let done = 0;
    try {
      const selected = input.current?.files?.[0];
      if (!selected || !selected.name.toLowerCase().endsWith(".xlsx") || selected.size > 5 * 1024 * 1024) throw new Error("Chọn file .xlsx tối đa 5 MB.");
      if (!groupId) throw new Error("Chọn nhóm người dùng.");
      if (!randomPassword && !isStrongPassword(password)) throw new Error("Mật khẩu ít nhất 8 ký tự, có 3/4 loại: chữ thường, chữ hoa, số, ký tự đặc biệt.");
      const { Workbook } = await import("exceljs");
      const book = new Workbook();
      await book.xlsx.load(await selected.arrayBuffer()).catch(() => { throw new Error("Không đọc được file."); });
      if (!book.worksheets[0]) throw new Error("Không tìm thấy trang tính.");
      const rows = readAccountRows(book.worksheets[0], mapping, from, to);
      for (; done < rows.length; done += partSize) {
        setProgress(`Đang kích hoạt ${done}/${rows.length} người dùng…`);
        const result = await importAccountsAction({
          job, permissionGroupId: groupId, randomPassword, sendInviteEmail: sendEmail,
          password: randomPassword ? undefined : password, rows: rows.slice(done, done + partSize)
        });
        if (!result.ok) throw new Error(result.error);
        job = result.job;
      }
      router.push(`/admin/settings/accounts/import?job=${job}`);
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : "Không import được file.";
      // Accounts of the earlier parts exist already; say so instead of inviting a blind retry.
      setError(job ? { text: `Đã dừng sau ${done} dòng: ${text}`, job } : { text });
      setProgress(null);
    }
  }

  return <>
    <header className={shared.importHeading}><h1 className={css.title}>Kích hoạt người dùng</h1></header>
    <form className={shared.importPage} onSubmit={submit} aria-busy={busy}>
      {missingFile.notice}
      <div className={shared.importContent}>
        <p className={shared.importNote}>Kích hoạt nhiều người dùng từ file import lên.<br />Bạn chỉ nên sử dụng tính năng này khi cần kích hoạt nhiều người dùng với tên đăng nhập tùy chỉnh.</p>
        <div className={shared.importFields}>
          <label className={`${shared.importFile} ${css.file}`}>
            <span>Đính kèm file excel .xlsx</span>
            <UploadSimple size={18} aria-hidden="true" />
            <input ref={input} type="file" name="file" aria-label="Đính kèm file excel .xlsx" required disabled={busy} onInvalid={missingFile.onInvalid}
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => setFile(event.target.files?.[0]?.name ?? "")} />
          </label>
          {file ? <p className={css.chosen}><span>{file}</span>
            <button type="button" aria-label="Bỏ file đính kèm" disabled={busy} onClick={() => { if (input.current) input.current.value = ""; setFile(""); }}><X size={18} aria-hidden="true" /></button>
          </p> : null}
          <div className={`${shared.mappingRow} ${css.group}`}>
            <span className={shared.importFloating}>Nhóm người dùng <b>*</b></span>
            <MachineSelect searchable label="Nhóm người dùng" value={groupId} disabled={busy} onChange={setGroupId}
              options={assignable.map(({ id, name }) => ({ value: id, label: name }))} />
          </div>
          <fieldset className={css.options} disabled={busy}>
            <legend>Tùy chọn</legend>
            <FormCheckbox label="Tự động sinh mật khẩu" checked={randomPassword} onChange={(event) => { setRandomPassword(event.target.checked); setPassword(""); }} />
            <FormCheckbox label="Gửi email thông tin cho người dùng" checked={sendEmail} onChange={(event) => setSendEmail(event.target.checked)} />
          </fieldset>
          <div className={`${shared.importRange} ${css.password}`}>
            <label>
              <span className={password ? shared.importFloating : shared.importEmptyLabel}>Mật khẩu <b>*</b></span>
              <input type="password" aria-label="Mật khẩu" autoComplete="new-password" maxLength={128} placeholder="Ít nhất 8 ký tự, có 3/4 loại: chữ thường, chữ hoa, số, ký tự đặc biệt"
                value={password} disabled={busy || randomPassword} required={!randomPassword} onChange={(event) => setPassword(event.target.value)} />
            </label>
          </div>
          <button type="button" className={shared.importDisclosure} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <CaretDown size={15} aria-hidden="true" style={{ transform: expanded ? undefined : "rotate(-90deg)" }} />Thông tin hàng, cột
          </button>
          {expanded ? <>
            <div className={shared.importRange}>
              <label><span className={shared.importFloating}>Từ hàng</span>
                <input aria-label="Từ hàng" placeholder="đầu tiên" type="number" min={1} max={1048576} required value={from} disabled={busy} onChange={(event) => setFrom(event.target.value)} /></label>
              <label><span className={to ? shared.importFloating : shared.importEmptyLabel}>Đến hàng</span>
                <input aria-label="Đến hàng" placeholder="cuối cùng" type="number" min={Number(from) || 1} max={1048576} value={to} disabled={busy} onChange={(event) => setTo(event.target.value)} /></label>
            </div>
            <div className={shared.mappingLabels}><span>Trường <b>*</b></span><span>Cột <b>*</b></span></div>
            <div className={shared.mappingRows}>
              {mapping.map((item, index) => <div className={shared.mappingRow} key={index}>
                <MachineSelect searchable placeholder="Trường" label={`Trường ${index + 1}`} value={item.field} disabled={busy}
                  onChange={(value) => change(index, { field: value as AccountImportMapping["field"] })} options={fields} />
                <MachineSelect searchable placeholder="Cột" label={`Cột ${index + 1}`} value={item.column} disabled={busy}
                  onChange={(value) => change(index, { column: value })} options={cells} />
              </div>)}
            </div>
          </> : null}
        </div>
        {progress ? <p role="status">{progress}</p> : null}
        {error ? <p className={css.error} role="alert">{error.text} {error.job ? <Link href={`/admin/settings/accounts/import?job=${error.job}`}>Xem kết quả</Link> : null}</p> : null}
      </div>
      <footer className={shared.importFooter}>
        <button className="primary-button" type="submit" disabled={busy}>{busy ? "ĐANG CẬP NHẬT…" : "CẬP NHẬT"}</button>
        <Link className="secondary-button" href={list}>HỦY BỎ</Link>
      </footer>
    </form>
  </>;
}

const stamp = (value: string) => {
  const date = new Date(value);
  const zone = { timeZone: "Asia/Ho_Chi_Minh" };
  return `${date.toLocaleTimeString("en-GB", zone)} ${date.toLocaleDateString("en-GB", zone)}`;
};

export function AccountImportResult({ result }: { result: ImportResult }) {
  const minutes = Number(((Date.parse(result.ended) - Date.parse(result.started)) / 60000).toFixed(2));
  return <section className={shared.board}>
    <header className={shared.importHeading}><h1 className={css.title}>Kích hoạt người dùng</h1></header>
    <div className={shared.tableArea}><div className={shared.tableShell} tabIndex={0} aria-label="Kết quả kích hoạt, có thể cuộn ngang">
      <table className={`${table.grid} ${table.autoDetail} ${css.result}`}>
        <thead><tr><th scope="col">STT</th><th scope="col">Kết quả</th><th scope="col">Tên đăng nhập</th><th scope="col">Email hoặc mã nhân sự</th></tr></thead>
        <tbody>{result.rows.map((row, index) => <tr key={index}>
          <td>{index + 1}</td>
          <td>{row.errors.length ? <RowErrors row={index + 1} errors={row.errors} /> : <span className={table.importOk}>TẠO MỚI</span>}</td>
          <td>{row.username || "--"}</td><td>{row.employee || "--"}</td>
        </tr>)}</tbody>
        <tfoot><tr><td colSpan={4}>Người thực hiện:<br />{result.name}<br />| Bắt đầu: {stamp(result.started)} | Kết thúc: {stamp(result.ended)} | Thời lượng: {minutes} phút | Thành công: {result.success}/{result.total} bản ghi</td></tr></tfoot>
      </table>
    </div></div>
  </section>;
}

// The list opens over the table, which scrolls and would cut it off.
export function RowErrors({ row, errors }: { row: number; errors: string[] }) {
  const id = `import-errors-${row}`;
  const place = (button: HTMLButtonElement) => {
    const tip = document.getElementById(id);
    if (!tip) return;
    const anchor = button.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(anchor.left, window.innerWidth - 328))}px`;
    tip.style.top = `${anchor.bottom + 4}px`;
  };
  return <>
    <button type="button" className={`${table.importFail} ${css.fail}`} popoverTarget={id} aria-label={`Lỗi dòng ${row}, xem chi tiết`} onClick={(event) => place(event.currentTarget)}>LỖI ({errors.length})</button>
    <span id={id} popover="auto" className={css.errors}>{errors.map((text) => <span key={text}>+ {text}</span>)}</span>
  </>;
}
