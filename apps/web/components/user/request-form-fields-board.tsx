"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Plus, X } from "@/lib/icons";
import { saveRequestFormFieldsAction } from "@/lib/request-actions";
import { REQUEST_FORM_SLUG, type RequestFormField } from "@/lib/request-format";
import { RequestSelectField } from "./request-fields";

type Row = Omit<RequestFormField, "options"> & { id: number; choices: string };
const kinds = [
  { value: "text", label: "Văn bản" },
  { value: "number", label: "Số" },
  { value: "date", label: "Ngày" },
  { value: "choice", label: "Danh sách lựa chọn" }
];

export function RequestFormFieldsBoard({ type, types, fields, loadError }: {
  type: string;
  types: Array<{ type: string; label: string }>;
  fields: RequestFormField[];
  loadError?: string;
}) {
  const [rows, setRows] = useState<Row[]>(fields.map(({ options, ...field }, id) => ({ ...field, id, choices: options.join("\n") })));
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(loadError ? { ok: false, text: loadError } : null);
  const [saving, startSaving] = useTransition();
  function update(id: number, patch: Partial<Row>) {
    setRows((current) => current.map((row) => row.id === id ? { ...row, ...patch } : row));
    setMessage(null);
  }
  return (
    <main className="leave-create-page">
      <form className="leave-create-form" onSubmit={(event) => {
        event.preventDefault();
        startSaving(async () => {
          const result = await saveRequestFormFieldsAction(type, rows.map(({ key, label, kind, required, choices }) => (
            { key, label, kind, required, options: kind === "choice" ? choices.split("\n").map((value) => value.trim()).filter(Boolean) : [] }
          )));
          setMessage(result.ok ? { ok: true, text: "Đã lưu trường tùy biến." } : { ok: false, text: result.error });
        });
      }}>
        <section className="leave-create-section leave-create-section--wide">
          <nav className="request-field-types" aria-label="Chọn loại đơn">
            {types.map((item) => (
              <Link key={item.type} className={item.type === type ? "primary-button" : "secondary-button"} aria-current={item.type === type ? "page" : undefined}
                href={{ pathname: "/user/requests/settings/form-fields", query: { type: item.type } }}>{item.label}</Link>
            ))}
          </nav>
          {rows.map((row, index) => (
            <div className="request-field-definition" key={row.id}>
              <div className="leave-create-grid request-field-definition-row">
                <label className="leave-field"><span>Mã trường</span><input required pattern="[a-z][a-z0-9_\-]{0,39}" maxLength={40} value={row.key} onChange={(event) => update(row.id, { key: event.currentTarget.value })} /></label>
                <label className="leave-field"><span>Nhãn hiển thị</span><input required maxLength={120} value={row.label} onChange={(event) => update(row.id, { label: event.currentTarget.value })} /></label>
                <RequestSelectField label="Kiểu dữ liệu" options={kinds} value={row.kind} placeholder="Chọn kiểu" onValueChange={(kind) => update(row.id, { kind: kind as Row["kind"] })} />
                <label className="request-targets-multiple"><input type="checkbox" checked={row.required} onChange={(event) => update(row.id, { required: event.currentTarget.checked })} /> Bắt buộc</label>
                <button type="button" className="icon-button leave-row-remove" aria-label={`Bỏ trường ${row.label || index + 1}`} onClick={() => setRows((current) => current.filter(({ id }) => id !== row.id))}><X size={16} aria-hidden="true" /></button>
              </div>
              {row.kind === "choice" && (
                <label className="leave-field leave-simple-description">
                  <span>Mỗi lựa chọn một dòng</span>
                  <textarea value={row.choices} required maxLength={3630} onChange={(event) => update(row.id, { choices: event.currentTarget.value })} />
                </label>
              )}
            </div>
          ))}
          <button type="button" className="leave-add-time" aria-label="Thêm trường" disabled={saving || rows.length >= 20} onClick={() =>
            setRows((current) => [...current, { id: Math.max(-1, ...current.map(({ id }) => id)) + 1, key: "", label: "", kind: "text", required: false, choices: "" }])
          }><Plus size={18} aria-hidden="true" /></button>
          {message && <p role={message.ok ? "status" : "alert"} className={message.ok ? "leave-preview" : "leave-save-error"}>{message.text}</p>}
        </section>
        <footer className="leave-create-actionbar request-form-actionbar">
          <button className="primary-button" type="submit" disabled={saving || Boolean(loadError)}>Lưu cấu hình</button>
          <Link className="secondary-button" href={{ pathname: "/user/requests/new", query: { type: REQUEST_FORM_SLUG[type] } }}>Về form tạo đơn</Link>
        </footer>
      </form>
    </main>
  );
}
