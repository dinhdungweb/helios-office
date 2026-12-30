"use client";

import { useAttendanceRequest } from "./attendance-request-context";
import { useRequestFormRules } from "./request-form-rules";
import { RequestDateField } from "./request-date-time-fields";
import { CollapseButton } from "./collapse-button";
import { RequestDescription } from "./request-description";
import { RequestOvertimeTerms } from "./request-overtime-terms";
import { RequestSelectField, RequestTextArea } from "./request-fields";

import { useState } from "react";
import { Plus, X } from "@/lib/icons";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { minuteLabel, shiftLabel, type RequestDetail } from "@/lib/request-format";
import { RequestFormFooter, RequestFormHeading, today, useDayOptions, useRequestSave } from "./request-form-parts";

type Row = { key: number; date: string; shiftId: string; shiftIds?: string[]; rowReason?: string };
// LV-28 theo Trial: ô Ca của đơn đăng ký ca chọn được nhiều ca và ba lựa chọn của form Phân ca.
const specialShifts = [
  { value: "off", label: "Nghỉ tuần" },
  { value: "cancel", label: "Nghỉ thường/Hủy ca" },
  { value: "auto", label: "Tự động lấy ca" }
];
type ShiftPlanType = "shift_extension" | "shift_registration";
type RegistrationMode = "range" | "fixed";
const registrationModes = [
  { value: "fixed", label: "Theo ngày cố định" },
  { value: "range", label: "Theo khoảng ngày" }
];

