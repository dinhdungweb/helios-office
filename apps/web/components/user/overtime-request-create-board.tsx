"use client";

import { useAttendanceRequest } from "./attendance-request-context";
import { useRequestFormRules } from "./request-form-rules";
import { AssignmentMultiSelect } from "@/components/hcns/assignment-multi-select";
import { RequestDateField, RequestTimeField } from "./request-date-time-fields";
import { RequestTextArea } from "./request-fields";
import { OvertimeReasonField } from "./overtime-reason-field";
import { RequestOvertimeTerms } from "./request-overtime-terms";
import { RequestOvertimeAllowance } from "./request-overtime-allowance";

import { useState } from "react";
import { RequestFormFooter, RequestFormHeading, today, useDayOptions, useRequestSave } from "@/components/user/request-form-parts";
import { Plus, X } from "@/lib/icons";
import { formatHours, shiftLabel, type OvertimePayload, type RequestDetail } from "@/lib/request-format";

function spanMinutes(fromTime: string, toTime: string, breaks: { fromTime: string; toTime: string }[] = []) {
  if (!fromTime || !toTime) return 0;
  const [fh, fm] = fromTime.split(":").map(Number);
  const [th, tm] = toTime.split(":").map(Number);
  const start = fh * 60 + fm;
  let end = th * 60 + tm;
  if (end <= start) end += 1440;
  const minutes = (text: string) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3));
  const cuts = breaks.flatMap(row => {
    const from = minutes(row.fromTime), to = minutes(row.toTime);
    return [-1440, 0, 1440].map(day => [day + from, day + to + (to < from ? 1440 : 0)]);
  }).sort(([a], [b]) => a - b);
  let cursor = start, total = end - start;
  for (const [from, to] of cuts) {
    total -= Math.max(0, Math.min(end, to) - Math.max(cursor, from));
    cursor = Math.max(cursor, to);
  }
  return total;
}

type OvertimeRow = Terms & { reasonId?: string; breaks?: { fromTime: string; toTime: string }[]; gpsLocationIds?: string[]; wifiLocationIds?: string[]; key: number; date: string; fromTime: string; toTime: string; rowReason?: string; attendanceLocation?: string; attendancePosition?: string; note?: string };
// An undefined "Chốt" was not touched: the company rule decides it.
type Terms = { compensationMode: "work" | "leave"; attendanceCloseRequested?: boolean };

function OvertimeRangeFields({ row, index, remove, update, terms, onTermsChange, revision, refresh }: {
  revision: number; refresh: () => void;
  terms: Terms;
  onTermsChange: (value: Terms) => void;
  row: OvertimeRow;
  index: number;
  remove?: () => void;
  update: (patch: Partial<OvertimeRow>) => void;
}) {
  const { options, error } = useDayOptions(row.date, false, revision);
  const reason = options?.overtimeReasons?.find(item => item.id === row.reasonId);
  const punchMode = options?.overtimeRules?.punchMode ?? "default_no";
  const fixedPunches = punchMode === "always" ? true : punchMode === "never" ? false : punchMode === "by_reason" ? reason?.requiredPunches ?? false : undefined;
  const punches = fixedPunches ?? (reason?.requiredPunches || (terms.attendanceCloseRequested ?? punchMode === "default_yes"));
  const locationField = (kind: "gps" | "wifi", label: string) => {
    const gps = kind === "gps";
    const value = (gps ? row.gpsLocationIds : row.wifiLocationIds) ?? [];
    const previous = gps ? row.attendanceLocation : row.attendancePosition;
    const choices = (options?.locations ?? []).filter(place => place.type === kind)
      .map(place => ({ value: place.id, label: place.name }));
    for (const id of value) {
      if (!choices.some(place => place.value === id)) {
        choices.push({ value: id, label: options ? "Không còn áp dụng" : "Đang tải…" });
      }
    }
    return <div className="leave-field request-outline-field">
      <span>{label}</span>
      <AssignmentMultiSelect label={previous && !value.length ? previous : "Tìm kiếm " + label.toLocaleLowerCase("vi")}
        options={choices} value={value} disabled={!options}
        onChange={ids => update(gps ? { gpsLocationIds: ids, attendanceLocation: undefined } : { wifiLocationIds: ids, attendancePosition: undefined })} />
    </div>;
  };

  return (
    <>
      <div className="leave-create-grid leave-create-grid--overtime-details">
        <RequestDateField label="Ngày làm thêm" value={row.date} onValueChange={(value) => update({ date: value })} ariaLabel={`Ngày làm thêm, khoảng ${index + 1}`} required />
        <RequestTimeField label="Từ giờ" value={row.fromTime} onValueChange={(value) => update({ fromTime: value })} ariaLabel={`Từ giờ, khoảng ${index + 1}`} required />
        <RequestTimeField label="Đến giờ" value={row.toTime} onValueChange={(value) => update({ toTime: value })} ariaLabel={`Đến giờ, khoảng ${index + 1}`} required />
        <RequestOvertimeAllowance date={row.date} inline />
        <label className="leave-field leave-field--readonly">
          <span>Ca làm việc</span>
          <input value={options?.shift ? shiftLabel(options.shift) : options ? "Không có ca" : ""} readOnly />
        </label>
        <OvertimeReasonField value={row.reasonId} previous={row.rowReason} choices={options?.overtimeReasons ?? []}
          required={options?.overtimeRules?.reasonRequired || punchMode === "by_reason"} refresh={refresh} allowCreate={options?.canCreateOvertimeReason}
          change={item => update({ reasonId: item?.id, rowReason: item?.name, breaks: item?.breaks,
            attendanceCloseRequested: item?.requiredPunches || undefined })} />
        <RequestOvertimeTerms value={{ compensationMode: terms.compensationMode, attendanceCloseRequested: punches }} inline fixedPunches={fixedPunches !== undefined || reason?.requiredPunches}
          onChange={next => onTermsChange({ ...next, attendanceCloseRequested: next.attendanceCloseRequested === punches ? terms.attendanceCloseRequested : next.attendanceCloseRequested })} />
        {locationField("gps", "Địa điểm chấm công")}
        {locationField("wifi", "Vị trí chấm công")}
        <label className="leave-field"><span>Ghi chú</span><input value={row.note ?? ""} maxLength={1000} onChange={(event) => update({note: event.target.value})} /></label>
        <button className="icon-button leave-row-remove" type="button" aria-label={`Xóa khoảng làm thêm ${index + 1}`} disabled={!remove} onClick={remove}>
          <X size={18} weight="duotone" aria-hidden="true" />
        </button>
      </div>
      {error && <p className="leave-preview-error" role="alert">{error}</p>}
    </>
  );
}

