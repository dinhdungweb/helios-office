"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { UploadSimple, Export } from "@/lib/icons";
import {
  hideMachineImports,
  machineImportHistory,
  machineImportDetail,
  machineImportErrors,
  type MachineImportEntry,
  type MachineImportDetail,
} from "@/lib/import-export-actions";
import styles from "./attendance-machines.module.css";
import css from "./machine-import-results.module.css";
const base = "/user/attendance/devices/import";
const stamp = (date: string, seconds = false) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    ...(seconds ? { second: "2-digit" } : {}),
  }).format(new Date(date)) +
  " " +
  new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh" }).format(
    new Date(date),
  );
function total(r: MachineImportEntry) {
  return (
    (r.result?.created ?? 0) + (r.result?.updated ?? 0) + "/" + r.totalRows
  );
}
function running(r: MachineImportEntry) {
  return ["validating", "committing"].includes(r.status);
}
function status(r: MachineImportEntry) {
  return running(r)
    ? "Đang xử lý"
    : r.status === "failed"
      ? "Thất bại"
      : r.status === "validated" || (r.status === "invalid" && r.validRows > 0)
        ? "Chưa ghi"
        : "Kết thúc";
}
export function MachineImportResults({ job }: { job?: string }) {
  const [result, setResult] = useState<MachineImportDetail | null>(null),
    [list, setList] = useState<MachineImportEntry[] | null>(null),
    [err, warn] = useState(""),
    [expanded, expand] = useState<number | null>(null);
  const router = useRouter();
  const confirm = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [revision, refresh] = useState(0);
  const eligible = list?.filter((r) => !running(r)).map((r) => r.id) ?? [];
  async function remove() {
    if (busy || !selected.length) return;
    setBusy(true);
    warn("");
    try {
      const response = await hideMachineImports(selected);
      if (!response.ok) {
        warn(response.error);
        return;
      }
      setList((old) => old?.filter((r) => !selected.includes(r.id)) ?? null);
      setSelected([]);
      refresh((n) => n + 1);
    } catch {
      warn("Không thể xóa lịch sử nhập máy.");
    } finally {
      confirm.current?.close();
      setBusy(false);
    }
  }
  useEffect(() => {
    let stopped = false,
      timer: ReturnType<typeof setTimeout>;
    async function load() {
      try {
        const response = job
          ? await machineImportDetail(job)
          : await machineImportHistory();
        if (stopped) return;
        if (!response.ok) {
          warn(response.error);
          return;
        }
        const data = response.data;
        if (Array.isArray(data)) setList(data);
        else setResult(data);
        if ((Array.isArray(data) ? data : [data]).some(running))
          timer = setTimeout(load, 2000);
      } catch {
        if (!stopped) warn("Không tải được kết quả import.");
      }
    }
    void load();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [job, revision]);
  const download = async () => {
    if (!job) return;
    try {
      const r = await machineImportErrors(job);
      if (!r.ok) {
        warn(r.error);
        return;
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob(
          [Uint8Array.from(atob(r.data.base64), (c) => c.charCodeAt(0))],
          {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          },
        ),
      );
      link.download = "import-errors-" + job + ".xlsx";
      link.click();
      URL.revokeObjectURL(link.href);
    } catch {
      warn("Không xuất được tệp lỗi.");
    }
  };
  const count = result?.rows.length ?? list?.length;
  const unknownTypes = result?.rows.filter(row => row.unrecognizedType).length ?? 0;
  const headers = job
    ? ["STT", "Kết quả", ...(unknownTypes ? ["Không cập nhật"] : []), ...(result?.fields.map((f) => f.header) ?? [])]
    : [
        "Bắt đầu",
        "Cập nhật",
        "Thành công",
        "Ghi đè",
        "Trạng thái",
        "Tiến độ",
        "Người thực hiện",
      ];
  return (
    <section className={`${styles.board} ${styles.historySection}`}>
      <header className={styles.importHeading}>
        <span>{job ? "Chi tiết" : "Lịch sử"} import Máy chấm công</span>
        <Link href={base}>
          <UploadSimple size={15} /> Import
        </Link>
        {result?.rows.some((r) => r.issues.length > 0) && (
          <button type="button" className={styles.textLink} onClick={download}>
            <Export size={15} /> Export lỗi
          </button>
        )}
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
      {err && (
        <p role="alert" className={styles.error}>
          {err}
        </p>
      )}
      {result?.issues.map((s, i) => (
        <p key={i} role="alert">
          {s}
        </p>
      ))}
      {count == null ? (
        !err && <p role="status">Đang tải…</p>
      ) : (
        <>
          <div className={styles.toolbar}>
            {selected.length
              ? "Đã chọn " + selected.length + " bản ghi"
              : count
                ? "Hiển thị 1 - " + count + " / " + count + " bản ghi"
                : "Không tìm thấy kết quả nào"}
          </div>
          <div className={styles.tableArea}>
            <div className={styles.tableShell}>
              <table
                className={`${css.grid} ${unknownTypes ? css.unrecognized : ""} ${job ? css.machineDetail : css.autoHistory + " " + css.machineHistory}`}
              >
                <thead>
                  <tr>
                    {!job && (
                      <th className={css.selectBatch}>
                        <input
                          type="checkbox"
                          aria-label={
                            eligible.length > 100
                              ? "Chọn 100 bản ghi đầu"
                              : "Chọn tất cả"
                          }
                          disabled={busy || !eligible.length}
                          checked={
                            !!eligible.length &&
                            eligible
                              .slice(0, 100)
                              .every((id) => selected.includes(id))
                          }
                          onChange={(e) =>
                            setSelected(
                              e.target.checked ? eligible.slice(0, 100) : [],
                            )
                          }
                        />
                      </th>
                    )}
                    {headers.map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list?.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => router.push(`/user/attendance/devices/import?job=${r.id}`)}
                    >
                      <td
                        className={css.selectBatch}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={
                            "Chọn lần nhập " + stamp(r.createdAt, true)
                          }
                          checked={selected.includes(r.id)}
                          disabled={
                            busy ||
                            running(r) ||
                            (selected.length >= 100 && !selected.includes(r.id))
                          }
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, r.id]
                                : selected.filter((id) => id !== r.id),
                            )
                          }
                        />
                      </td>
                      <td>
                        <Link
                          onClick={(e) => e.stopPropagation()}
                          href={`/user/attendance/devices/import?job=${r.id}`}
                        >
                          {stamp(r.createdAt)}
                        </Link>
                      </td>
                      <td>{stamp(r.updatedAt)}</td>
                      <td>{total(r)}</td>
                      <td>{r.result?.updated ?? 0}</td>
                      <td>{status(r)}</td>
                      <td>{running(r) ? "…" : "100%"}</td>
                      <td>{r.createdBy.displayName}</td>
                    </tr>
                  ))}
                  {result?.rows.map((r, i) => (
                    <tr key={r.row}>
                      <td>{i + 1}</td>
                      <td>
                        {r.issues.length ? (
                          <>
                            <button
                              className={`${css.failed} ${css.importFail}`}
                              type="button"
                              aria-expanded={expanded === i}
                              onClick={() => expand(expanded === i ? null : i)}
                            >
                              LỖI ({r.issues.length})
                            </button>
                            {expanded === i && (
                              <div className={css.messages}>
                                {r.issues.map((s, k) => (
                                  <p key={k}>+ {s}</p>
                                ))}
                              </div>
                            )}
                          </>
                        ) : result.status === "committed" ? (
                          <span className={css.importOk}>
                            {result.result?.updated ? "ĐÃ NHẬP" : "TẠO MỚI"}
                          </span>
                        ) : (
                          status(result)
                        )}
                      </td>
                      {unknownTypes > 0 && (
                        <td className={css.incomplete}>{r.unrecognizedType ? <span>1 cột</span> : "—"}</td>
                      )}
                      {result.fields.map((f) => (
                        <td key={f.key} className={css.codeError}>
                          {r.values[f.key]}
                          {f.key === "machineType" && r.unrecognizedType && <div>Không nhận diện được</div>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                {result && (
                  <tfoot>
                    <tr>
                      <td colSpan={headers.length}>
                        Người thực hiện: {result.createdBy.displayName} | Bắt
                        đầu: {stamp(result.createdAt, true)} | Kết thúc:{" "}
                        {stamp(result.updatedAt, true)} | Thời lượng:{" "}
                        {Number(
                          (
                            (Date.parse(result.updatedAt) -
                              Date.parse(result.createdAt)) /
                            60000
                          ).toFixed(2),
                        )}{" "}
                        phút | Thành công: {total(result)} bản ghi
                        {unknownTypes > 0 && ` | Không cập nhật: ${unknownTypes} ô ở ${unknownTypes} dòng do không nhận diện được giá trị trong file`}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
