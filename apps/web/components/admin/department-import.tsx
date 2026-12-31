"use client";

import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { MachineSelect } from "@/components/attendance/attendance-machine-select";
import { useImportFileNotice } from "@/components/attendance/import-file-notice";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { excelColumn } from "@/lib/attendance-device-import-format";
import { readDepartmentRows, requiredDepartmentField, type ColumnMapping } from "@/lib/department-import-file";
import { importDepartmentsAction, type DepartmentImportBatch } from "@/lib/department-tools-actions";
import { CaretDown, Export, Plus, UploadSimple, X } from "@/lib/icons";
import { RowErrors } from "./account-import";
import shared from "@/components/attendance/attendance-machines.module.css";
import table from "@/components/attendance/machine-import-results.module.css";
import file from "./account-import.module.css";
import css from "./department-tools.module.css";

const list = "/admin/settings/org-chart" as Route;
const importHref = "/admin/settings/org-chart/import";
const cells = Array.from({ length: 104 }, (_, index) => ({ value: excelColumn(index), label: excelColumn(index) }));
const autoFields = [{ value: "businessUnit", label: "Khối nghiệp vụ" }, { value: "departmentType", label: "Loại phòng ban" }];

async function saveSheet(name: string, rows: string[][]) {
  const { Workbook } = await import("exceljs");
  const book = new Workbook();
  const sheet = book.addWorksheet("Sheet1");
  // Text cells, so a value such as "=A1" from an imported file is never run as a formula.
  rows.forEach((row) => sheet.addRow(row));
  sheet.getRow(1).font = { bold: true };
  rows[0].forEach((_, index) => { sheet.getColumn(index + 1).width = 24; });
  const url = URL.createObjectURL(new Blob([await book.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DepartmentImport({ labels }: { labels: string[] }) {
  const router = useRouter();
  const missingFile = useImportFileNotice();
  const input = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState("");
  const [expanded, setExpanded] = useState(true);
  const [advanced, setAdvanced] = useState(true);
  const [from, setFrom] = useState("2");
  const [to, setTo] = useState("");
  // The columns of the sample file.
  const [mapping, setMapping] = useState<ColumnMapping[]>(labels.map((field, index) => ({ field, column: excelColumn(index) })));
  const [autoCreate, setAutoCreate] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const change = (index: number, next: Partial<ColumnMapping>) =>
    setMapping(mapping.map((item, position) => position === index ? { ...item, ...next } : item));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const selected = input.current?.files?.[0];
      if (!selected || !selected.name.toLowerCase().endsWith(".xlsx") || selected.size > 5 * 1024 * 1024) throw new Error("Chọn file .xlsx tối đa 5 MB.");
      const { Workbook } = await import("exceljs");
      const book = new Workbook();
      await book.xlsx.load(await selected.arrayBuffer()).catch(() => { throw new Error("Không đọc được file."); });
      if (!book.worksheets[0]) throw new Error("Không tìm thấy trang tính.");
      const result = await importDepartmentsAction({ ...readDepartmentRows(book.worksheets[0], labels, mapping, from, to), autoCreate });
      if (!result.ok) throw new Error(result.error);
      router.push(`${importHref}?job=${result.data.job}` as Route);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không import được file.");
      setBusy(false);
    }
  }

  return <>
    <header className={shared.importHeading}><h1 className={file.title}>Import phòng ban, chi nhánh</h1></header>
    <form className={shared.importPage} onSubmit={submit} aria-busy={busy}>
      {missingFile.notice}
      <div className={shared.importContent}>
        <p className={shared.importNote}>Chú ý: Chọn các trường dữ liệu tương ứng từ file excel bạn có để thực hiện import hàng loạt</p>
        <div className={shared.importFields}>
          <label className={shared.importFile}>
            <span>Đính kèm file excel .xlsx</span>
            <UploadSimple size={18} aria-hidden="true" />
            <input ref={input} type="file" aria-label="Đính kèm file excel .xlsx" required disabled={busy} onInvalid={missingFile.onInvalid}
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(event) => setChosen(event.target.files?.[0]?.name ?? "")} />
          </label>
          {chosen ? <p className={file.chosen}><span>{chosen}</span>
            <button type="button" aria-label="Bỏ file đính kèm" disabled={busy} onClick={() => { if (input.current) input.current.value = ""; setChosen(""); }}><X size={18} aria-hidden="true" /></button>
          </p> : null}
          <p className={shared.importTemplate}>Bạn có thể tải file mẫu <button type="button" onClick={() => void saveSheet("Import phòng ban, chi nhánh.xlsx", [labels]).catch(() => setError("Không tạo được file mẫu."))}>Tại đây</button></p>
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
            <div className={shared.mappingLabels}><span>Trường dữ liệu <b>*</b></span><span>Cột <b>*</b></span></div>
            <div className={shared.mappingRows}>
              {mapping.map((item, index) => <div key={index}>
                <div className={shared.mappingRow}>
                  <div className={item.field === requiredDepartmentField ? shared.requiredMapping : undefined}>
                    <MachineSelect searchable placeholder="Trường dữ liệu" label={`Trường dữ liệu ${index + 1}`} value={item.field} disabled={busy} onChange={(field) => change(index, { field })}
                      options={labels.filter((label) => label === item.field || !mapping.some(({ field }) => field === label)).map((label) => ({ value: label, label: label === requiredDepartmentField ? label + "*" : label }))} />
                  </div>
                  <MachineSelect searchable placeholder="Cột" label={`Cột ${index + 1}`} value={item.column} disabled={busy} onChange={(column) => change(index, { column })}
                    options={cells.filter(({ value }) => value === item.column || !mapping.some(({ column }) => column === value))} />
                  {mapping.length > 1 ? <button type="button" aria-label={`Xóa dòng trường dữ liệu ${index + 1}`} className={shared.removeMapping} disabled={busy}
                    onClick={() => setMapping(mapping.filter((_, position) => position !== index))}><X size={16} aria-hidden="true" /></button> : null}
                </div>
                {item.field === "Phòng ban cha" ? <p className={css.hint}>Sử dụng dấu || để phân cấp phòng ban. Ví dụ: <i>Công ty ABC||Chi nhánh Hà Nội||Phòng hành chính</i></p> : null}
              </div>)}
            </div>
            <button type="button" aria-label="Thêm trường dữ liệu" className={shared.addMapping} disabled={busy || mapping.length >= labels.length}
              onClick={() => setMapping([...mapping, { field: "", column: "" }])}><Plus size={16} aria-hidden="true" /></button>
          </> : null}
          <button type="button" className={shared.importDisclosure} style={{ marginTop: 32 }} aria-expanded={advanced} onClick={() => setAdvanced(!advanced)}>
            <CaretDown size={15} aria-hidden="true" style={{ transform: advanced ? undefined : "rotate(-90deg)" }} />Lựa chọn nâng cao
          </button>
          {advanced ? <AssignmentMultiSelect plainList label="Các trường tự động tạo mới" placeholder="Các trường tự động tạo mới" options={autoFields} value={autoCreate} disabled={busy} onChange={setAutoCreate} /> : null}
        </div>
        {error ? <p className={file.error} role="alert">{error}</p> : null}
      </div>
      <footer className={shared.importFooter}>
        <button className="primary-button" type="submit" disabled={busy}>{busy ? "ĐANG CẬP NHẬT…" : "CẬP NHẬT"}</button>
        <Link className="secondary-button" href={list}>HỦY BỎ</Link>
      </footer>
    </form>
  </>;
}

