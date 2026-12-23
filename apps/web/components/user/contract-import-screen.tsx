"use client";
import {startImportAction} from "@/lib/import-upload";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { FormCheckbox, FormSelect } from "@/components/ui/form-controls";
import { Button, ModalDialog } from "@/components/ui/primitives";
import { ListPagination } from "@/components/ui/list-pagination";
import { UploadSimple, Plus, X, Login, Logout } from "@/lib/icons";
import {
  contractImportErrors,
  contractImportHistory,
  contractImportReport,
  hideContractImport,
  downloadImportTemplateAction,
  commitImportAction,
  getImportAction,
  type ContractImportDetail,
  type ContractImportSummary,
  type ContractMapping
} from "@/lib/import-export-actions";
import { ContractImportMenu } from "./contract-import-menu";
import css from "./personnel-import.module.css";
import styles from "./contract-import.module.css";
export type ImportScreen = "records" | "salary" | "history" | "detail";
const directory = "/apps/personnel-contract-contract";
const detailUrl = (id: string) => (directory + "/import-detail?ID=" + encodeURIComponent(id)) as Route;
const names = {
  records: "Import hợp đồng lao động",
  salary: "Import lương phụ cấp hợp đồng",
  history: "Lịch sử import Hợp đồng lao động",
  detail: "Chi tiết import Hợp đồng lao động"
};
const columns = Array.from({ length: 80 }, (_, i) => {
  let n = i + 1,
    label = "";
  while (n) {
    label = String.fromCharCode(65 + ((n - 1) % 26)) + label;
    n = Math.floor((n - 1) / 26);
  }
  return { value: label, label };
});
const fmt = (date: string) => new Date(date).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false });
const shortTime = (date: string) => fmt(date).replace(/(\d+:\d+):\d+/, "$1");
const pending = (s: string) => ["validating", "committing"].includes(s);
const waiting = (r: ContractImportSummary) => r.status === "validated" || (r.status === "invalid" && r.validRows > 0);
const display = (value?: string) => (value?.match(/^\d{4}-\d{2}-\d{2}$/) ? value.split("-").reverse().join("/") : value || "—");

async function download(id?: string) {
  const res = await (id ? contractImportErrors(id) : downloadImportTemplateAction("contract-records"));
  if (!res.ok) return res.error;
  const link = document.createElement("a");
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()).replaceAll("/", "-");
  link.download = id ? res.data.fileName : "Hợp đồng lao động-" + day + ".xlsx";
  link.href = URL.createObjectURL(
    new Blob([Uint8Array.from(atob(res.data.base64), (c) => c.charCodeAt(0))], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    })
  );
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  return "";
}
function Message({ message, close, confirm }: { message: string; close: () => void; confirm?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <ModalDialog
      ref={ref}
      title={confirm ? "Xác nhận" : "Thông báo"}
      className={css.confirm + " " + styles.message}
      onCloseRequest={close}
      onCancel={close}
    >
      <p>{message}</p>
      {confirm && (
        <div>
          <Button variant="primary" onClick={confirm}>Đồng ý</Button>
          <Button onClick={close}>Hủy bỏ</Button>
        </div>
      )}
    </ModalDialog>
  );
}
function SalaryRowError({ row }: { row: ContractImportDetail["rows"][number] }) {
  const [open, setOpen] = useState(false);
  const tipId = "salary-issues-" + row.row;
  return (
    <span className={styles.issue} onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        className={styles.bad}
        aria-describedby={tipId}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}
      >
        LỖI ({row.issues.length})
      </button>
      <span id={tipId} role="tooltip" hidden={!open}>
        {row.issues.map((issue, index) => <span key={index}>+ {issue.message}</span>)}
      </span>
    </span>
  );
}

