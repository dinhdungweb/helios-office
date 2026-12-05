"use client";

import { RequestDateField, RequestTimeField } from "./request-date-time-fields";
import { RequestSelectField, RequestTextArea } from "./request-fields";
import { RequestOvertimeTerms } from "./request-overtime-terms";
import { RequestOvertimeAllowance } from "./request-overtime-allowance";

import { useState } from "react";
import { RequestFormFooter, RequestFormHeading, today, useDayOptions, useRequestSave } from "@/components/user/request-form-parts";
import { Plus, X } from "@/lib/icons";
import { formatHours, shiftLabel, type OvertimePayload, type RequestDetail } from "@/lib/request-format";

function spanMinutes(fromTime: string, toTime: string) {
  if (!fromTime || !toTime) return 0;
  const [fh, fm] = fromTime.split(":").map(Number);
  const [th, tm] = toTime.split(":").map(Number);
  const start = fh * 60 + fm;
  let end = th * 60 + tm;
  if (end <= start) end += 1440;
  return end - start;
}

type OvertimeRow = { key: number; date: string; fromTime: string; toTime: string; rowReason?: string; attendanceLocation?: string; attendancePosition?: string; note?: string };
type Terms = { compensationMode: "work" | "leave"; attendanceCloseRequested: boolean };

function OvertimeRangeFields({ row, index, remove, update, terms, onTermsChange }: {
  terms: Terms;
  onTermsChange: (value: Terms) => void;
  row: OvertimeRow;
  index: number;
  remove?: () => void;
  update: (patch: Partial<OvertimeRow>) => void;
}) {
  const { options, error } = useDayOptions(row.date);

  return (
    <>
      <div className="request-overtime-table"><div className="leave-create-grid leave-create-grid--overtime-details">
        <RequestDateField label="Ngày làm thêm" value={row.date} onValueChange={(value) => update({ date: value })} ariaLabel={`Ngày làm thêm, khoảng ${index + 1}`} required />
        <RequestTimeField label="Từ giờ" value={row.fromTime} onValueChange={(value) => update({ fromTime: value })} ariaLabel={`Từ giờ, khoảng ${index + 1}`} required />
        <RequestTimeField label="Đến giờ" value={row.toTime} onValueChange={(value) => update({ toTime: value })} ariaLabel={`Đến giờ, khoảng ${index + 1}`} required />
        <RequestOvertimeAllowance date={row.date} inline />
        <label className="leave-field leave-field--readonly">
          <span>Ca làm việc</span>
          <input value={options?.shift ? shiftLabel(options.shift) : options ? "Không có ca" : ""} readOnly />
        </label>
        <RequestSelectField label="Lý do" options={[]} placeholder="Chọn lý do" creatable value={row.rowReason ?? ""} onValueChange={(rowReason) => update({rowReason})} />
        <RequestOvertimeTerms value={terms} onChange={onTermsChange} inline />
        <RequestSelectField label="Địa điểm chấm công" options={[]} placeholder="Chọn địa điểm" creatable maxLength={300} value={row.attendanceLocation ?? ""} onValueChange={(attendanceLocation) => update({attendanceLocation})} />
        <RequestSelectField label="Vị trí chấm công" options={[]} placeholder="Chọn vị trí" creatable maxLength={300} value={row.attendancePosition ?? ""} onValueChange={(attendancePosition) => update({attendancePosition})} />
        <label className="leave-field"><span>Ghi chú</span><input value={row.note ?? ""} maxLength={1000} onChange={(event) => update({note: event.target.value})} /></label>
        <button className="icon-button leave-row-remove" type="button" aria-label={`Xóa khoảng làm thêm ${index + 1}`} disabled={!remove} onClick={remove}>
          <X size={18} weight="duotone" aria-hidden="true" />
        </button>
      </div></div>
      {error && <p className="leave-preview-error" role="alert">{error}</p>}
    </>
  );
}

// LV-18: overtime. Whether it is weekday / day off / holiday overtime comes from the schedule on the
// server; the form shows the shift of the day so the hours can be picked outside it.
export function OvertimeRequestCreateBoard({ request, loadError }: { request?: RequestDetail | null; loadError?: string }) {
  const initial = request?.payload as Partial<OvertimePayload> | undefined;
  const [rows, setRows] = useState<OvertimeRow[]>(() => initial?.ranges?.length
    ? initial.ranges.map((range, key) => ({ key, ...range }))
    : [{ key: 0, date: initial?.date ?? today(), fromTime: initial?.fromTime ?? "", toTime: initial?.toTime ?? "" }]);
  const [reason, setReason] = useState(initial?.reason ?? "");
  const [terms, setTerms] = useState<{ compensationMode: "work" | "leave"; attendanceCloseRequested: boolean }>(() => ({
    compensationMode: initial?.compensatory ? "leave" : "work", attendanceCloseRequested: Boolean(initial?.attendanceCloseRequested)
  }));
  const { save, saving, error, setError, attachments } = useRequestSave("overtime", request, loadError);
  const minutes = rows.reduce((total, row) => total + spanMinutes(row.fromTime, row.toTime), 0);

  const send = (submit: boolean) => {
    if (rows.some((row) => !row.date || !row.fromTime || !row.toTime)) return setError("Hãy nhập đủ ngày, giờ bắt đầu và giờ kết thúc của từng khoảng làm thêm.");
    save({ ranges: rows.map(({ key: _key, ...range }) => range), reason: reason.trim() || undefined, ...terms }, submit);
  };

  return (
    <main className="leave-create-page" aria-label={request ? `Sửa đơn ${request.code}` : "Tạo mới đơn làm thêm"}>
      <form
        className="leave-create-form"
        onSubmit={(event) => {
          event.preventDefault();
          send(true);
        }}
      >
        <section className="leave-create-section leave-create-section--full" aria-labelledby="overtime-general-title">
          <RequestFormHeading id="overtime-general-title" request={request} />

          {rows.map((row, index) => (
            <OvertimeRangeFields
              key={row.key}
              row={row}
              index={index} terms={terms} onTermsChange={setTerms}
              update={(patch) => setRows((current) => current.map((item) => item.key === row.key ? { ...item, ...patch } : item))}
              remove={rows.length > 1 ? () => setRows((current) => current.filter((item) => item.key !== row.key)) : undefined}
            />
          ))}
          <button
            className="leave-add-time"
            type="button"
            aria-label="Thêm khoảng làm thêm"
            disabled={rows.length >= 10}
            onClick={() => setRows((current) => {
              const last = current[current.length - 1];
              return [...current, { key: Math.max(...current.map((item) => item.key)) + 1, date: last.date, fromTime: "", toTime: "" }];
            })}
          >
            <Plus size={18} weight="duotone" aria-hidden="true" />
          </button>
          <p className="leave-type-hint">{minutes > 0 ? `Thời lượng: ${formatHours(Math.round((minutes / 60) * 100) / 100)} · ` : ""}Giờ làm thêm phải nằm ngoài ca. Giờ kết thúc nhỏ hơn giờ bắt đầu nghĩa là làm qua nửa đêm.</p>

          <RequestTextArea value={reason} onValueChange={setReason} required />
        </section>

        <RequestFormFooter attachments={attachments} saving={saving} onDraft={() => send(false)} request={request} error={error} />
      </form>
    </main>
  );
}
