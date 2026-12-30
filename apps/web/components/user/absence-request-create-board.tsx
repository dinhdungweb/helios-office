"use client";

import { useAttendanceRequest } from "./attendance-request-context";
import { useRequestFormRules } from "./request-form-rules";
import { RequestDateField, RequestTimeField } from "./request-date-time-fields";
import { RequestSelectField, RequestTextArea } from "./request-fields";

import { useState } from "react";
import { RequestFormFooter, RequestFormHeading, today, useDayOptions, useRequestSave } from "@/components/user/request-form-parts";
import { Plus, X } from "@/lib/icons";
import { formatHours, type AbsencePayload, type RequestDetail } from "@/lib/request-format";

type Row = { selected?:string; key: number; date: string; fromTime: string; toTime: string };

const absenceReasons = [
  { value: "personal", label: "Việc riêng" },
  { value: "company", label: "Việc công ty" }
];

const minutesOf = (row: Row) => {
  if (!row.fromTime || !row.toTime) return 0;
  const [fh, fm] = row.fromTime.split(":").map(Number);
  const [th, tm] = row.toTime.split(":").map(Number);
  return Math.max(0, th * 60 + tm - (fh * 60 + fm));
};

// LV-17: time out during working hours. Company business counts as worked; personal time out
// comes off the hours worked. Lateness / leaving early inside the approved time is not a violation.
export function AbsenceRequestCreateBoard({ request, loadError }: { request?: RequestDetail | null; loadError?: string }) {
  const selectedDate = useAttendanceRequest()?.date ?? today();
  const initial = request?.payload as Partial<AbsencePayload> | undefined;
  const {options,error:optionsError}=useDayOptions(selectedDate);
  const [rows, setRows] = useState<Row[]>(
    initial?.ranges?.length ? initial.ranges.map((range, index) => ({ key: index, ...range, selected:range.reasonId??range.kind??initial.kind })) : [{ key: 0, date: selectedDate, fromTime: "", toTime: "" }]
  );
  const choices = options?.absenceReasons??[];
  const reasons = [...absenceReasons,...choices.map(choice=>({value:choice.id,label:choice.name,
    description:choice.maximum?"Tối đa: "+choice.maximum+" Lần / "+({week:"Tuần",month:"Tháng",year:"Năm"})[choice.period]:"Không giới hạn"}))];
  const paid=(row:Row)=>choices.find(choice=>choice.id===row.selected)?.paid??(row.selected==="company");
  const close=(row:Row)=>choices.find(choice=>choice.id===row.selected)?.requiredPunches??false;
  const [reason, setReason] = useState(initial?.reason ?? "");
  const { save, saving, error, setError, attachments } = useRequestSave("absence", request, loadError);
  const total = rows.reduce((sum, row) => sum + minutesOf(row), 0);

  const update = (key: number, patch: Partial<Row>) => setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));

  const { descriptionRequired } = useRequestFormRules("absence");

  const send = (submit: boolean) => {
    if(rows.some(row=>!reasons.some(reason=>reason.value===row.selected)))return setError("Hãy chọn lý do đang áp dụng cho từng dòng vắng mặt.");
    if(rows.some(row=>!row.date||!row.fromTime||!row.toTime))return setError("Hãy nhập đủ ngày và giờ cho từng dòng vắng mặt.");
    const ranges = rows.map(row=>({date:row.date,fromTime:row.fromTime,toTime:row.toTime,
      ...(row.selected==="personal"||row.selected==="company"?{kind:row.selected}:{reasonId:row.selected})}));
    if (ranges.length === 0) return setError("Hãy nhập ít nhất một khoảng vắng mặt (ngày, từ giờ, đến giờ).");
    save({ kind:rows.every(paid)?"company":"personal", ranges, reason: reason.trim() || undefined }, submit);
  };

  return (
    <main className="leave-create-page" aria-label={request ? `Sửa đơn ${request.code}` : "Tạo mới đơn vắng mặt"}>
      <form
        className="leave-create-form"
        onSubmit={(event) => {
          event.preventDefault();
          send(true);
        }}
      >
        <section className="leave-create-section leave-create-section--wide" aria-labelledby="absence-general-title">
          <RequestFormHeading id="absence-general-title" title="Thông tin đơn" request={request} />

          {optionsError&&<p role="alert" className="form-error">{optionsError}</p>}
          {rows.map((row, index) => (
            <div className="leave-create-grid leave-create-grid--absence-details" key={row.key}>
              <RequestDateField label="Ngày vắng mặt" value={row.date} onValueChange={(value) => update(row.key, { date: value })} ariaLabel={`Ngày vắng mặt, dòng ${index + 1}`} required />
              <RequestTimeField label="Vắng mặt từ" value={row.fromTime} onValueChange={(value) => update(row.key, { fromTime: value })} ariaLabel={`Vắng mặt từ, dòng ${index + 1}`} required />
              <RequestTimeField label="Vắng mặt đến" value={row.toTime} onValueChange={(value) => update(row.key, { toTime: value })} ariaLabel={`Vắng mặt đến, dòng ${index + 1}`} required />
              <RequestDateField label="Đến ngày" value={row.date} readOnly onValueChange={() => undefined} />
              <RequestSelectField label="Lý do" ariaLabel={`Lý do vắng mặt, dòng ${index + 1}`} options={reasons} value={row.selected??""} onValueChange={(selected) => update(row.key,{selected})} placeholder="Chọn lý do" required />
              <label className="leave-field leave-field--readonly">
                <span>Tính công</span>
                <input value={row.selected?paid(row)?"Có":"Không":""} readOnly />
              </label>
              <RequestSelectField label="Yêu cầu chốt" disabled value={row.selected?close(row)?"yes":"no":""} placeholder="Yêu cầu chốt" options={[{value:"no",label:"Không"},{value:"yes",label:"Có"}]} onValueChange={()=>undefined} />
              <button
                className="icon-button leave-row-remove"
                type="button"
                aria-label={`Xoá dòng vắng mặt ${index + 1}`}
                disabled={rows.length === 1}
                onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}
              >
                <X size={18} weight="duotone" aria-hidden="true" />
              </button>
            </div>
          ))}

          <button
            className="leave-add-time"
            type="button"
            aria-label="Thêm dòng vắng mặt"
            disabled={rows.length >= 10}
            onClick={() => setRows((current) => [...current, { key: Math.max(...current.map((row) => row.key)) + 1, date: current.at(-1)?.date ?? today(), fromTime: "", toTime: "" }])}
          >
            <Plus size={18} weight="duotone" aria-hidden="true" />
          </button>
          <p className="leave-type-hint">Tổng thời gian: {formatHours(Math.round((total / 60) * 100) / 100)}. Mỗi dòng là một khoảng vắng mặt trong ca.</p>

          <RequestTextArea value={reason} onValueChange={setReason} required={descriptionRequired} />
        </section>

        <RequestFormFooter attachments={attachments} saving={saving} onDraft={() => send(false)} request={request} error={error} />
      </form>
    </main>
  );
}
