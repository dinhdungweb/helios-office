"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Plus, X } from "@/lib/icons";
import { saveWorkRegimeReasonsAction } from "@/lib/request-actions";
import type { WorkRegimeReason } from "@/lib/request-format";

type ReasonRow = WorkRegimeReason & { key: number };
const numericFields = [{ key: "late", label: "Đi muộn" }, { key: "early", label: "Về sớm" }, { key: "total", label: "Tổng" }] as const;

export function WorkRegimeReasonsBoard({ reasons, loadError }: { reasons: WorkRegimeReason[]; loadError: string | null }) {
  const [rows, setRows] = useState<ReasonRow[]>(reasons.map((reason, key) => ({ ...reason, key })));
  const [notice, setNotice] = useState<{ error: boolean; message: string } | null>(loadError ? { error: true, message: loadError } : null);
  const [saving, startSaving] = useTransition();

  function update(key: number, patch: Partial<WorkRegimeReason>) {
    setRows((current) => current.map((row) => row.key === key ? { ...row, ...patch } : row));
  }

  return (
    <main className="leave-create-page">
      <form className="leave-create-form" onSubmit={(event) => {
        event.preventDefault();
        startSaving(async () => {
          const result = await saveWorkRegimeReasonsAction(rows.map(({ code, label, late, early, total }) => ({ code, label, late, early, total })));
          setNotice(result.ok ? { error: false, message: "Đã lưu danh mục lý do." } : { error: true, message: result.error });
        });
      }}>
        <section className="leave-create-section leave-create-section--wide">
          <h2>Hạn mức theo lý do</h2>
          <p className="leave-type-hint">Nhập hạn mức theo phút mỗi ngày. Đơn xin linh hoạt dùng hạn mức tổng.</p>
          {rows.map((row) => (
            <div key={row.key} className="leave-create-grid work-regime-settings-row">
              <label className="leave-field">
                <span>Mã lý do</span>
                <input value={row.code} required pattern="[a-z][a-z0-9_\-]{0,39}" maxLength={40} onChange={(event) => update(row.key, { code: event.target.value })} />
              </label>
              <label className="leave-field">
                <span>Tên lý do</span>
                <input value={row.label} required maxLength={120} onChange={(event) => update(row.key, { label: event.target.value })} />
              </label>
              {numericFields.map(({ key, label }) => (
                <label className="leave-field" key={key}>
                  <span>{label}</span>
                  <input type="number" required min={key === "total" ? 1 : 0} max={720} value={row[key]} onChange={(event) => update(row.key, { [key]: Number(event.target.value) })} />
                </label>
              ))}
              <button type="button" className="icon-button leave-row-remove" aria-label={`Bỏ lý do ${row.label || row.key + 1}`} onClick={() => setRows((current) => current.filter(({ key }) => key !== row.key))}>
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          ))}
          <button className="leave-add-time" type="button" aria-label="Thêm lý do" disabled={rows.length >= 50} onClick={() =>
            setRows((current) => [...current, { key: Math.max(-1, ...current.map(({ key }) => key)) + 1, code: "", label: "", late: 0, early: 0, total: 60 }])
          }><Plus size={18} aria-hidden="true" /></button>
          {notice && <p className={notice.error ? "leave-save-error" : "leave-preview"} role={notice.error ? "alert" : "status"}>{notice.message}</p>}
        </section>
        <footer className="leave-create-actionbar">
          <button className="primary-button" disabled={saving || Boolean(loadError)} type="submit">Lưu cấu hình</button>
          <Link className="secondary-button" href="/user/requests/new?type=work-regime">Về form tạo đơn</Link>
        </footer>
      </form>
    </main>
  );
}
