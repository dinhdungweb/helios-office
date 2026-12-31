"use client";

import { useAttendanceRequest } from "./attendance-request-context";
import { useRequestFormRules } from "./request-form-rules";
import { useEffect, useState } from "react";
import { Plus, X } from "@/lib/icons";
import { changeShiftLabel, changeShiftOption, type RequestDetail, type ShiftChangePayload, type ShiftExchangeOptions } from "@/lib/request-format";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { shiftExchangeOptionsAction } from "@/lib/request-actions";
import { RequestDateField } from "./request-date-time-fields";
import { RequestSelectField, RequestTextArea } from "./request-fields";
import { RequestFormFooter, RequestFormHeading, today, useDayOptions, useRequestSave } from "./request-form-parts";

type Row = { key: number; date: string; exchangeDate: string; fromShiftId?: string; toShiftIds: string[] };
const dayOptions = [
  { value: "off", label: "Nghỉ tuần" },
  { value: "cancel", label: "Nghỉ thường/Hủy ca" },
  { value: "auto", label: "Tự động lấy ca" }
];
const modes = [{ value: "self", label: "Chính mình" }, { value: "colleague", label: "Người khác" }];

function ShiftChangeRow({ row, index, mode, colleagueId, onColleagueChange, update, remove, multiple }: {
  multiple: boolean; row: Row; index: number; mode: string; colleagueId: string; onColleagueChange: (value: string) => void;
  update: (patch: Partial<Row>) => void; remove?: () => void;
}) {
  const { options, error } = useDayOptions(row.date);
  const paired = mode === "colleague" || Boolean(row.exchangeDate && row.exchangeDate !== row.date);
  const target = mode === "colleague" ? colleagueId : "";
  const key = paired && row.exchangeDate ? `${row.exchangeDate}:${target}` : "";
  const [result, setResult] = useState<{ key: string; data?: ShiftExchangeOptions; error?: string }>();
  useEffect(() => {
    if (!key) return;
    let active = true;
    shiftExchangeOptionsAction(row.exchangeDate, target).then((result) => {
      if (active) setResult(result.ok ? { key, data: result.data } : { key, error: result.error });
    });
    return () => { active = false; };
  }, [key, row.exchangeDate, target]);
  const exchange = result?.key === key ? result : undefined;
  const scheduled = options?.scheduledShifts ?? (options?.shift ? [options.shift] : []);
  const sourceId = row.fromShiftId ?? options?.shift?.id;
  const choices = (options?.shifts ?? []).filter(shift => !scheduled.some(other => other.id === shift.id));
  return <>
    <div className={`leave-create-grid request-shift-change-row${mode === "colleague" ? " is-colleague" : ""}`}>
      <RequestDateField label="Ngày cần đổi" value={row.date} required ariaLabel={`Ngày cần đổi, dòng ${index + 1}`} onValueChange={(date) => update({ date, fromShiftId: undefined, toShiftIds: [], exchangeDate: row.exchangeDate === row.date ? date : row.exchangeDate })} />
      {paired ? (
        <label className="leave-field leave-field--readonly"><span>Ca cần đổi <strong>*</strong></span><input value={options ? changeShiftLabel(options.shift) : ""} readOnly /></label>
      ) : (
        <RequestSelectField label="Ca cần đổi" ariaLabel={`Ca cần đổi, dòng ${index + 1}`} required
          value={sourceId ?? ""} placeholder="Chọn ca"
          options={scheduled.map(shift => ({ value: shift.id, label: changeShiftLabel(shift) }))}
          onValueChange={(fromShiftId) => update({ fromShiftId, toShiftIds: [] })} />
      )}
      <RequestDateField label="Ngày đổi" readOnly={multiple} value={multiple ? row.date : row.exchangeDate} required={mode === "colleague"} ariaLabel={`Ngày đổi, dòng ${index + 1}`} onValueChange={(exchangeDate) => update({exchangeDate})} />
      {mode === "colleague" && <RequestSelectField label="Đổi với nhân sự" value={colleagueId} onValueChange={onColleagueChange} required placeholder="Chọn người cần đổi" options={(exchange?.data?.people ?? result?.data?.people ?? []).map(({id, fullName, code}) => ({ value: id, label: `${fullName} · ${code}` }))} />}
      {paired ? (
        <label className="leave-field leave-field--readonly"><span>Ca muốn làm <strong>*</strong></span><input value={exchange?.data && (mode !== "colleague" || colleagueId) ? changeShiftLabel(exchange.data.shift) : ""} readOnly /></label>
      ) : (
        <div className="leave-field request-change-targets">
          <span>Ca muốn làm <strong>*</strong></span>
          <AssignmentMultiSelect shifts plainList label={multiple ? `Ca muốn làm, dòng ${index + 1}` : "Ca muốn làm"}
            disabled={!options} value={row.toShiftIds}
            options={[...(scheduled.length > 1 ? [] : dayOptions), ...choices.map(changeShiftOption)]}
            onChange={toShiftIds => update({ toShiftIds, fromShiftId: sourceId })} />
        </div>
      )}
      <button className="icon-button leave-row-remove" type="button" aria-label={`Xóa dòng đổi ca ${index + 1}`} onClick={remove} disabled={!remove}><X size={18} aria-hidden="true" /></button>
    </div>
    {(error || exchange?.error) && <p className="leave-preview-error" role="alert">{error || exchange?.error}</p>}
    {!paired && options && !options.shift && <p className="leave-preview-error" role="alert">Ngày cần đổi chưa được phân ca. Hãy chọn ngày có ca làm việc.</p>}
    {paired && scheduled.length > 1 && <p className="leave-preview-error" role="alert">Chỉ hoán đổi một cặp ca. Ngày có nhiều ca cần đổi từng ca trên lịch của mình.</p>}
  </>;
}

