"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { UploadSimple, Export } from "@/lib/icons";
import {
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
  }, [job]);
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
  const headers = job
    ? ["STT", "Kết quả", ...(result?.fields.map((f) => f.header) ?? [])]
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
    <section className={styles.board}>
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
            {count
              ? "Hiển thị 1 - " + count + " / " + count + " bản ghi"
              : "Không tìm thấy kết quả nào"}
          </div>
          <div className={styles.tableArea}>
            <div className={styles.tableShell}>
              <table className={css.grid}>
                <thead>
                  <tr>
                    {headers.map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {list?.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link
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
                              className={css.failed}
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
                          result.result?.updated ? (
                            "ĐÃ NHẬP"
                          ) : (
                            "TẠO MỚI"
                          )
                        ) : (
                          status(result)
                        )}
                      </td>
                      {result.fields.map((f) => (
                        <td key={f.key}>{r.values[f.key]}</td>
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
