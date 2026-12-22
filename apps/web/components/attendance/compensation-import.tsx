"use client";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import {
  compensationImports,
  importCompensation,
} from "@/lib/compensatory-actions";
import { readRows } from "@/lib/compensatory-import";
import { MachineSelect } from "./attendance-machine-select";
import { useImportFileNotice } from "./import-file-notice";
import { excelColumn } from "@/lib/attendance-device-import-format";
import { Plus, X } from "@/lib/icons";
import machine from "./attendance-machines.module.css";
import { displayDate } from "./days-off-ui";
import s from "./days-off.module.css";
import ui from "./leave-reports.module.css";

function ImportHistory() {
  const [result, setResult] =
    useState<Awaited<ReturnType<typeof compensationImports>>>();
  useEffect(() => {
    void compensationImports()
      .then(setResult)
      .catch(() => setResult({ ok: false, error: "Không tải được lịch sử." }));
  }, []);
  if (!result) return <p>Đang tải…</p>;
  if (!result.ok) return <p role="alert">{result.error}</p>;
  return (
    <div className={s.scroll}>
      <table className={s.grid}>
        <thead>
          <tr>
            {[
              "Ngày nhập",
              "Người nhập",
              "Tệp",
              "Loại",
              "Năm",
              "Dòng thay đổi",
            ].map((t) => (
              <th key={t}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {result.data.map(({ id, actorAccount, afterValue: v, createdAt }) => (
            <tr key={id}>
              <td>{new Date(createdAt).toLocaleString("vi-VN")}</td>
              <td>{actorAccount?.displayName || "--"}</td>
              <td>{v.file}</td>
              <td>{v.opening ? "Tồn đầu kỳ" : "Nghỉ bù"}</td>
              <td>{v.year}</td>
              <td>
                {v.changed}/{v.count}
              </td>
            </tr>
          ))}
          {!result.data.length && (
            <tr>
              <td colSpan={6} className={s.empty}>
                Chưa có lịch sử import.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
const fields = [
  { value: "code", label: "Mã nhân sự" },
  { value: "date", label: "Ngày" },
  { value: "hours", label: "Số giờ" },
  { value: "note", label: "Ghi chú" },
];
const columns = Array.from({ length: 702 }, (_, i) => ({
  value: excelColumn(i),
  label: excelColumn(i),
}));

export function CompensationImport({
  mode,
  year,
  close,
}: {
  mode: "import" | "opening" | "history";
  year: number;
  close: () => void;
}) {
  const router = useRouter();
  const missingFile = useImportFileNotice();
  const [mapping, setMapping] = useState([
    { field: "code", column: "A" },
    { field: "hours", column: "C" },
    { field: "date", column: "B" },
  ]);
  const change = (index: number, patch: { field?: string; column?: string }) =>
    setMapping((items) =>
      items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    );
  const [preview, setPreview] =
    useState<Awaited<ReturnType<typeof readRows>>>();
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  if (mode === "history")
    return (
      <main className={ui.page}>
        <div className={s.panel}>
          <h3>Lịch sử import nghỉ bù</h3>
          <ImportHistory />
          <div className={s.footer}>
            <button onClick={close}>Quay lại</button>
          </div>
        </div>
      </main>
    );
  return (
    <main className={ui.page}>
      <div className={s.panel}>
        <h3>Import bảng tổng hợp nghỉ bù</h3>
        <form
          className={s.form}
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              if (!preview) {
                if (
                  mapping.some((row) => !row.field || !row.column) ||
                  new Set(mapping.map((row) => row.field)).size !==
                    mapping.length ||
                  !["code", "date", "hours"].every((field) =>
                    mapping.some((row) => row.field === field),
                  )
                )
                  throw Error(
                    "Chọn đủ mã nhân sự, ngày, số giờ và không để trùng trường.",
                  );
                const form = new FormData(e.currentTarget);
                for (const row of mapping) form.set(row.field, row.column);
                setPreview(await readRows(form, year));
                return;
              }
              const result = await importCompensation({
                ...preview,
                opening: mode === "opening",
                year,
              });
              if (!result.ok) return setError(result.error);
              router.refresh();
              close();
            } catch (ex) {
              setError(
                ex instanceof Error ? ex.message : "Không thể nhập dữ liệu.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <strong>
            {mode === "opening" ? "Import tồn đầu kỳ" : "Import nghỉ bù"} năm{" "}
            {year}
          </strong>
          <span>
            {mode === "opening"
              ? "Điều chỉnh số dư đến số giờ trong tệp tại đầu ngày được chọn. Các phát sinh trong ngày và sau đó vẫn được tính."
              : "Số giờ được cộng vào quỹ. Nhập số âm để giảm."}
          </span>
          {!preview ? (
            <>
              <div className={s.fields}>
                <label>
                  Từ hàng
                  <input
                    name="from"
                    type="number"
                    defaultValue={2}
                    min={1}
                    required
                  />
                </label>
                <label>
                  Đến hàng
                  <input
                    name="to"
                    type="number"
                    min={1}
                    placeholder="Dòng cuối"
                  />
                </label>
              </div>
              <div className={machine.importFields}>
                <div className={machine.mappingRows}>
                  <div className={machine.mappingLabels}>
                    <span>Trường *</span>
                    <span>Cột *</span>
                  </div>
                  {mapping.map((row, index) => (
                    <div className={machine.mappingRow} key={index}>
                      <MachineSelect
                        searchable
                        disabled={busy}
                        label={"Trường dữ liệu " + (index + 1)}
                        placeholder="Trường dữ liệu"
                        options={fields}
                        value={row.field}
                        onChange={(field) => change(index, { field })}
                      />
                      <MachineSelect
                        searchable
                        disabled={busy}
                        label={"Cột " + (index + 1)}
                        placeholder="Cột"
                        options={columns}
                        value={row.column}
                        onChange={(column) => change(index, { column })}
                      />
                      <button
                        type="button"
                        className={machine.removeMapping}
                        disabled={busy}
                        aria-label={"Xóa ánh xạ " + (index + 1)}
                        onClick={() =>
                          setMapping((items) =>
                            items.filter((_, i) => i !== index),
                          )
                        }
                      >
                        <X size={18} />
                      </button>
                    </div>
                  ))}
                  {mapping.length < fields.length && (
                    <button
                      type="button"
                      className={machine.addMapping}
                      disabled={busy}
                      aria-label="Thêm ánh xạ cột"
                      onClick={() =>
                        setMapping((items) => [
                          ...items,
                          { field: "", column: "" },
                        ])
                      }
                    >
                      <Plus size={16} />
                    </button>
                  )}
                </div>
              </div>
              {missingFile.notice}
              <label>
                Đính kèm file excel .xlsx
                <input
                  type="file"
                  name="file"
                  accept=".xlsx"
                  required
                  disabled={busy}
                  onInvalid={missingFile.onInvalid}
                />
              </label>
              <span className={s.small}>
                Nhập tối đa 200 dòng từ trang tính đầu tiên. Ngày theo định dạng
                dd/mm/yyyy.
              </span>
            </>
          ) : (
            <div className={s.scroll}>
              {preview.file} · {preview.rows.length} dòng
              <table className={s.grid}>
                <thead>
                  <tr>
                    <th>Mã nhân sự</th>
                    <th>Ngày</th>
                    <th>Số giờ</th>
                    {mapping.some((row) => row.field === "note") && (
                      <th>Ghi chú</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((r, i) => (
                    <tr key={i}>
                      <td>{r.code}</td>
                      <td>{displayDate(r.date)}</td>
                      <td>{r.hours}</td>
                      {mapping.some((row) => row.field === "note") && (
                        <td>{r.note}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {error && (
            <span role="alert" className={s.error}>
              {error}
            </span>
          )}
          <footer className={s.footer}>
            <button type="submit" disabled={busy}>
              {preview ? "CẬP NHẬT" : "XEM TRƯỚC"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (preview) {
                  setPreview(undefined);
                  setError("");
                } else close();
              }}
            >
              HỦY BỎ
            </button>
          </footer>
        </form>
      </div>
    </main>
  );
}
