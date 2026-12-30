"use client";

import { useAttendanceRequest } from "./attendance-request-context";
import { useRequestFormRules } from "./request-form-rules";
import { RequestDateField, RequestTimeField } from "./request-date-time-fields";

import { RequestPeopleSelect } from "./request-people-select";
import { RequestDescription } from "./request-description";
import { useEffect, useMemo, useState } from "react";
import { FormSelect } from "@/components/ui/form-controls";
import { RequestAttachments, RequestFormFooter, RequestFormHeading, useRequestSave } from "@/components/user/request-form-parts";
import { useRequestTargets } from "@/components/user/request-creation-targets";
import { Plus, X } from "@/lib/icons";
import { getLeaveTypeOptionsAction, previewLeaveAction } from "@/lib/request-actions";
import { MIN_UNIT_LABEL, formatDate, formatDays, leaveLimitText, type LeaveBalance, type LeaveHalf, type LeavePreview, type LeaveRange, type LeaveType, type RequestDetail } from "@/lib/request-format";

type Row = LeaveRange & { key: number };
const firstHalf: LeaveHalf = "first";
const secondHalf: LeaveHalf = "second";

function newRow(key: number, date: string): Row {
  return { key, fromDate: date, toDate: date, fromHalf: firstHalf, toHalf: secondHalf };
}

function today() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
}

function limitLabel(type: LeaveType) {
  const limit = leaveLimitText(type);
  return limit ? `Tối đa: ${limit}` : "Không giới hạn";
}

function toRanges(rows: Row[], hourly: boolean): LeaveRange[] {
  return rows
    .filter((row) => row.fromDate && row.toDate)
    .map(({ fromDate, toDate, fromTime, toTime, fromHalf, toHalf }) => hourly
      ? { fromDate, toDate, fromTime: fromTime || undefined, toTime: toTime || undefined }
      : { fromDate, toDate, fromHalf: fromHalf ?? firstHalf, toHalf: toHalf ?? secondHalf });
}

export type LeaveRequestCreateBoardProps = {
  leaveTypes: LeaveType[];
  balances: LeaveBalance[];
  // Editing a draft or a returned request.
  request?: RequestDetail | null;
  loadError?: string;
};

