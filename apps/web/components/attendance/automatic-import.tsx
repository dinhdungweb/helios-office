"use client";
import { useImportFileNotice } from "@/components/attendance/import-file-notice";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { CaretDown, Plus, UploadSimple, X, Export } from "@/lib/icons";
import { MachineSelect } from "./attendance-machine-select";
import { excelColumn } from "@/lib/attendance-device-import-format";
import { formatAttendanceSheet } from "@/lib/attendance-sheet-format";
import { importAutomaticDate } from "@/lib/automatic-attendance-import";
import {
  removeAutomaticBatches,
  importAutomaticRows,
  type AutoImportLine,
  type AutoImportBatch,
} from "@/lib/automatic-attendance-actions";
import styles from "./attendance-machines.module.css";
import css from "./machine-import-results.module.css";

const path = "/user/attendance/timesheet/automatic/import";
const fields = [
  { key: "code", header: "Nhân sự (Mã NS)", required: true },
  { key: "startDate", header: "Bắt đầu" },
  { key: "endDate", header: "Kết thúc" },
];
type Mapping = { field: string; column: string };
const stamp = (s: string, seconds = false) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds ? {second:"2-digit"} : {}),
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })
    .format(new Date(s))
    .split(", ")
    .reverse()
    .join(" ");