export function ShiftChangeRequestCreateBoard({ request, loadError }: { request?: RequestDetail | null; loadError?: string }) {
  const selectedDate = useAttendanceRequest()?.date ?? today();
  const initial = request?.payload as Partial<ShiftChangePayload> | undefined;
  const [rows, setRows] = useState<Row[]>(() => (initial?.entries?.length ? initial.entries : [initial]).map((entry, key) => ({
    key, date: entry?.date ?? selectedDate, exchangeDate: entry?.exchange?.date ?? entry?.date ?? selectedDate,
    fromShiftId: entry?.fromShift?.id,
    toShiftIds: entry?.exchange ? [] : (entry?.toShifts ?? (entry?.toShift ? [entry.toShift] : [])).map(shift => shift.id)
  })));
  const [mode, setMode] = useState(initial?.exchange?.employeeName ? "colleague" : "self");
  const [colleagueId, setColleagueId] = useState(initial?.exchange?.employeeName ? initial.exchange.employeeId : "");
  const [reason, setReason] = useState(initial?.reason ?? "");
  const { save, saving, error, setError, attachments } = useRequestSave("shift_change", request, loadError);
  const paired = mode === "colleague" || rows.some((row) => row.exchangeDate && row.exchangeDate !== row.date);
  const { descriptionRequired } = useRequestFormRules("shift_change");
  function send(submit: boolean) {
    if (mode === "colleague" && !colleagueId) return setError("Hãy chọn đồng nghiệp cần đổi ca.");
    const entries = rows.map((row) => {
      const direct = mode === "self" && (!row.exchangeDate || row.exchangeDate === row.date);
      return {
        date: row.date,
        fromShiftId: direct ? row.fromShiftId : undefined,
        toShiftIds: direct ? row.toShiftIds : undefined,
        exchangeDate: direct ? undefined : row.exchangeDate,
        colleagueId: mode === "colleague" ? colleagueId : undefined
      };
    });
    if (entries.some(entry => !entry.date || (!entry.exchangeDate && !entry.toShiftIds?.length))) return setError("Hãy chọn ngày và ca muốn làm cho từng dòng.");
    if (submit && entries.some(entry => !entry.exchangeDate && !entry.fromShiftId)) return setError("Ngày cần đổi chưa được phân ca. Hãy chọn ngày có ca làm việc.");
    save(rows.length === 1 ? { ...entries[0], reason: reason.trim() || undefined } : { entries, reason: reason.trim() || undefined }, submit);
  }
  return <main className="leave-create-page" aria-label={request ? `Sửa đơn ${request.code}` : "Tạo mới đơn đổi ca"}>
    <form className="leave-create-form" onSubmit={(event) => { event.preventDefault(); send(true); }}>
      <section className="leave-create-section leave-create-section--shift" aria-labelledby="shift-change-heading">
        <RequestFormHeading id="shift-change-heading" request={request} />
        <div className="request-compact-field"><RequestSelectField label="Kiểu đổi ca" outlined value={mode} options={modes} placeholder="Chọn kiểu đổi ca" onValueChange={(mode) => { setMode(mode); setRows((rows) => rows.slice(0, 1)); setError(null); }} /></div>
        {rows.map((row, index) => <ShiftChangeRow key={row.key} row={row} index={index} multiple={rows.length > 1} mode={mode} colleagueId={colleagueId} onColleagueChange={setColleagueId} update={(patch) => setRows((rows) => rows.map((item) => item.key === row.key ? {...item, ...patch} : item))} remove={rows.length > 1 ? () => setRows((rows) => rows.filter((item) => item.key !== row.key)) : undefined} />)}
        <button className="leave-add-time" type="button" aria-label="Thêm dòng đổi ca" disabled={rows.length >= 10 || Boolean(paired)} title={paired ? "Mỗi đơn hoán đổi gồm một cặp ca. Tạo đơn riêng cho cặp tiếp theo." : undefined} onClick={() => setRows((rows) => [...rows, { key: Math.max(...rows.map(({key}) => key)) + 1, date: rows.at(-1)!.date, exchangeDate: rows.at(-1)!.date, toShiftIds: [] }])}><Plus size={18} aria-hidden="true" /></button>
        {mode === "colleague" && <p className="request-limit-note request-colleague-note">Đồng nghiệp xác nhận ca đổi trước khi đơn chuyển sang quy trình duyệt.</p>}
        <RequestTextArea value={reason} onValueChange={setReason} required={descriptionRequired} />
      </section>
      <RequestFormFooter attachments={attachments} saving={saving} onDraft={() => send(false)} request={request} error={error} />
    </form>
  </main>;
}
