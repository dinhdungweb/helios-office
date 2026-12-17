"use client";

import { useRequestFormRules } from "./request-form-rules";
import { RequestDateField } from "./request-date-time-fields";
import { RequestSelectField, RequestTextArea } from "./request-fields";

import { useState } from "react";
import { RequestFormFooter, RequestFormHeading, today, useRequestSave } from "@/components/user/request-form-parts";
import type { RequestDetail, ResignationPayload } from "@/lib/request-format";

const daysUntil = (date: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today()}T00:00:00Z`)) / 86_400_000);

// LV-21: resignation. Approved, the last working day becomes the end date on the profile.
export function ResignationRequestCreateBoard({ request, loadError }: { request?: RequestDetail | null; loadError?: string }) {
  const initial = request?.payload as Partial<ResignationPayload> | undefined;
  const [lastWorkingDate, setLastWorkingDate] = useState(initial?.lastWorkingDate ?? today());
  const [reason, setReason] = useState(initial?.reason ?? "");
  const [handover, setHandover] = useState(initial?.handover ?? "");
  const { save, saving, error, setError, attachments } = useRequestSave("resignation", request, loadError);
  const notice = lastWorkingDate ? daysUntil(lastWorkingDate) : null;
  const submissionDate = request?.submittedAt
    ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(request.submittedAt))
    : today();

  const { descriptionRequired } = useRequestFormRules("resignation");

  const send = (submit: boolean) => {
    if (!lastWorkingDate) return setError("Hãy chọn ngày đến ngày làm việc cuối.");
    if (!reason.trim()) return setError("Hãy nhập lý do thôi việc.");
    save({ lastWorkingDate, reason: reason.trim(), handover: handover.trim() || undefined }, submit);
  };

  return (
    <main className="leave-create-page" aria-label={request ? `Sửa đơn ${request.code}` : "Tạo mới đơn xin thôi việc"}>
      <form
        className="leave-create-form"
        onSubmit={(event) => {
          event.preventDefault();
          send(true);
        }}
      >
        <section className="leave-create-section leave-create-section--resignation" aria-labelledby="resignation-general-title">
          <RequestFormHeading id="resignation-general-title" request={request} />

          <RequestSelectField label="Lý do thôi việc" value={reason} onValueChange={setReason} outlined required creatable placeholder="Chọn lý do…" options={["Thay đổi công ty", "Nhân viên không hòa đồng", "Chế độ đãi ngộ không tốt", "Không thông qua đào tạo", "Môi trường độc hại"].map((label) => ({value: label, label}))} />
          <div className="leave-create-grid leave-create-grid--resignation-dates">
            <RequestDateField label="Ngày nộp đơn" value={submissionDate} readOnly onValueChange={() => undefined} />
            <RequestDateField label="Ngày làm việc cuối" value={lastWorkingDate} readOnly onValueChange={() => undefined} />
            <RequestDateField label="Ngày thôi việc" value={new Date(Date.parse(`${lastWorkingDate}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)} min={new Date(Date.parse(`${today()}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)} onValueChange={(value) => { if (value) setLastWorkingDate(new Date(Date.parse(`${value}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)); }} required />
          </div>

          {notice !== null && <p className="request-limit-note">Báo trước {Math.max(0, notice)} ngày đến ngày làm việc cuối.</p>}
          <RequestTextArea label="Mô tả" required={descriptionRequired} value={handover} onValueChange={setHandover} placeholder="Nhập mô tả" />
        </section>

        <RequestFormFooter attachments={attachments} saving={saving} onDraft={() => send(false)} request={request} error={error} />
      </form>
    </main>
  );
}
