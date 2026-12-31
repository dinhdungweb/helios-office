"use client";

import { useAttendanceRequest } from "./attendance-request-context";
import { useRequestFormRules } from "./request-form-rules";
import Link from "next/link";
import { useState } from "react";
import type { RequestDetail, WorkRegimeReason } from "@/lib/request-format";
import { RequestDateField, RequestTimeField } from "./request-date-time-fields";
import { RequestSelectField, RequestTextArea } from "./request-fields";
import { RequestFormFooter, RequestFormHeading, today, useRequestSave } from "./request-form-parts";

type FormValues = { reasonCode: string; flexible: boolean; fromDate: string; toDate: string; late: number; early: number; total: number; reason: string };

function DurationField({ label, minutes, onChange, required }: {
  label: string;
  minutes: number;
  onChange: (minutes: number) => void;
  required?: boolean;
}) {
  const value = minutes > 0
    ? `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`
    : "";
  return <RequestTimeField label={label} value={value} required={required} onValueChange={(time) => {
    const [hours, rest] = time.split(":").map(Number);
    onChange(time ? hours * 60 + rest : 0);
  }} />;
}

export function WorkRegimeRequestCreateBoard({ reasons, canManage, request, loadError }: {
  reasons: WorkRegimeReason[];
  canManage: boolean;
  request?: RequestDetail | null;
  loadError?: string;
}) {
  const calendar = useAttendanceRequest();
  const selectedDate = calendar?.date ?? today();
  const initial = request?.payload as Partial<FormValues> | undefined;
  const [form, setForm] = useState<FormValues>(() => ({
    reasonCode: initial?.reasonCode ?? "", flexible: initial?.flexible ?? false,
    fromDate: initial?.fromDate ?? selectedDate, toDate: initial?.toDate ?? selectedDate,
    late: initial?.late ?? 0, early: initial?.early ?? 0, total: initial?.total ?? 0,
    reason: initial?.reason ?? ""
  }));
  const { save, saving, error, setError, attachments } = useRequestSave("work_regime", request, loadError);
  const selected = reasons.find(({ code }) => code === form.reasonCode);

  function set(patch: Partial<FormValues>) {
    setForm((current) => ({ ...current, ...patch }));
  }

  const { descriptionRequired } = useRequestFormRules("work_regime");

  function send(submit: boolean) {
    if (!selected) return setError("Hãy chọn lý do.");
    if (submit && !form.flexible) {
      if (selected.late > 0 && !form.late) return setError("Hãy nhập thời gian đi muộn.");
      if (selected.early > 0 && !form.early) return setError("Hãy nhập thời gian về sớm.");
    }
    const duration = form.flexible ? form.total : form.late + form.early;
    if (!duration) return setError("Hãy nhập thời lượng làm theo chế độ.");
    if (duration > selected.total || (!form.flexible && (form.late > selected.late || form.early > selected.early))) {
      return setError(`Lý do này cho phép đi muộn tối đa ${selected.late} phút, về sớm ${selected.early} phút và tổng cộng ${selected.total} phút.`);
    }
    save({ ...form, late: form.flexible ? 0 : form.late, early: form.flexible ? 0 : form.early, total: duration }, submit);
  }

  return (
    <main className="leave-create-page" aria-label="Đơn làm theo chế độ">
      <form className="leave-create-form" onSubmit={(event) => { event.preventDefault(); send(true); }}>
        <section className="leave-create-section leave-create-section--compact" aria-labelledby="work-regime-heading">
          <RequestFormHeading id="work-regime-heading" request={request} />
          <RequestSelectField label="Lý do" ariaLabel="Lý do làm theo chế độ" placeholder={reasons.length ? "Chọn lý do" : "Chưa có lý do được cấu hình"}
            required disabled={reasons.length === 0} value={form.reasonCode} outlined
            options={reasons.map(({ code, label, late, early, total }) => ({
              value: code, label, description: `Đi muộn ${late} · về sớm ${early} · tổng ${total} phút`
            }))}
            onValueChange={(reasonCode) => set({ reasonCode, late: 0, early: 0, total: 0 })}
          />
          <label className="request-targets-multiple">
            <input type="checkbox" checked={form.flexible} onChange={(event) => set({ flexible: event.target.checked })} />
            Thời gian linh hoạt
          </label>
          <div className="leave-create-grid leave-create-grid--pair">
            <RequestDateField label="Từ ngày" required value={form.fromDate} onValueChange={(fromDate) => {
              set({ fromDate, toDate: fromDate > form.toDate ? fromDate : form.toDate });
            }} />
            <RequestDateField label="Đến ngày" required min={form.fromDate} value={form.toDate} onValueChange={(toDate) => set({ toDate })} />
          </div>
          {form.flexible ? (
            <DurationField label="Thời gian linh hoạt (giờ:phút)" minutes={form.total} onChange={(total) => set({ total })} required />
          ) : (
            <div className="request-regime-rows">
              {(!selected || selected.late > 0) && <div className="leave-create-grid leave-create-grid--pair">
                <label className="leave-field leave-field--readonly"><span>Chế độ <strong>*</strong></span><input readOnly value="Đi muộn" /></label>
                <DurationField label="Thời gian đi muộn" minutes={form.late} onChange={(late) => set({ late })} required />
              </div>}
              {selected && selected.early > 0 && <div className="leave-create-grid leave-create-grid--pair">
                <label className="leave-field leave-field--readonly"><span>Chế độ <strong>*</strong></span><input readOnly value="Về sớm" /></label>
                <DurationField label="Thời gian về sớm" minutes={form.early} onChange={(early) => set({ early })} required />
              </div>}
            </div>
          )}
          {selected && <p className="request-limit-note">Tối đa {selected.total} phút mỗi ngày · Đi muộn {selected.late} phút · Về sớm {selected.early} phút</p>}
          <RequestTextArea required={descriptionRequired} value={form.reason} onValueChange={(reason) => set({ reason })} />
          {canManage && !calendar && <Link className="request-settings-link" href={{ pathname: "/user/requests/settings/work-regime-reasons" }}>Cài đặt lý do và thời lượng</Link>}
        </section>
        <RequestFormFooter attachments={attachments} saving={saving} disabled={reasons.length === 0} onDraft={() => send(false)} request={request} error={error} />
      </form>
    </main>
  );
}