function SheetForm({ salary, config }: { salary: boolean; config: ContractMapping }) {
  const router = useRouter();
  const defaults = salary
    ? [{ field: "", column: "" }]
    : config.fields.filter((f) => f.required).map((f, i) => ({ field: f.key, column: columns[i].value }));
  const [pairs, setPairs] = useState((config.mapping.length ? config.mapping : defaults).map((p, i) => ({ ...p, id: i })));
  const next = useRef(pairs.length);
  const [from, setFrom] = useState("2"),
    [to, setTo] = useState(""),
    [mode, setMode] = useState(salary && config.replace ? "replace" : "keep");
  const [file, setFile] = useState<File>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!file) return setError("Chưa đính kèm file import");
    if (salary && !mode) return setError("Chưa chọn kiểu import dữ liệu.");
    if (!Number.isInteger(+from) || +from < 1 || (to && (!Number.isInteger(+to) || +to < +from)))
      return setError("Khoảng hàng không hợp lệ.");
    if (!pairs.length || pairs.some((p) => !p.field || !p.column)) return setError("Chọn đủ trường dữ liệu và cột.");
    const missing = config.fields.filter((f) => f.required && !pairs.some((p) => p.field === f.key));
    if (missing.length) return setError("Chưa chọn cột cho " + missing.map((f) => f.label).join(", ") + ".");
    if (new Set(pairs.map((p) => p.column)).size !== pairs.length) return setError("Không dùng một cột cho nhiều trường.");
    if (salary && !pairs.some((p) => p.field.startsWith("component:")))
      return setError("Chọn ít nhất một khoản lương hoặc phụ cấp.");
    if (mode === "replace") setConfirm(true);
    else void start();
  }
  async function start() {
    if (busy || !file) return;
    setConfirm(false);
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    const options = {
      fromRow: +from,
      toRow: to ? +to : null,
      mapping: pairs.map(({ field, column }) => ({ field, column })),
      replace: mode === "replace"
    };
    try {
      const result = await startImportAction(salary ? "contract-salaries" : "contract-records", form, options);
      if (!result.ok) {
        setError(result.error);
        setBusy(false);
        return;
      }
      const id = result.data.id;
      for (let n = 0; n < 120; n++) {
        const poll = await getImportAction(id);
        if (!poll.ok || poll.data.status !== "validating") {
          if (poll.ok && ["validated", "invalid"].includes(poll.data.status) && poll.data.validRows)
            await commitImportAction(id, true);
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 750));
      }
      router.push(detailUrl(id));
    } catch {
      setError("Kết nối bị gián đoạn. Hãy kiểm tra lịch sử import trước khi thử lại.");
      setBusy(false);
    }
  }
  return (
    <form noValidate onSubmit={submit} className={css.form + " " + styles.form + " " + (salary ? styles.salary : "")}>
      <div className={css.body}>
        <p>Chú ý: Chọn các trường dữ liệu tương ứng từ file excel bạn có để thực hiện import hàng loạt</p>
        <div className={css.controls}>
          <label className={css.upload}>
            <span>Đính kèm file excel .xlsx</span>
            <UploadSimple size={18} />
            <input
              ref={input}
              name="file"
              type="file"
              accept=".xlsx"
              aria-label="Đính kèm file excel .xlsx"
              disabled={busy}
              onChange={(e) => setFile(e.target.files?.[0])}
            />
          </label>
          {file && (
            <div className={css.fileName + " " + styles.attachment}>
              {file.name}
              <button
                type="button"
                disabled={busy}
                aria-label="Gỡ tệp"
                onClick={() => {
                  if (input.current) input.current.value = "";
                  setFile(undefined);
                }}
              >
                <X />
              </button>
            </div>
          )}
          {salary ? (
            <>
              <div className={css.field + " " + styles.mode + " " + styles.picker}>
                <span>
                  Import dạng <b>*</b>
                </span>
                <FormSelect
                  placeholder="Kiểu import dữ liệu vào"
                  ariaLabel="Import dạng"
                  menuLabel="Import dạng"
                  value={mode}
                  required
                  disabled={busy}
                  onValueChange={setMode}
                  options={[
                    {
                      value: "keep",
                      label: "Giữ toàn bộ bản dữ liệu cũ và thêm cả dữ liệu mới",
                      description: "Dữ liệu cùng thời gian thì được thay thế bằng dữ liệu mới, còn lại sẽ thêm mới tất cả"
                    },
                    { value: "replace", label: "Xóa toàn bộ dữ liệu cũ, thay thế bằng dữ liệu mới" }
                  ]}
                />
                {mode && (
                  <button type="button" disabled={busy} aria-label="Bỏ chọn kiểu import" onClick={() => setMode("")}>
                    <X size={16} />
                  </button>
                )}
              </div>
            </>
          ) : (
            <p>
              Bạn có thể tải file mẫu{" "}
              <button className={css.link} type="button" onClick={async () => setError(await download())}>
                Tại đây
              </button>
            </p>
          )}
          <details open className={css.section}>
            <summary>Thông tin hàng, cột</summary>
            <div className={css.range}>
              <label className={css.field}>
                <span>Từ hàng</span>
                <input
                  type="number"
                  aria-label="Từ hàng"
                  placeholder="đầu tiên"
                  min={1}
                  disabled={busy}
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                />
              </label>
              <label className={css.field}>
                {to && <span>Đến hàng</span>}
                <input
                  type="number"
                  aria-label="Đến hàng"
                  placeholder="Đến hàng"
                  min={1}
                  disabled={busy}
                  value={to}
                  onChange={(e) => setTo(e.target.value)}
                />
              </label>
            </div>
            <div className={css.columnLabels + " " + styles.labels}>
              <span>
                Trường dữ liệu <b>*</b>
              </span>
              <span>
                Cột <b>*</b>
              </span>
            </div>
            {pairs.map((p, i) => (
              <div
                key={p.id}
                className={
                  css.mapping + " " + (config.fields.find((f) => f.key === p.field)?.required ? styles.required : "")
                }
              >
                <div className={styles.picker}>
                  {" "}
                  <FormSelect
                    ariaLabel={"Trường dữ liệu dòng " + (i + 1)}
                    menuLabel="Trường dữ liệu"
                    value={p.field}
                    disabled={busy}
                    floating
                    creatable
                    registeredOnly
                    placeholder="Trường dữ liệu"
                    options={config.fields
                      .filter((f) => f.key === p.field || !pairs.some((item) => item.field === f.key))
                      .map((f) => ({ value: f.key, label: f.label + (f.required ? "*" : ""), triggerLabel: f.label }))}
                    onValueChange={(field) => setPairs((items) => items.map((t) => (t.id === p.id ? { ...t, field } : t)))}
                  />
                  {p.field && (
                    <button
                      type="button"
                      aria-label={"Xóa trường dòng " + (i + 1)}
                      disabled={busy}
                      onClick={() => setPairs((items) => items.map((t) => (t.id === p.id ? { ...t, field: "" } : t)))}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                <div className={styles.picker}>
                  {" "}
                  <FormSelect
                    ariaLabel={"Cột dòng " + (i + 1)}
                    menuLabel="Cột"
                    value={p.column}
                    disabled={busy}
                    floating
                    creatable
                    registeredOnly
                    placeholder="Cột"
                    options={columns}
                    onValueChange={(column) => setPairs((items) => items.map((t) => (t.id === p.id ? { ...t, column } : t)))}
                  />
                  {p.column && (
                    <button
                      type="button"
                      aria-label={"Xóa cột dòng " + (i + 1)}
                      disabled={busy}
                      onClick={() => setPairs((items) => items.map((t) => (t.id === p.id ? { ...t, column: "" } : t)))}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  aria-label={"Xóa dòng " + (i + 1)}
                  disabled={busy}
                  className={css.remove}
                  onClick={() => setPairs((items) => items.filter((t) => t.id !== p.id))}
                >
                  <X size={14} />
                </button>
              </div>
            ))}
            <Button
              type="button"
              variant="text"
              className={css.add + " " + styles.add}
              icon={<Plus size={18} />}
              aria-label="Thêm trường dữ liệu"
              disabled={busy || pairs.length >= Math.min(config.fields.length, 80)}
              onClick={() => setPairs([...pairs, { field: "", column: "", id: next.current++ }])}
            />
          </details>
        </div>
      </div>
      <footer className={css.footer}>
        <Button variant="primary" type="submit" disabled={busy}>
          CẬP NHẬT
        </Button>
        {!busy && (
          <Link className="secondary-button" href={directory}>
            HỦY BỎ
          </Link>
        )}
        {busy && <span role="status">Đang tiến hành import dữ liệu lên…</span>}
      </footer>
      {error && <Message message={error} close={() => setError("")} />}
      {confirm && (
        <Message
          message="Thay thế toàn bộ kỳ lương của các hợp đồng hợp lệ trong file?"
          close={() => setConfirm(false)}
          confirm={() => void start()}
        />
      )}
    </form>
  );
}

export function ContractImportScreen({ screen, id, config }: { screen: ImportScreen; id?: string; config: ContractMapping }) {
  const [anchor, setAnchor] = useState<DOMRect>(),
    [error, setError] = useState(""),
    [page, setPage] = useState(1),
    [refresh, reload] = useState(0);
  const [history, setHistory] = useState<{ items: ContractImportSummary[]; total: number }>(),
    [detail, setDetail] = useState<ContractImportDetail>();
  const [menu, setMenu] = useState<{ id: string; x: number; y: number }>(),
    [remove, setRemove] = useState("");
  const [selected, select] = useState<string[]>([]);
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    if (screen !== "history" && screen !== "detail") return;
    let active = true,
      timer: ReturnType<typeof setTimeout>;
    async function read() {
      if (screen === "history") {
        const result = await contractImportHistory(page);
        if (!active) return;
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setHistory(result.data);
        if (result.data.items.some((j) => pending(j.status))) timer = setTimeout(read, 2000);
      } else {
        if (!id) {
          setError("Thiếu mã import.");
          return;
        }
        const result = await contractImportReport(id, page);
        if (!active) return;
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setDetail(result.data);
        if (pending(result.data.status)) timer = setTimeout(read, 1100);
      }
    }
    void read();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [screen, id, page, refresh]);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(undefined);
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);
  const total = history?.total ?? detail?.totalRows ?? 0;
  const offset = (page - 1) * 50;
  const selectable = history?.items.filter((j) => !pending(j.status) && !waiting(j)).map((j) => j.id) ?? [];
  const done = detail?.status === "committed";
  const salaryReport = detail?.type === "contract-salaries";
  const showMissing = !salaryReport && !!detail?.bad;
  const standardSalary = salaryReport && detail.columns.length === 5 &&
    detail.columns[0].key === "code" && detail.columns[1].key === "effectiveFrom" && detail.columns[4].key === "note";
  async function resume() {
    if (writing || !id) return;
    setWriting(true);
    const result = await commitImportAction(id, true);
    if (!result.ok) setError(result.error);
    reload((n) => n + 1);
    setWriting(false);
  }
  return (
    <section className={css.page + " " + styles.page}>
      <header className={css.resultBar}>
        <h2>{names[screen]}</h2>
        <div>
          {selected.length > 0 && (
            <Button variant="text" onClick={() => setRemove(selected.join(","))}>
              Xóa ({selected.length})
            </Button>
          )}
          {detail && waiting(detail) && (
            <Button variant="text" disabled={writing} onClick={() => void resume()}>
              Ghi {detail.validRows} dòng hợp lệ
            </Button>
          )}
          <Button
            variant="text"
            className={styles.importAction}
            aria-haspopup="menu"
            aria-expanded={Boolean(anchor)}
            icon={<Login size={16} aria-hidden="true" />}
            onClick={(e) => setAnchor(e.currentTarget.getBoundingClientRect())}
          >
            Import
          </Button>
          {detail && detail.bad > 0 && (
            <Button
              variant="text"
              className={styles.exportAction}
              icon={<Logout size={16} aria-hidden="true" />}
              onClick={async () => setError(await download(id))}
            >
              Export lỗi
            </Button>
          )}
        </div>
      </header>
      {anchor && <ContractImportMenu anchor={anchor} canPay={config.canPay} close={() => setAnchor(undefined)} />}
      {screen === "records" || screen === "salary" ? (
        <SheetForm salary={screen === "salary"} config={config} />
      ) : (
        <>
          {error && (
            <p role="alert" className={css.error}>
              {error}
            </p>
          )}
          {detail?.error && (
            <p role="alert" className={css.error}>
              {detail.error}
            </p>
          )}
          {total > 0 && (
            <div className={css.pager + " " + styles.pager}>
              {/* A single text run avoids rounding each number separately before the page picker. */}
              <span>{`Hiển thị ${offset + 1} - ${Math.min(offset + 50, total)} / ${total} bản ghi`}</span>
              {total > 50 && (
                <ListPagination
                  ariaLabel="Chọn trang import"
                  currentPage={page}
                  pageCount={Math.ceil(total / 50)}
                  onPageChange={(p) => {
                    select([]);
                    setPage(p);
                  }}
                />
              )}
            </div>
          )}
          <div className={styles.report}>
            <div className={css.resultTable + " " + styles.inner}>
              {!error && ((!history && !detail) || (detail && pending(detail.status))) && (
                <p className={css.resultCount} role="status">
                  Đang xử lý dữ liệu…
                </p>
              )}
              {history &&
                (history.total === 0 ? (
                  <p className={css.resultCount}>Không tìm thấy kết quả nào</p>
                ) : (
                  <table className={styles.history}>
                    <thead>
                      <tr>
                        <th>
                          <FormCheckbox
                            label=""
                            aria-label="Chọn tất cả"
                            checked={!!selectable.length && selectable.every((i) => selected.includes(i))}
                            onChange={(e) => select(e.target.checked ? selectable : [])}
                          />
                        </th>
                        {["Bắt đầu", "Cập nhật", "Thành công", "Ghi đè", "Trạng thái", "Tiến độ", "Người thực hiện"].map(
                          (label) => (
                            <th key={label}>{label}</th>
                          )
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {history.items.map((j) => (
                        <tr
                          key={j.id}
                          onContextMenu={(e) => {
                            if (pending(j.status) || waiting(j)) return;
                            e.preventDefault();
                            setMenu({ id: j.id, x: e.clientX, y: e.clientY });
                          }}
                        >
                          <td>
                            <FormCheckbox
                              label=""
                              aria-label={"Chọn " + fmt(j.createdAt)}
                              checked={selected.includes(j.id)}
                              disabled={!selectable.includes(j.id)}
                              onChange={(e) =>
                                select(e.target.checked ? [...selected, j.id] : selected.filter((i) => i !== j.id))
                              }
                            />
                          </td>
                          <td>
                            <Link href={detailUrl(j.id)}>{shortTime(j.createdAt)}</Link>
                          </td>
                          <td>{shortTime(j.updatedAt)}</td>
                          <td>
                            {j.success}/{j.totalRows}
                          </td>
                          <td>0</td>
                          <td>
                            {pending(j.status)
                              ? "Đang xử lý"
                              : waiting(j)
                                ? "Chờ cập nhật"
                                : j.status === "failed"
                                  ? "Lỗi"
                                  : "Kết thúc"}
                          </td>
                          <td>{pending(j.status) ? "—" : waiting(j) ? "50%" : "100%"}</td>
                          <td>{j.owner}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ))}
              {detail && !pending(detail.status) && (
                <>
                  <table className={[styles.detail, salaryReport && styles.salaryReport, standardSalary && styles.standardSalary].filter(Boolean).join(" ")}>
                    <thead>
                      <tr>
                        <th>STT</th>
                        <th>Kết quả</th>
                        {showMissing && <th className={styles.missing}>Không cập nhật</th>}
                        {detail.columns.map((c) => (
                          <th key={c.key} data-field={c.key}>{c.header}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {detail.rows.map((r, i) => (
                        <tr key={r.row}>
                          <td title={"Dòng Excel " + r.row}>{offset + i + 1}</td>
                          <td>
                            {salaryReport && r.issues.length ? (
                              <SalaryRowError row={r} />
                            ) : r.issues.length ? (
                              <>
                                <span className={styles.bad}>LỖI ({r.issues.length})</span>
                                {r.issues
                                  .filter((issue) => !detail.columns.some((c) => c.key === issue.column))
                                  .map((issue, n) => (
                                    <small key={n}>{issue.message}</small>
                                  ))}
                              </>
                            ) : done ? (
                              <span className={styles.good}>TẠO MỚI</span>
                            ) : detail.status === "failed" ? (
                              "CHƯA GHI"
                            ) : (
                              "CHỜ CẬP NHẬT"
                            )}
                          </td>
                          {showMissing && (
                            <td>
                              {r.issues.length ? (
                                <span className={styles.count}>{new Set(r.issues.map((issue) => issue.column)).size} cột</span>
                              ) : (
                                <span className={styles.empty}>—</span>
                              )}
                            </td>
                          )}
                          {detail.columns.map((c) => {
                            if (salaryReport) {
                              const value = r.cells[c.key];
                              return (
                                <td key={c.key} data-field={c.key}>
                                  {value ? (c.key === "effectiveFrom" ? display(value) : value) : "--"}
                                </td>
                              );
                            }
                            const errors = r.issues.filter((issue) => issue.column === c.key);
                            return (
                              <td key={c.key}>
                                <div className={errors.length ? css.changed : ""}>
                                  {display(r.cells[c.key])}
                                  {errors.map((issue, j) => (
                                    <small key={j}>{issue.message}</small>
                                  ))}
                                  {c.key === "employeeCode" && r.name && <small>Ghi nhận: {r.name}</small>}
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className={styles.result}>
                    Người thực hiện:
                    <br />
                    {detail.owner}
                    <br /> | Bắt đầu: {fmt(detail.createdAt)} | Kết thúc: {fmt(detail.updatedAt)} | Thời lượng:{" "}
                    {((Date.parse(detail.updatedAt) - Date.parse(detail.createdAt)) / 60000).toFixed(2)} phút | Thành công:{" "}
                    {detail.success}/{detail.totalRows} bản ghi
                    {showMissing && " | Không cập nhật: " + detail.issues + " ô ở " + detail.bad + " dòng"}
                  </p>
                </>
              )}
            </div>
          </div>
          {menu && (
            <button
              className={styles.remove}
              style={{ left: Math.min(menu.x, window.innerWidth - 146), top: Math.min(menu.y, window.innerHeight - 54) }}
              onClick={() => setRemove(menu.id)}
            >
              Xóa
            </button>
          )}
          {remove && (
            <Message
              message="Xóa khỏi lịch sử import của bạn? Dữ liệu đã nhập và nhật ký kiểm toán được giữ lại."
              close={() => setRemove("")}
              confirm={async () => {
                const results = await Promise.all(remove.split(",").map((key) => hideContractImport(key)));
                setRemove("");
                select([]);
                setError(results.find((r) => !r.ok)?.error ?? "");
                setPage(1);
                reload((n) => n + 1);
              }}
            />
          )}
        </>
      )}
    </section>
  );
}