// LV-16: the leave form. Days are counted on the server from the shifts worked (preview), so what
// the form shows is what the request will take.
export function LeaveRequestCreateBoard({ leaveTypes: allLeaveTypes, balances, request, loadError }: LeaveRequestCreateBoardProps) {
  const selectedDate = useAttendanceRequest()?.date ?? today();
  const editing = Boolean(request);
  const initialRows: Row[] = request?.payload.ranges?.length
    ? request.payload.ranges.map((range, index) => ({
        key: index, ...range,
        fromHalf: range.fromHalf ?? (range.fromTime || range.toTime ? undefined : firstHalf),
        toHalf: range.toHalf ?? (range.fromTime || range.toTime ? undefined : secondHalf)
      }))
    : [newRow(0, selectedDate)];
  const [leaveTypeCode, setLeaveTypeCode] = useState(request?.payload.leaveTypeCode ?? "");
  const [rows, setRows] = useState<Row[]>(initialRows);
  const [followerIds, setFollowerIds] = useState(request?.followers.filter((person) => person.source === "requester_choice").map((person) => person.id) ?? []);
  const [reason, setReason] = useState(request?.payload.reason ?? "");
  const [formatted, setFormatted] = useState(request?.payload.descriptionFormat === "markdown");
  const { descriptionRequired, hourlyLeave } = useRequestFormRules("leave");
  const targets = useRequestTargets();
  const employeeId = targets?.selected.length === 1 ? targets.selected[0].id : undefined;
  const canPreview = !targets || Boolean(employeeId);
  const [previewResult, setPreviewResult] = useState<{ key: string; preview: LeavePreview | null; error: string | null } | null>(null);
  const { save, saving, error, setError, saved, attachments } = useRequestSave("leave", request, loadError);
  // LV-37: for one other person, offer only what applies to them. For several, the server checks each one.
  const [personal, setPersonal] = useState<{ employeeId: string; types: LeaveType[] } | null>(null);
  const leaveTypes = personal && personal.employeeId === employeeId ? personal.types : allLeaveTypes;
  const leaveType = leaveTypes.find((item) => item.code === leaveTypeCode);
  // LV-40 "Cho phép xin nghỉ theo giờ". Whole-day types stay whole days.
  const hourly = leaveType?.minUnit === "hour" || (hourlyLeave && leaveType?.minUnit === "half_day");
  const ranges = useMemo(() => toRanges(rows, hourly), [hourly, rows]);
  const previewKey = canPreview && leaveTypeCode && ranges.length ? JSON.stringify({ employeeId, leaveTypeCode, ranges, saved: saved?.id }) : null;
  const preview = previewResult?.key === previewKey ? previewResult.preview : null;
  const previewError = previewResult?.key === previewKey ? previewResult.error : null;
  const balance = balances.find((item) => item.leaveType.code === leaveTypeCode);
  const halfOptions = [
    { label: "Nửa ca đầu", value: firstHalf },
    { label: "Nửa ca sau", value: secondHalf }
  ];

  useEffect(() => {
    if (!employeeId) return;
    let cancelled = false;
    void getLeaveTypeOptionsAction(employeeId).then((result) => {
      if (!cancelled && result.ok) setPersonal({ employeeId, types: result.data });
    });
    return () => {
      cancelled = true;
    };
  }, [employeeId]);

  useEffect(() => {
    if (!previewKey || saving) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const result = await previewLeaveAction({ leaveTypeCode, ranges, requestId: saved?.id, employeeId });
      if (cancelled) return;
      setPreviewResult({ key: previewKey, preview: result.ok ? result.data : null, error: result.ok ? null : result.error });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [employeeId, leaveTypeCode, previewKey, ranges, saved?.id, saving]);

  const updateRow = (key: number, patch: Partial<Row>) =>
    setRows((current) =>
      current.map((row) => {
        if (row.key !== key) return row;
        const next = { ...row, ...patch };
        // Moving the start past the end moves the end along.
        if (patch.fromDate && next.toDate < patch.fromDate) next.toDate = patch.fromDate;
        return next;
      })
    );

  const send = (submit: boolean) => {
    if (!leaveTypeCode) return setError("Hãy chọn lý do nghỉ.");
    if (ranges.length === 0) return setError("Hãy nhập ít nhất một khoảng thời gian nghỉ.");
    save({ leaveTypeCode, ranges, reason: reason.trim() || undefined, descriptionFormat: formatted ? "markdown" : undefined }, submit, followerIds);
  };

  return (
    <main className="leave-create-page" aria-label={editing ? `Sửa đơn ${request?.code}` : "Tạo mới đơn xin nghỉ"}>
      <form
        className="leave-create-form"
        onSubmit={(event) => {
          event.preventDefault();
          send(true);
        }}
      >
        <section className="leave-create-section leave-create-section--leave" aria-labelledby="leave-general-title">
          <RequestFormHeading id="leave-general-title" request={request} />

          <div className="leave-create-grid leave-create-grid--summary">
            <div className="leave-field leave-field--wide request-outline-field">
              <span>
                Lý do <strong>*</strong>
              </span>
              <FormSelect
                ariaLabel="Lý do nghỉ"
                menuLabel="Lý do nghỉ"
                placeholder={leaveTypes.length ? "Chọn lý do…" : "Chưa có loại nghỉ"}
                disabled={!leaveTypes.length}
                required
                value={leaveTypeCode}
                onValueChange={setLeaveTypeCode}
                options={leaveTypes.map((type) => ({
                  label: type.name,
                  value: type.code,
                  description: limitLabel(type)
                }))}
              />
            </div>

            <label className="leave-field leave-field--readonly request-outline-field">
              <span>Tính công</span>
              <input value={leaveType?.paid ? "Có" : "Không"} readOnly />
            </label>
          </div>

          {leaveType ? (
            <p className="leave-type-hint">
              Nghỉ tối thiểu: {MIN_UNIT_LABEL[hourly ? "hour" : leaveType.minUnit].toLocaleLowerCase("vi")}
              {leaveLimitText(leaveType) ? ` · ${limitLabel(leaveType)}` : ""}
              {leaveType.minDaysBefore ? ` · tạo trước ít nhất ${leaveType.minDaysBefore} ngày` : ""}
              {leaveType.requireAnnualUsed ? " · chỉ dùng khi đã hết phép năm" : ""}
              {leaveType.deductsBalance ? ` · trừ quỹ phép${balance ? ` (còn ${formatDays(balance.available)})` : ""}` : " · không trừ quỹ phép"}
              {leaveType.requiresDocument ? " · bắt buộc đính kèm file" : ""}
            </p>
          ) : null}

          {rows.map((row, index) => (
            <div className="leave-create-grid leave-create-grid--time" key={row.key}>
              {!hourly ? (
                <div className="leave-field">
                  <span>Ca bắt đầu <strong>*</strong></span>
                  <FormSelect ariaLabel={`Ca bắt đầu, khoảng ${index + 1}`} menuLabel="Ca bắt đầu" placeholder="Chọn ca" value={row.fromHalf ?? firstHalf} onValueChange={(value) => updateRow(row.key, { fromHalf: value as LeaveHalf })} options={halfOptions} />
                </div>
              ) : (
                <RequestTimeField label="Từ giờ" value={row.fromTime ?? ""} onValueChange={(value) => updateRow(row.key, { fromTime: value })} ariaLabel={`Từ giờ, khoảng ${index + 1}`} />
              )}
              <RequestDateField label="Từ ngày" value={row.fromDate} onValueChange={(value) => updateRow(row.key, { fromDate: value })} ariaLabel={`Từ ngày, khoảng ${index + 1}`} required />
              {!hourly ? (
                <div className="leave-field">
                  <span>Ca kết thúc <strong>*</strong></span>
                  <FormSelect ariaLabel={`Ca kết thúc, khoảng ${index + 1}`} menuLabel="Ca kết thúc" placeholder="Chọn ca" value={row.toHalf ?? secondHalf} onValueChange={(value) => updateRow(row.key, { toHalf: value as LeaveHalf })} options={halfOptions} />
                </div>
              ) : (
                <RequestTimeField label="Đến giờ" value={row.toTime ?? ""} onValueChange={(value) => updateRow(row.key, { toTime: value })} ariaLabel={`Đến giờ, khoảng ${index + 1}`} />
              )}
              <RequestDateField label="Đến ngày" value={row.toDate} min={row.fromDate} onValueChange={(value) => updateRow(row.key, { toDate: value })} ariaLabel={`Đến ngày, khoảng ${index + 1}`} required />
              <button
                className="icon-button leave-row-remove"
                type="button"
                aria-label={`Xoá khoảng thời gian ${index + 1}`}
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
            aria-label="Thêm khoảng thời gian nghỉ"
            disabled={rows.length >= 10}
            onClick={() => setRows((current) => [...current, newRow(Math.max(...current.map((row) => row.key)) + 1, current.at(-1)?.toDate || selectedDate)])}
          >
            <Plus size={18} weight="duotone" aria-hidden="true" />
          </button>

          {previewKey ? <div className="leave-preview" aria-live="polite">
            {previewError ? (
              <p className="leave-preview-error" role="alert">{previewError}</p>
            ) : preview ? (
              <>
                <p>
                  Số ngày nghỉ theo lịch ca: <strong>{formatDays(preview.total)}</strong>
                  {preview.remaining.map((item) => (
                    <span key={item.year}>
                      {" "}
                      · Quỹ phép {item.year}: còn {formatDays(item.available)}, sau đơn này còn <strong>{formatDays(item.afterRequest)}</strong>
                    </span>
                  ))}
                </p>
                <ul className="leave-preview-days">
                  {preview.days.map((day) => (
                    <li key={day.date}>
                      {formatDate(day.date)}: {day.units} công
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p>Đang tính số ngày nghỉ…</p>
            )}
          </div> : null}
          {targets && targets.selected.length > 1 && (
            <p className="leave-type-hint">Quỹ phép và lịch ca sẽ được kiểm tra cho từng nhân viên khi lưu hoặc gửi duyệt.</p>
          )}

          <RequestDescription value={reason} onChange={setReason} formatted={formatted} onFormat={() => setFormatted(true)} required={descriptionRequired} />

          {!attachments.result && <RequestAttachments {...attachments} required={leaveType?.requiresDocument} />}
        </section>

        <section className="leave-create-section leave-create-section--compact">
          <RequestPeopleSelect label="Người theo dõi" multiple variant="compact" value={followerIds} onChange={setFollowerIds} existing={request?.followers} disabled={saving} />
        </section>

        <RequestFormFooter attachments={{ ...attachments, shownInForm: true }} saving={saving} disabled={Boolean(previewError)} onDraft={() => send(false)} request={request} error={error} />
      </form>
    </main>
  );
}