const zone = { timeZone: "Asia/Ho_Chi_Minh" };
const stamp = (value: string) => `${new Date(value).toLocaleTimeString("en-GB", zone)} ${new Date(value).toLocaleDateString("en-GB", zone)}`;
const importLink = <Link href={importHref as Route}><UploadSimple size={15} aria-hidden="true" />Import</Link>;

export function DepartmentImportResult({ batch, labels }: { batch: DepartmentImportBatch; labels: string[] }) {
  const rows = batch.rows ?? [];
  const columns = batch.fields.map((field) => labels[field]);
  const failed = rows.filter(({ error }) => error);
  const skippedRows = rows.filter(({ skipped }) => skipped?.length);
  const skippedCells = skippedRows.reduce((sum, { skipped }) => sum + skipped!.length, 0);
  const minutes = Number(((Date.parse(batch.finished) - Date.parse(batch.started)) / 60000).toFixed(1));
  return <section className={shared.board}>
    <header className={`${shared.importHeading} ${css.heading}`}><h1 className={file.title}>Chi tiết import Phòng ban, chi nhánh</h1>
      <div>{importLink}{failed.length ? <button type="button" onClick={() => void saveSheet("Import lỗi phòng ban, chi nhánh.xlsx", [[...columns, "Lỗi"], ...failed.map(({ cells: values, error }) => [...values, error!])])}><Export size={15} aria-hidden="true" />Export lỗi</button> : null}</div>
    </header>
    <div className={shared.toolbar}>Hiển thị {rows.length ? 1 : 0} - {rows.length} / {rows.length} bản ghi</div>
    <div className={shared.tableArea}><div className={shared.tableShell} tabIndex={0} aria-label="Kết quả import, có thể cuộn ngang">
      <table className={`${table.grid} ${css.result}`}>
        <thead><tr>{["STT", "Kết quả", "Không cập nhật", ...columns].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{rows.map((row, index) => <tr key={index}>
          <td>{index + 1}</td>
          <td>{row.error ? <RowErrors row={index + 1} errors={[row.error]} /> : <span className={table.importOk}>TẠO MỚI</span>}</td>
          <td>{row.skipped?.length ? <span className={css.count}>{row.skipped.length} cột</span> : "—"}</td>
          {row.cells.map((value, position) => <td key={position}>{row.skipped?.includes(batch.fields[position])
            ? <span className={css.unknown}>{value}<small>Không nhận diện được, để trống</small></span> : value || "--"}</td>)}
        </tr>)}</tbody>
        <tfoot><tr><td colSpan={columns.length + 3}>Người thực hiện:<br />{batch.actor ?? "--"}<br />| Bắt đầu: {stamp(batch.started)} | Kết thúc: {stamp(batch.finished)} | Thời lượng: {minutes} phút | Thành công: {batch.success}/{batch.total} bản ghi
          {skippedCells ? ` | Không cập nhật: ${skippedCells} ô ở ${skippedRows.length} dòng do không nhận diện được giá trị trong file` : null}</td></tr></tfoot>
      </table>
    </div></div>
  </section>;
}

export function DepartmentImportHistory({ batches }: { batches: DepartmentImportBatch[] }) {
  const link = (batch: DepartmentImportBatch, text: string) => <Link href={`${importHref}?job=${encodeURIComponent(batch.job)}` as Route}>{text}</Link>;
  return <section className={shared.board}>
    <header className={`${shared.importHeading} ${css.heading}`}><h1 className={file.title}>Lịch sử Import Phòng ban, chi nhánh</h1><div>{importLink}</div></header>
    {batches.length ? <div className={shared.tableArea}><div className={shared.tableShell} tabIndex={0} aria-label="Lịch sử import, có thể cuộn ngang">
      <table className={`${table.grid} ${css.batches}`}>
        <thead><tr>{["Bắt đầu", "Cập nhật", "Thành công", "Trạng thái", "Tiến độ", "Thực hiện"].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody>{batches.map((batch) => <tr key={batch.job}>
          <td>{link(batch, stamp(batch.started))}</td><td>{stamp(batch.finished)}</td><td>{batch.success}/{batch.total}</td><td>Kết thúc</td><td>100%</td><td>{batch.actor ?? "--"}</td>
        </tr>)}</tbody>
      </table>
    </div></div> : <p className={shared.empty}>Không tìm thấy kết quả nào</p>}
  </section>;
}