function ShiftPlanFields({ row, index, update, remove, type, editableDate, terms, onTermsChange, fixedPunches }: {
  fixedPunches?: boolean;
  terms?: { compensationMode: "work" | "leave"; attendanceCloseRequested: boolean };
  onTermsChange?: (value: { compensationMode: "work" | "leave"; attendanceCloseRequested: boolean }) => void;
  row: Row;
  index: number;
  update: (patch: Partial<Row>) => void;
  remove?: () => void;
  type: ShiftPlanType;
  editableDate: boolean;
}) {
  const { options, error } = useDayOptions(row.date, true);
  const extension = type === "shift_extension";
  return (
    <>
      <div className={`leave-create-grid leave-create-grid--shift-plan${extension ? " is-extension" : editableDate ? " is-fixed" : ""}`}>
        <RequestDateField label={extension ? "Ngày tăng ca" : "Ngày"} value={row.date} readOnly={!editableDate} required={editableDate} ariaLabel={`Ngày, dòng ${index + 1}`} onValueChange={(value) => update({ date: value })} />
        {extension && (
          <label className="leave-field leave-field--readonly">
            <span>Ca liên quan</span>
            <input readOnly value={options?.shift ? shiftLabel(options.shift) : options ? "Không có ca" : ""} />
          </label>
        )}
        {extension ? (
          <RequestSelectField label="Ca tăng" ariaLabel={`Ca, dòng ${index + 1}`} options={(options?.shifts ?? []).map((shift) => ({ value: shift.id, label: shiftLabel(shift) }))} placeholder="Chọn ca" value={row.shiftId} onValueChange={(shiftId) => update({ shiftId })} required />
        ) : (
          <div className="leave-field">
            <span>Ca</span>
            <AssignmentMultiSelect shifts label={`Ca, dòng ${index + 1}`} value={row.shiftIds ?? []} onChange={(shiftIds) => update({ shiftIds })} options={[
              ...specialShifts,
              ...(options?.shifts ?? []).map((shift) => ({ value: shift.id, label: shift.name, description: `${shift.code} ${minuteLabel(shift.startMinute)} - ${minuteLabel(shift.endMinute)}` })),
              ...(row.shiftIds ?? []).filter((id) => !specialShifts.some(({ value }) => value === id) && !options?.shifts.some((shift) => shift.id === id)).map((id) => ({ value: id, label: options ? "Ca không còn áp dụng" : "Đang tải…" }))
            ]} />
          </div>
        )}
        {extension && terms && onTermsChange && <RequestOvertimeTerms value={terms} onChange={onTermsChange} fixedPunches={fixedPunches} inline closeLabel="Yêu cầu chốt" />}
        {extension && <RequestSelectField label="Lý do" ariaLabel={`Lý do tăng ca, dòng ${index + 1}`} value={row.rowReason ?? ""}
          onValueChange={(rowReason) => update({ rowReason })} required creatable maxLength={1000}
          options={Array.from(new Set(options?.overtimeReasons?.map(({ name }) => name))).map((name) => ({ value: name, label: name }))}
          placeholder="Chọn lý do" />}
        {editableDate && (
          <button type="button" className="icon-button leave-row-remove" aria-label={`Xóa dòng ${index + 1}`} disabled={!remove} onClick={remove}>
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {error && <p className="leave-preview-error" role="alert">{error}</p>}
    </>
  );
}

export function ShiftPlanRequestCreateBoard({ type, request, loadError }: { type: ShiftPlanType; request?: RequestDetail | null; loadError?: string }) {
  const selectedDate = useAttendanceRequest()?.date ?? today();
  const initial = request?.payload as { entries?: Omit<Row, "key">[]; reason?: string; registrationMode?: RegistrationMode } | undefined;
  const [rows, setRows] = useState<Row[]>(() => {
    if (!initial?.entries?.length) return [{ key: 0, date: selectedDate, shiftId: "", ...(type === "shift_registration" ? { shiftIds: [] } : {}) }];
    if (type !== "shift_registration") return initial.entries.map((entry, key) => ({ key, ...entry }));
    const dates = [...new Set(initial.entries.map(({ date }) => date))];
    return dates.map((date, key) => ({ key, date, shiftId: "", shiftIds: initial.entries!.filter((entry) => entry.date === date).map(({ shiftId }) => shiftId) }));
  });
  const [reason, setReason] = useState(initial?.reason ?? "");
  const { descriptionRequired, extensionPunchMode } = useRequestFormRules(type);
  const fixedPunches = extensionPunchMode === "always" ? true : extensionPunchMode === "never" ? false : undefined;
  const [terms, setTerms] = useState<{ compensationMode: "work" | "leave"; attendanceCloseRequested: boolean }>(() => ({
    compensationMode: request?.payload.compensatory ? "leave" : "work",
    attendanceCloseRequested: fixedPunches ?? (request ? Boolean(request.payload.attendanceCloseRequested) : extensionPunchMode === "default_yes")
  }));
  const [formatted, setFormatted] = useState(request?.payload.descriptionFormat === "markdown");
  const [from, setFrom] = useState(rows[0].date);
  const [to, setTo] = useState(rows[rows.length - 1].date);
  const [mode, setMode] = useState<RegistrationMode>(() => {
    const span = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
    return initial?.registrationMode ?? (span === rows.length ? "range" : "fixed");
  });
  const { save, saving, error, setError, attachments } = useRequestSave(type, request, loadError);
  const extension = type === "shift_extension";

  function selectDates(start: string, end: string) {
    setFrom(start);
    setTo(end);
    if (!start || !end) return;
    const first = Date.parse(start);
    const last = Date.parse(end);
    if (last < first || last - first >= 10 * 86_400_000) {
      setError("Hãy chọn khoảng theo thứ tự và tối đa 10 ngày.");
      return;
    }
    setError(null);
    setRows((current) => Array.from({ length: Math.round((last - first) / 86_400_000) + 1 }, (_, key) => {
      const date = new Date(first + key * 86_400_000).toISOString().slice(0, 10);
      return { key, date, shiftId: "", shiftIds: current.find((row) => row.date === date)?.shiftIds ?? [] };
    }));
  }

  function send(submit: boolean) {
    if (!extension && mode === "range" && (!from || !to || Date.parse(to) - Date.parse(from) >= 10 * 86_400_000 || to < from)) return setError("Hãy chọn khoảng theo thứ tự và tối đa 10 ngày.");
    if (rows.some(({ date, shiftId, shiftIds }) => !date || (extension ? !shiftId : !shiftIds?.length))) return setError("Hãy chọn ngày và ca cho từng dòng.");
    if (submit && extension && rows.some(({ rowReason }) => !rowReason?.trim())) return setError("Hãy chọn lý do cho từng ca tăng.");
    if (!extension && new Set(rows.map(({ date }) => date)).size !== rows.length) return setError("Mỗi ngày chỉ nhập một dòng. Chọn các ca của ngày đó trong cùng ô Ca.");
    save({
      entries: extension
        ? rows.map(({ date, shiftId, rowReason }) => ({ date, shiftId, rowReason }))
        : rows.flatMap(({ date, shiftIds = [] }) => shiftIds.map((shiftId) => ({ date, shiftId }))),
      reason: reason.trim() || undefined,
      ...(extension ? { ...terms, descriptionFormat: formatted ? "markdown" : undefined } : { registrationMode: mode })
    }, submit);
  }

  const editableDate = extension || mode === "fixed";
  const detail = (
    <>
      {rows.map((row, index) => (
        <ShiftPlanFields key={row.key} row={row} index={index} type={type} editableDate={editableDate} terms={terms} onTermsChange={setTerms} fixedPunches={fixedPunches !== undefined} update={(patch) => setRows((current) =>
          current.map((item) => item.key === row.key ? { ...item, ...patch } : item)
        )} remove={rows.length > 1 ? () => setRows((current) => current.filter((item) => item.key !== row.key)) : undefined} />
      ))}
      {editableDate && (
        <button type="button" className="leave-add-time" aria-label={extension ? "Thêm ca tăng" : "Thêm ngày đăng ký"} disabled={rows.length >= 10} onClick={() =>
          setRows((current) => [...current, { key: Math.max(...current.map(({ key }) => key)) + 1, date: current[current.length - 1].date, shiftId: "", ...(extension ? {} : { shiftIds: [] }) }])
        }>
          <Plus size={18} aria-hidden="true" />
        </button>
      )}
    </>
  );

  return (
    <main className="leave-create-page" aria-label={extension ? "Đơn tăng ca" : "Đơn đăng ký ca"}>
      <form className="leave-create-form" onSubmit={(event) => { event.preventDefault(); send(true); }}>
        <section className={`leave-create-section ${extension ? "leave-create-section--full" : "leave-create-section--compact"}`} aria-labelledby="shift-plan-heading">
          <RequestFormHeading id="shift-plan-heading" request={request} />
          {extension ? (
            <>
              {detail}
              <RequestDescription value={reason} onChange={setReason} formatted={formatted} onFormat={() => setFormatted(true)} required={descriptionRequired} />
            </>
          ) : (
            <>
              <RequestSelectField label="Kiểu đăng ký" options={registrationModes} placeholder="Chọn kiểu đăng ký" value={mode} outlined required onValueChange={(next) => {
                if (next === mode) return;
                setMode(next === "fixed" ? "fixed" : "range");
                setError(null);
                if (next === "range") {
                  const dates = rows.map(({ date }) => date).sort();
                  selectDates(dates[0], dates[dates.length - 1]);
                }
              }} />
              {mode === "range" && (
                <div className="leave-create-grid leave-create-grid--pair">
                  <RequestDateField label="Từ ngày" value={from} required onValueChange={(value) => selectDates(value, to < value ? value : to)} />
                  <RequestDateField label="Đến ngày" min={from} value={to} required onValueChange={(value) => selectDates(from, value)} />
                </div>
              )}
            </>
          )}
        </section>
        {!extension && (
          <section className="leave-create-section leave-create-section--compact" aria-labelledby="registration-detail-heading">
            <header className="leave-create-section-header">
              <CollapseButton className="leave-create-collapse" label="Chi tiết đăng ký ca" />
              <h2 id="registration-detail-heading">Chi tiết đăng ký ca</h2>
            </header>
            {detail}
            <RequestTextArea value={reason} onValueChange={setReason} required={descriptionRequired} />
          </section>
        )}
        <RequestFormFooter attachments={attachments} saving={saving} onDraft={() => send(false)} request={request} error={error} />
      </form>
    </main>
  );
}
