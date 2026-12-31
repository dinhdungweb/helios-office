"use client";

import { useEffect, useState } from "react";
import { UploadSimple, PlusCircle, X } from "@/lib/icons";
import { FormSelect } from "@/components/ui/form-controls";
import { importLocationsAction, locationImportHistoryAction } from "@/lib/attendance-location-actions";
import type { LocationTargets, LocationImportLog, LocationImportSummary } from "@/lib/attendance-location-api";
import { ddnsLabel, headers, mandatory, type PlaceKind } from "@/lib/attendance-place-format";
import type { readPlaceWorkbook } from "@/lib/attendance-place-workbook";
import s from "./attendance-places.module.css";

const columnName = (n: number): string =>
  n > 26 ? columnName(Math.floor((n - 1) / 26)) + String.fromCharCode(65 + ((n - 1) % 26)) : String.fromCharCode(64 + n);
type Sheet = Awaited<ReturnType<typeof readPlaceWorkbook>>;
type Pair = { field: number; col: number };
type Props = { kind: PlaceKind; targets: LocationTargets; history: boolean; close: () => void; refresh: () => void };

function Summary({ summary }: { summary: LocationImportSummary }) {
  return (
    <section className={s.summary} aria-live="polite">
      <h3>{summary.fileName}</h3>
      <p>
        Thành công {summary.created}/{summary.total} · Lỗi {summary.total - summary.created}
      </p>
      <table>
        <thead>
          <tr>
            <th>Hàng</th>
            <th>Mã</th>
            <th>Kết quả</th>
          </tr>
        </thead>
        <tbody>
          {summary.results.map((row) => (
            <tr key={row.row}>
              <td>{row.row}</td>
              <td>{row.code || "—"}</td>
              <td>{row.error || "Thành công"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function PlaceImport({ kind, targets, history, close, refresh }: Props) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [sheet, setSheet] = useState<Sheet>(),
    [name, setName] = useState("");
  const [first, setFirst] = useState("2"),
    [last, setLast] = useState("");
  const [pairs, setPairs] = useState<Pair[]>([{ field: -1, col: 0 }]);
  const [summary, setSummary] = useState<LocationImportSummary>();
  const [logs, setLogs] = useState<LocationImportLog[]>();
  const fields = headers[kind].slice(0, 8);
  if (kind === "wifi") fields.push(ddnsLabel);
  useEffect(() => {
    if (!history) return;
    let live = true;
    void locationImportHistoryAction()
      .then((list) => {
        if (live) setLogs(list.filter((log) => log.afterValue.kind === kind));
      })
      .catch(() => {
        if (live) setError("Không tải được lịch sử import.");
      });
    return () => {
      live = false;
    };
  }, [history, kind]);
  async function load(f: File) {
    setName(f.name);
    setSheet(undefined);
    setError("");
    setBusy(true);
    try {
      if (!f.name.toLowerCase().endsWith(".xlsx") || f.size > 5 * 1024 * 1024) throw new Error("Chọn file .xlsx tối đa 5 MB.");
      const { readPlaceWorkbook } = await import("@/lib/attendance-place-workbook");
      setSheet(await readPlaceWorkbook(await f.arrayBuffer()));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không đọc được file Excel.");
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    if (busy) return;
    if (!sheet) {
      setError("Đính kèm file excel .xlsx trước khi cập nhật.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (pairs.some((p) => p.field < 0 || !p.col) || new Set(pairs.map((p) => p.field)).size !== pairs.length)
        throw new Error("Chọn đủ trường và cột, mỗi trường một lần.");
      const { placeImportRows } = await import("@/lib/attendance-place-workbook");
      const rows = placeImportRows(
        sheet,
        kind,
        targets,
        Number(first),
        last ? Number(last) : undefined,
        fields.map((_, i) => pairs.find((p) => p.field === i)?.col ?? 0)
      );
      setSummary(await importLocationsAction(kind, name, Number(first), rows));
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không nhập được dữ liệu. Kiểm tra lịch sử trước khi thử lại.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.importer}>
      {error ? (
        <p role="alert" className={s.error}>
          {error}
        </p>
      ) : null}
      {summary ? (
        <Summary summary={summary} />
      ) : history ? (
        <div className={s.tableWrap}>
          {logs?.length ? (
            <table>
              <thead>
                <tr>
                  <th>Tên file</th>
                  <th>Ngày tạo</th>
                  <th>Tổng số</th>
                  <th>Thành công</th>
                  <th>Lỗi</th>
                </tr>
              </thead>
              <tbody>
                {logs?.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <button className={s.link} onClick={() => setSummary(log.afterValue)}>
                        {log.afterValue.fileName}
                      </button>
                    </td>
                    <td>{new Date(log.createdAt).toLocaleString("vi-VN")}</td>
                    <td>{log.afterValue.total}</td>
                    <td>{log.afterValue.created}</td>
                    <td>{log.afterValue.total - log.afterValue.created}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}
          {!logs?.length && !error ? <p className={s.empty}>{logs ? "Không tìm thấy kết quả nào" : "Đang tải…"}</p> : null}
        </div>
      ) : (
        <>
          <p>Chú ý: Chọn các trường dữ liệu tương ứng từ file excel bạn có để thực hiện import hàng loạt</p>
          <label className={s.upload}>
            Đính kèm file excel .xlsx
            <UploadSimple size={16} />
            <input
              type="file"
              accept=".xlsx"
              aria-label="Đính kèm file excel .xlsx"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void load(file);
                e.target.value = "";
              }}
            />
          </label>
          {name && (
            <div className={s.attachment}>
              <span title={name}>{name}</span>
              <button
                type="button"
                className={s.icon}
                aria-label="Gỡ tệp"
                disabled={busy}
                onClick={() => {
                  setSheet(undefined);
                  setName("");
                  setError("");
                }}
              >
                <X size={18} />
              </button>
            </div>
          )}
          <details open>
            <summary>Thông tin hàng, cột</summary>
            <div className={s.bounds}>
              <label>
                <span>Từ hàng</span>
                <input
                  aria-label="Từ hàng"
                  type="number"
                  min={1}
                  value={first}
                  onChange={(e) => setFirst(e.target.value)}
                  placeholder="đầu tiên"
                />
              </label>
              <label>
                <span>Đến hàng</span>
                <input
                  aria-label="Đến hàng"
                  type="number"
                  min={1}
                  value={last}
                  onChange={(e) => setLast(e.target.value)}
                  placeholder="cuối cùng"
                />
              </label>
            </div>
            {pairs.map((p, i) => {
              const patch = (part: Partial<Pair>) =>
                setPairs((prev) => prev.map((row, j) => (j === i ? { ...row, ...part } : row)));
              return (
                <div key={i} className={s.mapping}>
                  <div>
                    <span>
                      Trường <b>*</b>
                    </span>
                    <FormSelect
                      floating
                      ariaLabel={"Trường " + (i + 1)}
                      menuLabel="Trường dữ liệu"
                      placeholder="Trường dữ liệu"
                      value={p.field < 0 ? "" : String(p.field)}
                      options={fields.map((text, n) => ({
                        label: text + (mandatory[kind].includes(n) && !(kind === "wifi" && n === 3 && pairs.some(p => p.field === 8)) ? " *" : ""),
                        value: String(n)
                      }))}
                      onValueChange={(v) => patch({ field: v === "" ? -1 : Number(v) })}
                    />
                  </div>
                  <div>
                    <span>
                      Cột <b>*</b>
                    </span>
                    <FormSelect
                      floating
                      ariaLabel={"Cột " + (i + 1)}
                      menuLabel="Cột"
                      placeholder="Cột"
                      value={p.col ? String(p.col) : ""}
                      options={Array.from({ length: Math.min(702, Math.max(26, sheet?.columnCount ?? 0)) }, (_, n) => ({
                        label: columnName(n + 1),
                        value: String(n + 1)
                      }))}
                      onValueChange={(v) => patch({ col: Number(v) })}
                    />
                  </div>
                  <button
                    type="button"
                    className={s.icon}
                    aria-label="Xóa dòng"
                    onClick={() => setPairs(pairs.filter((_, n) => n !== i))}
                  >
                    <X size={16} />
                  </button>
                </div>
              );
            })}
            {pairs.length < fields.length ? (
              <button className={s.icon} aria-label="Thêm dòng" onClick={() => setPairs([...pairs, { field: -1, col: 0 }])}>
                <PlusCircle size={24} />
              </button>
            ) : null}
          </details>
        </>
      )}
      <footer className={s.footer}>
        {!history && !summary ? (
          <button type="button" disabled={busy} className="primary-button" onClick={() => void submit()}>
            {busy ? "Đang xử lý…" : "Cập nhật"}
          </button>
        ) : null}
        <button
          type="button"
          disabled={busy}
          className="secondary-button"
          onClick={() => (summary && history ? setSummary(undefined) : close())}
        >
          {summary || history ? "Quay lại" : "Hủy bỏ"}
        </button>
      </footer>
    </div>
  );
}