// LV-18: overtime. Whether it is weekday / day off / holiday overtime comes from the schedule on the
// server; the form shows the shift of the day so the hours can be picked outside it.
export function OvertimeRequestCreateBoard({ request, loadError }: { request?: RequestDetail | null; loadError?: string }) {
  const selectedDate = useAttendanceRequest()?.date ?? today();
  const initial = request?.payload as Partial<OvertimePayload> | undefined;
  const [rows, setRows] = useState<OvertimeRow[]>(() => initial?.ranges?.length
    ? initial.ranges.map((range, key) => ({ key, ...range,compensationMode:range.compensationMode??(initial.compensatory?"leave":"work"),attendanceCloseRequested:range.attendanceCloseRequested??initial.attendanceCloseRequested??false }))
    : [{ key: 0, gpsLocationIds: initial?.gpsLocationIds, wifiLocationIds: initial?.wifiLocationIds,
        attendanceLocation: initial?.attendanceLocation, attendancePosition: initial?.attendancePosition,
        reasonId: initial?.reasonId, breaks: initial?.breaks, rowReason: initial?.rowReason, note: initial?.note, date: initial?.date ?? selectedDate, fromTime: initial?.fromTime ?? "", toTime: initial?.toTime ?? "",compensationMode:initial?.compensatory?"leave":"work",attendanceCloseRequested:initial?.attendanceCloseRequested }]);
  const [reason, setReason] = useState(initial?.reason ?? "");
  const [revision, setRevision] = useState(0);
  const { save, saving, error, setError, attachments } = useRequestSave("overtime", request, loadError);
  const minutes = rows.reduce((total, row) => total + spanMinutes(row.fromTime, row.toTime, row.breaks), 0);

  const { descriptionRequired } = useRequestFormRules("overtime");

  const send = (submit: boolean) => {
    if (rows.some((row) => !row.date || !row.fromTime || !row.toTime)) return setError("Hãy nhập đủ ngày, giờ bắt đầu và giờ kết thúc của từng khoảng làm thêm.");
    save({ ranges: rows.map(range => ({
      date: range.date, fromTime: range.fromTime, toTime: range.toTime,
      compensationMode: range.compensationMode, attendanceCloseRequested: range.attendanceCloseRequested,
      reasonId: range.reasonId, rowReason: range.rowReason, note: range.note,
      gpsLocationIds: range.gpsLocationIds, wifiLocationIds: range.wifiLocationIds,
      attendanceLocation: range.gpsLocationIds ? undefined : range.attendanceLocation,
      attendancePosition: range.wifiLocationIds ? undefined : range.attendancePosition
    })), reason: reason.trim() || undefined }, submit);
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

          <div className="request-overtime-table">
          {rows.map((row, index) => (
            <OvertimeRangeFields
              key={row.key} revision={revision} refresh={() => setRevision(value => value + 1)}
              row={row}
              index={index} terms={row} onTermsChange={terms=>setRows(current=>current.map(item=>item.key === row.key?{...item,...terms}:item))}
              update={(patch) => setRows((current) => current.map((item) => item.key === row.key ? { ...item, ...patch } : item))}
              remove={rows.length > 1 ? () => setRows((current) => current.filter((item) => item.key !== row.key)) : undefined}
            />
          ))}
          </div>
          <button
            className="leave-add-time"
            type="button"
            aria-label="Thêm khoảng làm thêm"
            disabled={rows.length >= 10}
            onClick={() => setRows((current) => {
              const last = current[current.length - 1];
              return [...current, { key: Math.max(...current.map((item) => item.key)) + 1, date: last.date, fromTime: "", toTime: "",compensationMode:"work" }];
            })}
          >
            <Plus size={18} weight="duotone" aria-hidden="true" />
          </button>
          <p className="leave-type-hint">{minutes > 0 ? `Thời lượng: ${formatHours(Math.round((minutes / 60) * 100) / 100)} · ` : ""}Giờ làm thêm phải nằm ngoài ca. Giờ kết thúc nhỏ hơn giờ bắt đầu nghĩa là làm qua nửa đêm.</p>

          <RequestTextArea value={reason} onValueChange={setReason} required={descriptionRequired} />
        </section>

        <RequestFormFooter attachments={attachments} saving={saving} onDraft={() => send(false)} request={request} error={error} />
      </form>
    </main>
  );
}