const day = (s?: string) => s?.split("-").reverse().join("/") ?? "";
async function download(batch?: AutoImportBatch) {
  const { Workbook } = await import("exceljs");
  const book = new Workbook(),
    sheet = book.addWorksheet("Sheet1");
  const start = batch?.rows.some((r) => r.startDate !== undefined);
  const end = batch?.rows.some((r) => r.endDate !== undefined);
  sheet.addRow([
    "Nhân sự",
    ...(start ? ["Bắt đầu"] : []),
    ...(end ? ["Kết thúc"] : []),
    ...(batch ? ["Lỗi"] : []),
  ]);
  for (const r of batch?.rows ?? [])
    if (r.error)
      sheet.addRow([
        r.code,
        ...(start ? [day(r.startDate)] : []),
        ...(end ? [day(r.endDate)] : []),
        r.error === "Không nhận diện được" ? "Nhân sự chưa nhập" : r.error,
      ]);
  if (batch) {
    sheet.getRow(1).eachCell(cell => {
      cell.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FF000000" } };
    });
  } else {
    formatAttendanceSheet(sheet, 1);
  }
  const url = URL.createObjectURL(
    new Blob([await book.xlsx.writeBuffer()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = batch
    ? "import-errors-" + batch.job + ".xlsx"
    : "mau-tu-dong-cham-cong.xlsx";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function AutomaticImport() {
  const missingFile = useImportFileNotice();
  const router = useRouter(),
    [mapping, setMapping] = useState<Mapping[]>(() => fields.map(({key}, i) => ({ field: key, column: excelColumn(i) })));
  const [file, setFile] = useState(""),
    [expanded, setExpanded] = useState(true),
    [busy, setBusy] = useState(false);
  const [from, setFrom] = useState("2"),
    [to, setTo] = useState(""),
    [error, setError] = useState("");
  const change = (index: number, key: keyof Mapping, value: string) =>
    setMapping((prev) =>
      prev.map((m, i) => (i === index ? { ...m, [key]: value } : m)),
    );
  const template = () =>
    download().catch(() => setError("Không tải được tệp mẫu."));
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    setError("");
    setBusy(true);
    try {
      const selected = data.get("file");
      if (
        !(selected instanceof File) ||
        !selected.size ||
        !selected.name.toLowerCase().endsWith(".xlsx") ||
        selected.size > 5 * 1024 * 1024
      )
        throw new Error("Chọn file .xlsx tối đa 5 MB.");
      const columns = new Map(mapping.map((m) => [m.field, m.column]));
      if (
        !columns.has("code") ||
        columns.size !== mapping.length ||
        new Set(columns.values()).size !== mapping.length ||
        mapping.some((m) => !m.field || !m.column)
      )
        throw new Error(
          "Chọn cột Nhân sự và các cột khác nhau cho từng trường.",
        );
      const { Workbook } = await import("exceljs");
      const book = new Workbook();
      await book.xlsx.load(await selected.arrayBuffer());
      const sheet = book.worksheets[0];
      if (!sheet) throw new Error("Không tìm thấy trang tính.");
      const first = Number(from),
        last = Math.min(Number(to || sheet.rowCount), sheet.rowCount);
      if (
        !Number.isInteger(first) ||
        !Number.isInteger(last) ||
        first < 2 ||
        last < first ||
        last - first >= 100
      )
        throw new Error("Chọn từ 1 đến 100 dòng dữ liệu.");
      // Existing Helios exports carry dates. Never silently discard their boundaries.
      const header = sheet.getRow(first - 1);
      for (const field of fields) {
        const label = field.key === "code" ? "Mã NV" : field.header;
        header.eachCell((cell, column) => {
          if (
            cell.text.trim() === label &&
            columns.get(field.key) !== excelColumn(column - 1)
          )
            throw new Error("Chọn đúng cột " + label + " theo tiêu đề file.");
        });
      }
      const rows: AutoImportLine[] = [];
      for (let i = first; i <= last; i++) {
        const row = sheet.getRow(i);
        if (!row.hasValues) continue;
        const code = row.getCell(columns.get("code")!).text.trim();
        const line: AutoImportLine = { code };
        for (const key of ["startDate", "endDate"] as const) {
          const col = columns.get(key);
          if (col)
            line[key] = importAutomaticDate(row.getCell(col).value) ?? "";
        }
        rows.push(line);
      }
      if (!rows.length) throw new Error("Không tìm thấy dòng dữ liệu.");
      if (
        rows.some((r) => r.code && (!r.startDate || !r.endDate)) &&
        !window.confirm(
          "Có lịch bỏ trống ngày bắt đầu hoặc kết thúc. Hệ thống sẽ áp dụng đến giới hạn thời gian làm việc của nhân sự. Tiếp tục import?",
        )
      )
        return;
      const result = await importAutomaticRows(rows);
      if (!result.ok) throw new Error(result.error);
      router.push(`${path}?job=${encodeURIComponent(result.data.job)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không đọc được file.");
      return;
    } finally {
      setBusy(false);
    }
  };
  const href = "/user/attendance/timesheet/automatic";
  return (
    <>
      <header className={styles.importHeading}>
        <span>Import tự động chấm công</span>
        <Link href={`${path}?history=1`}>
          <UploadSimple size={15} />
          Import
        </Link>
      </header>
      <form className={styles.importPage} onSubmit={submit}>
      {missingFile.notice}

        <div className={styles.importContent}>
          <p className={styles.importNote}>
            Chú ý: Chọn các trường dữ liệu tương ứng từ file excel bạn có để
            thực hiện import hàng loạt
          </p>
          <div className={styles.importFields}>
            <label className={styles.importFile}>
              <span>{file || "Đính kèm file excel .xlsx"}</span>
              <UploadSimple size={19} />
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
            <p className={styles.importTemplate}>
              Bạn có thể tải file mẫu{" "}
              <button type="button" onClick={template} disabled={busy}>
                Tại đây
              </button>
            </p>
            <button
              type="button"
              className={styles.importDisclosure}
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              <CaretDown
                size={15}
                style={{ transform: expanded ? undefined : "rotate(-90deg)" }}
              />
              Thông tin hàng, cột
            </button>
            {expanded ? (
              <>
                <div className={styles.importRange}>
                  <label>
                    <span className={styles.importFloating}>Từ hàng</span>
                    <input
                      aria-label="Từ hàng"
                      type="number"
                      min={2}
                      max={1048576}
                      required
                      value={from}
                      disabled={busy}
                      onChange={(e) => setFrom(e.target.value)}
                    />
                  </label>
                  <label>
                    <span
                      className={
                        to ? styles.importFloating : styles.importEmptyLabel
                      }
                    >
                      Đến hàng
                    </span>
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
                <div className={styles.mappingLabels}>
                  <span>
                    Trường dữ liệu <b>*</b>
                  </span>
                  <span>
                    Cột <b>*</b>
                  </span>
                </div>
                <div className={styles.mappingRows}>
                  {mapping.map((m, i) => (
                    <div className={styles.mappingRow} key={i}>
                      <div
                        className={
                          fields.some(
                            (f) =>
                              f.key === m.field &&
                              "required" in f &&
                              f.required,
                          )
                            ? styles.requiredMapping
                            : ""
                        }
                      >
                        <MachineSelect searchable
                          placeholder="Trường dữ liệu" label={`Trường dữ liệu ${i + 1}`}
                          value={m.field}
                          disabled={busy}
                          onChange={(v) => change(i, "field", v)}
                          options={fields
                            .filter(
                              (f) =>
                                f.key === m.field ||
                                !mapping.some((other) => other.field === f.key),
                            )
                            .map((f) => ({
                              value: f.key,
                              label: `${f.header}${"required" in f && f.required ? " *" : ""}`,
                            }))}
                        />
                      </div>
                      <MachineSelect searchable
                        placeholder="Cột" label={`Cột ${i + 1}`}
                        value={m.column}
                        disabled={busy}
                        onChange={(v) => change(i, "column", v)}
                        options={Array.from({ length: 120 }, (_, n) => ({
                          value: excelColumn(n),
                          label: excelColumn(n),
                        }))}
                      />
                      <button
                        type="button"
                        className={styles.removeMapping}
                        aria-label={`Xóa ánh xạ ${i + 1}`}
                        disabled={busy}
                        onClick={() =>
                          setMapping((prev) => prev.filter((_, n) => n !== i))
                        }
                      >
                        <X size={19} />
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  className={styles.addMapping}
                  aria-label="Thêm ánh xạ cột"
                  disabled={busy || mapping.length >= fields.length}
                  onClick={() =>
                    setMapping((prev) => [
                      ...prev,
                      { field: "", column: "" },
                    ])
                  }
                >
                  <Plus size={16} />
                </button>
              </>
            ) : null}
          </div>
          {busy ? <p role="status">Đang cập nhật...</p> : null}
          {error ? (
            <p className={styles.error} role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <footer className={styles.importFooter}>
          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? "ĐANG CẬP NHẬT..." : "CẬP NHẬT"}
          </button>
          <Link className="secondary-button" href={href}>
            HỦY BỎ
          </Link>
        </footer>
      </form>
    </>
  );
}

export function AutomaticImportResults({
  batches,
  job,
}: {
  batches: AutoImportBatch[];
  job?: string;
}) {
  const item = job ? batches[0] : undefined;
  const failed = item && item.created < item.total;
  const unknown = item?.rows.filter(row=>row.error==="Không nhận diện được").length ?? 0;
  const start = item?.rows.some((r) => r.startDate !== undefined),
    end = item?.rows.some((r) => r.endDate !== undefined);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const confirm = useRef<HTMLDialogElement>(null);
  async function remove() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await removeAutomaticBatches(selected);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSelected([]);
      setError("");
      router.refresh();
    } finally {
      setBusy(false);
      confirm.current?.close();
    }
  }
  const n = item ? item.total : batches.length;
  const router = useRouter();
  return (
    <section className={`${styles.board} ${styles.historySection}`}>
      <header className={styles.importHeading}>
        <span>{item ? "Chi tiết" : "Lịch sử"} import Tự động chấm công</span>
        <div className={css.actions}>
          <Link href={path}>
            <UploadSimple size={15} /> Import
          </Link>
          {failed && (
            <button
              type="button"
              className={styles.textLink}
              onClick={() => void download(item)}
            >
              <Export size={15} /> Export lỗi
            </button>
          )}
        </div>
      </header>
      {selected.length > 0 && (
        <div className={styles.toolbar}>
          <button
            className={styles.textLink}
            onClick={() => confirm.current?.showModal()}
          >
            Xóa
          </button>
        </div>
      )}
      <dialog ref={confirm} className={css.confirm} aria-label="Xác nhận">
        <header>Xác nhận</header>
        <p>
          Bạn có chắc muốn xóa {selected.length > 1 ? "các bản ghi" : "bản ghi"}{" "}
          này
        </p>
        <footer>
          <button className="primary-button" disabled={busy} onClick={remove}>
            ĐỒNG Ý
          </button>
          <button
            className="secondary-button"
            disabled={busy}
            onClick={() => confirm.current?.close()}
          >
            HỦY BỎ
          </button>
        </footer>
      </dialog>
      {error && <p role="alert">{error}</p>}
      <div className={styles.toolbar}>
        {selected.length
          ? `Đã chọn ${selected.length} bản ghi`
          : `Hiển thị ${n ? 1 : 0} - ${n} / ${n} bản ghi`}
      </div>
      <div className={styles.tableArea}>
        <div className={styles.tableShell}>
          {item ? (
            <table className={`${css.grid} ${css.autoDetail}`}>
              <colgroup>
                <col style={{ width: 73 }} />
                <col style={{ width: 110 }} />
                {failed && <col style={{ width: 147 }} />}
                <col />
                {start && <col />}
                {end && <col />}
              </colgroup>
              <thead>
                <tr>
                  <th>STT</th>
                  <th>Kết quả</th>
                  {failed && <th>Không cập nhật</th>}
                  <th>Nhân sự</th>
                  {start && <th>Bắt đầu</th>}
                  {end && <th>Kết thúc</th>}
                </tr>
              </thead>
              <tbody>
                {item.rows.map((r, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>
                      <span className={r.error ? css.importFail : css.importOk}>
                        {r.error ? "LỖI (1)" : "TẠO MỚI"}
                      </span>
                    </td>
                    {failed && (
                      <td className={css.incomplete}>
                        {r.error ? <span>1 cột</span> : "—"}
                      </td>
                    )}
                    <td className={r.error ? css.codeError : undefined}>
                      {r.code}
                      {r.recognizedName && <div className={css.recognized}>Ghi nhận: {r.recognizedName}</div>}
                      {r.error && <div>{r.error}</div>}
                    </td>
                    {start && <td>{day(r.startDate)}</td>}
                    {end && <td>{day(r.endDate)}</td>}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td
                    colSpan={
                      3 + Number(!!failed) + Number(!!start) + Number(!!end)
                    }
                  >
                    Người thực hiện: {item.name} | Bắt đầu:{" "}
                    {stamp(item.started,true)} | Kết thúc: {stamp(item.ended,true)} |
                    Thời lượng: {Number(((Date.parse(item.ended)-Date.parse(item.started))/60000).toFixed(2))} phút |
                    Thành công: {item.created}/{item.total} bản ghi
                    {unknown > 0 && <> | Không cập nhật: {unknown} ô ở {unknown} dòng do không nhận diện được giá trị trong file</>}
                  </td>
                </tr>
              </tfoot>
            </table>
          ) : (
            <table className={`${css.grid} ${css.autoHistory}`}>
              <thead>
                <tr>
                  <th className={css.selectBatch}>
                    <input
                      type="checkbox"
                      aria-label="Chọn tất cả"
                      disabled={!n || busy}
                      checked={n > 0 && selected.length === n}
                      onChange={(e) =>
                        setSelected(
                          e.target.checked ? batches.map((b) => b.job) : [],
                        )
                      }
                    />
                  </th>
                  {[
                    "Bắt đầu",
                    "Cập nhật",
                    "Thành công",
                    "Ghi đè",
                    "Trạng thái",
                    "Tiến độ",
                    "Người thực hiện",
                  ].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr
                    key={b.job}
                    onClick={() => router.push(`${path}?job=${b.job}`)}
                  >
                    <td
                      className={css.selectBatch}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Chọn lần nhập ${stamp(b.started)}`}
                        checked={selected.includes(b.job)}
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? [...selected, b.job]
                              : selected.filter((id) => id !== b.job),
                          )
                        }
                      />
                    </td>
                    <td>
                      <Link
                        href={`${path}?job=${b.job}`}
                        onClick={(e) => e.stopPropagation()}
                      >
                        {stamp(b.started)}
                      </Link>
                    </td>
                    <td>{stamp(b.ended)}</td>
                    <td>
                      {b.created}/{b.total}
                    </td>
                    <td>0</td>
                    <td>Kết thúc</td>
                    <td>100%</td>
                    <td>{b.name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
