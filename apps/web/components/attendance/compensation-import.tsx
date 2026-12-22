"use client";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { compensationImports, importCompensation } from "@/lib/compensatory-actions";
import { readRows } from "@/lib/compensatory-import";
import { displayDate } from "./days-off-ui";
import s from "./days-off.module.css";
import ui from "./leave-reports.module.css";

function ImportHistory() {
  const [result, setResult] = useState<Awaited<ReturnType<typeof compensationImports>>>();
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
            {["Ngày nhập", "Người nhập", "Tệp", "Loại", "Năm", "Dòng thay đổi"].map((t) => (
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
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof readRows>>>();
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
                setPreview(await readRows(new FormData(e.currentTarget), year));
                return;
              }
              const result = await importCompensation({ ...preview, opening: mode === "opening", year });
              if (!result.ok) return setError(result.error);
              router.refresh();
              close();
            } catch (ex) {
              setError(ex instanceof Error ? ex.message : "Không thể nhập dữ liệu.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <strong>
            {mode === "opening" ? "Import tồn đầu kỳ" : "Import nghỉ bù"} năm {year}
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
                  <input name="from" type="number" defaultValue={2} min={1} required />
                </label>
                <label>
                  Đến hàng
                  <input name="to" type="number" min={1} placeholder="Dòng cuối" />
                </label>
              </div>
              <div className={s.fields}>
                {[
                  ["Mã nhân sự", "code", "A"],
                  ["Số giờ", "hours", "C"],
                  ["Ngày", "date", "B"],
                ].map(([label, name, value]) => (
                  <label key={name}>
                    {label} · Cột *
                    <input name={name} defaultValue={value} pattern="[A-Za-z]{1,2}" maxLength={2} required />
                  </label>
                ))}
              </div>
              <label>
                Đính kèm file excel .xlsx
                <input type="file" name="file" accept=".xlsx" required />
              </label>
              <span className={s.small}>
                Nhập tối đa 200 dòng từ trang tính đầu tiên. Ngày theo định dạng dd/mm/yyyy.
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
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((r, i) => (
                    <tr key={i}>
                      <td>{r.code}</td>
                      <td>{displayDate(r.date)}</td>
                      <td>{r.hours}</td>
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
