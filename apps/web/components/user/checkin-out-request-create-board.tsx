"use client";

import { useAttendanceRequest } from "./attendance-request-context";
import { useRequestFormRules } from "./request-form-rules";
import { RequestDateField, RequestTimeField } from "./request-date-time-fields";
import { RequestCatalogField } from "./request-catalog-field";
import { RequestSelectField, RequestTextArea } from "./request-fields";

import { Plus, X } from "@/lib/icons";
import { useState } from "react";
import { RequestFormFooter, RequestFormHeading, today, useDayOptions, useRequestSave } from "@/components/user/request-form-parts";
import { formatTime, shiftLabel, type CheckinOutPayload, type RequestDetail } from "@/lib/request-format";

const entryOptions = [
  { value: "in", label: "Vào" },
  { value: "out", label: "Ra" },
];

// LV-20: explanation of a missing or wrong check-in / check-out. Approved, the times count as punches
// of that work date and the day is recalculated.
export function CheckinOutRequestCreateBoard({ request, loadError }: { request?: RequestDetail | null; loadError?: string }) {
  const selectedDate = useAttendanceRequest()?.date ?? today();
  const initial = request?.payload as Partial<CheckinOutPayload> | undefined;
  const [date, setDate] = useState(initial?.date ?? selectedDate);
  const [checkIn, setCheckIn] = useState(initial?.checkIn ?? "");
  const [checkOut, setCheckOut] = useState(initial?.checkOut ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [reason, setReason] = useState<{ id?: string; name: string; fined?: boolean } | undefined>(initial?.reason ? { id: initial.reasonId, name: initial.reason, fined: initial.fined } : undefined);
  const [revision, setRevision] = useState(0);
  const { options, error: optionsError } = useDayOptions(date, true, revision);
  // As in 1Office: a fine applies until the chosen reason says otherwise.
  const fined = reason ? reason.fined : true;
  const { save, saving, error, setError, attachments } = useRequestSave("checkin_out", request, loadError);

  const { descriptionRequired } = useRequestFormRules("checkin_out");

  const send = (submit: boolean) => {
    if (!(entry !== "out" && checkIn) && !(entry !== "in" && checkOut)) return setError("Hãy nhập giờ vào, giờ ra hoặc cả hai cần giải trình.");
    if (!reason) return setError("Hãy chọn lý do checkin/out.");
    save({ date, checkIn: entry !== "out" ? checkIn || undefined : undefined, checkOut: entry !== "in" ? checkOut || undefined : undefined, reasonId: reason.id, reason: reason.name, description: description.trim() || undefined }, submit);
  };

  const recorded = options?.recorded;
  const [entry, setEntry] = useState(() => initial?.checkIn && initial?.checkOut ? "both" : initial?.checkOut ? "out" : "in");

  return (
    <main className="leave-create-page" aria-label={request ? `Sửa đơn ${request.code}` : "Tạo mới đơn checkin/out"}>
      <form
        className="leave-create-form"
        onSubmit={(event) => {
          event.preventDefault();
          send(true);
        }}
      >
        <section className="leave-create-section leave-create-section--wide" aria-labelledby="checkin-general-title">
          <RequestFormHeading id="checkin-general-title" request={request} />

          {(entry === "both" ? ["in", "out"] : [entry]).map((kind, index) => (
            <div className="leave-create-grid leave-create-grid--checkin-details" key={kind}>
              <RequestDateField label="Ngày" value={date} max={today()} onValueChange={setDate} ariaLabel={`Ngày checkin/out, dòng ${index + 1}`} required />
              <RequestTimeField label="Giờ" value={kind === "in" ? checkIn : checkOut} required onValueChange={kind === "in" ? setCheckIn : setCheckOut} ariaLabel={kind === "in" ? "Giờ vào" : "Giờ ra"} />
              <RequestSelectField label="Loại chốt" options={entryOptions} placeholder="Chọn loại chốt" value={kind} onValueChange={(next) => {
                if (entry === "both") { setError("Mỗi ngày gồm tối đa một giờ vào và một giờ ra."); return; }
                setEntry(next);
              }} />
              <label className="leave-field leave-field--readonly"><span>Ca</span><input value={options?.shift ? shiftLabel(options.shift) : options ? "Không có ca" : ""} readOnly /></label>
              <RequestCatalogField label="Lý do" ariaLabel={`Lý do checkin/out, dòng ${index + 1}`} kind="checkin" placeholder="Chọn lý do" required limits choices={options?.checkinReasons} current={reason}
                allowCreate={options?.canCreateOvertimeReason} onChange={setReason} onCreated={() => setRevision((value) => value + 1)} />
              <label className="leave-field leave-field--readonly"><span>Phạt tiền</span><input readOnly value={fined ? "Có" : "Không"} title="Theo Lý do checkin/out đã chọn." /></label>
              <button type="button" className="icon-button leave-row-remove" aria-label={`Xóa dòng chốt ${index + 1}`} disabled={entry !== "both"} onClick={() => setEntry(kind === "in" ? "out" : "in")}><X size={18} aria-hidden="true" /></button>
            </div>
          ))}
          <button type="button" className="leave-add-time" aria-label="Thêm dòng chốt" disabled={entry === "both"} onClick={() => setEntry("both")}><Plus size={18} aria-hidden="true" /></button>
          {recorded && <p className="request-limit-note">Đã ghi nhận: Vào {formatTime(recorded.checkIn) || "—"} · Ra {formatTime(recorded.checkOut) || "—"}</p>}
          {optionsError ? <p className="leave-preview-error" role="alert">{optionsError}</p> : null}
          <p className="leave-type-hint">Chỉ nhập giờ cần bổ sung hoặc sửa. Với ca đêm, giờ ra trước giờ vào ca được tính sang ngày hôm sau.</p>

          <RequestTextArea value={description} onValueChange={setDescription} required={descriptionRequired} />
        </section>

        <RequestFormFooter attachments={attachments} saving={saving} onDraft={() => send(false)} request={request} error={error} />
      </form>
    </main>
  );
}
