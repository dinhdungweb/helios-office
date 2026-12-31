"use client";

import { readAttendanceDay } from "@/lib/attendance-day-client";
import { dayAmount, dayFigures, dayPunches, type DayReportCell } from "@/lib/attendance-day-figures";
import { penaltyDisplay, type PenaltyMinutes } from "@/lib/attendance-day-penalties";
import type { DayPenalty } from "@/lib/attendance-template-types";
import type { TimesheetCell } from "@/lib/timesheet-api";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import {
  adjustAttendanceDayAction,
  revokeAttendanceAdjustmentAction,
  type AdjustAttendancePayload,
  type AttendanceDayDetail
} from "@/lib/attendance-actions";
import type { AttendanceDayStatus } from "@/lib/attendance-api";
import { X, PencilSimple } from "@/lib/icons";
import Link from "next/link";
import type { Route } from "next";
import { FormTimePicker } from "@/components/ui/form-time-picker";
import { FormSelect } from "@/components/ui/form-controls";
import styles from "./timesheet.module.css";
import { clockLabel, type TimeFormat } from "@/lib/attendance-clock";

export const STATUS_LABELS: Record<AttendanceDayStatus, string> = {
  on_time: "Đúng giờ",
  late: "Đi muộn",
  early_leave: "Về sớm",
  late_and_early: "Đi muộn, về sớm",
  missing_checkin: "Thiếu giờ vào",
  missing_checkout: "Thiếu giờ ra",
  pending: "Chưa hết ca",
  absent: "Vắng",
  holiday: "Nghỉ lễ",
  day_off: "Ngày nghỉ",
  leave: "Nghỉ phép"
};

const SOURCE_LABELS: Record<string, string> = { punch_sync: "có lượt chấm công mới", recalculation: "tính lại", daily: "tính toán lại hằng ngày", backfill: "tính bổ sung ngày còn thiếu", manual: "HR sửa tay" };
const VIOLATIONS = new Set<AttendanceDayStatus>(["late", "early_leave", "late_and_early", "missing_checkin", "missing_checkout", "absent"]);

const pad = (value: number) => String(value).padStart(2, "0");

function vnParts(value: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false })
      .formatToParts(new Date(value))
      .map((part) => [part.type, part.value])
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour === "24" ? "00" : parts.hour}:${parts.minute}` };
}

function displayDate(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

function minuteToTime(minute: number) {
  return `${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`;
}

function punchLabel(value: string, format: TimeFormat) {
  const date = displayDate(vnParts(value).date);
  const time = clockLabel(value, format);
  const seconds = pad(new Date(value).getUTCSeconds());
  return time.replace(/(\d+:\d+)/, `$1:${seconds}`) + ", " + date.slice(0, 6) + date.slice(-2);
}

function DayCalculation({ detail, figures, locked }: {
  detail: AttendanceDayDetail;
  figures: ReturnType<typeof dayFigures>;
  locked: boolean;
}) {
  const shifts = detail.assignment?.shifts ?? (detail.shift ? [detail.shift] : []);
  const plan = locked ? null : detail.assignment?.plan;
  const shiftName = (shift: typeof shifts[number], time: boolean) => {
    const label = shift.code + (time ? ` (${minuteToTime(shift.startMinute)} - ${minuteToTime(shift.endMinute)})` : "");
    return plan ? <Link prefetch={false} href={`/user/attendance/shift-schedule/plans/${encodeURIComponent(plan.id)}` as Route}>
      {label} ({plan.title})
    </Link> : label;
  };
  const category = !plan ? "ca làm việc" : plan.rotating ? "ca kíp" : "ca hành chính";
  const showTotals = shifts.length > 0 || figures.showOvertime || Boolean(figures.units || figures.hours);
  return <section className={styles.calculation}>
    <p><strong>1. Tìm phân ca:</strong> {shifts.length ? `Có ${shifts.length} phân ca được tìm thấy` : "Không có phân ca nào được tìm thấy"}</p>
    {shifts.length > 0 && <>
      <p>Trong đó gồm</p>
      <p>+ Có {shifts.length} {category}: {shifts.map((shift, index) =>
        <span key={shift.id}>{index ? ", " : ""}{shiftName(shift, false)}</span>)}</p>
    </>}
    {showTotals && <>
      <p><strong>2. {shifts.length ? "Phân ca được tính" : "Kết quả tính công"}:</strong> {shifts.map((shift, index) =>
        <span key={shift.id}>{index ? ", " : ""}{shiftName(shift, true)}</span>)}</p>
      <p>+ Số công: {dayAmount(figures.units)}{shifts.length ? " - " : ""}
        {shifts.map(shift => `${shift.code} (${minuteToTime(shift.startMinute)} - ${minuteToTime(shift.endMinute)})`).join(", ")}</p>
      <p>+ Số giờ: {dayAmount(figures.hours, detail.flags.includes("explained") ? 4 : 2)}</p>
    </>}
  </section>;
}

function nextDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

type FormState = { checkIn: string; checkOut: string; checkOutNextDay: boolean; workUnits: string; status: string; reason: string };

function initialForm(detail: AttendanceDayDetail): FormState {
  const checkOut = detail.checkOut ? vnParts(detail.checkOut) : null;
  return {
    checkIn: detail.checkIn ? vnParts(detail.checkIn).time : "",
    checkOut: checkOut?.time ?? "",
    checkOutNextDay: Boolean(checkOut && checkOut.date > detail.workDate),
    workUnits: "",
    status: "",
    reason: ""
  };
}

type Props = {
  reportCell?: DayReportCell;
  penalties?: DayPenalty[];
  penaltyMinutes?: PenaltyMinutes;
  dayId: string;
  calculatedAt?: string;
  anchor?: { x: number; y: number };
  positionName?: string;
  leaveBreakdown?: Pick<TimesheetCell, "overtimeUnits" | "holidayUnits" | "leavePaidUnits" | "leaveUnpaidUnits" | "leave">;
  initialTab?: "summary" | "edit";
  canEdit: boolean;
  // The day's month is locked (AT-17): it can be read but not changed.
  locked: boolean;
  onClose: () => void;
  // Called after a change so the timesheet reloads.
  onChanged: () => void;
  // AT-50 Định dạng thời gian.
  timeFormat?: TimeFormat;
};

// AT-15/AT-16: one day of the monthly timesheet: the result, the raw punches, the history of
// manual changes and, for people allowed to, the form to change it.
export function AttendanceDayDrawer({ dayId, reportCell, calculatedAt, penalties, penaltyMinutes, canEdit, locked, onClose, onChanged, anchor, positionName, leaveBreakdown, initialTab = "summary", timeFormat = "24h" }: Props) {
  // AT-50: check-in/out and punch times follow the policy's Định dạng thời gian.
  const clock = (value: string) => clockLabel(value, timeFormat);
  const [tab, setTab] = useState(initialTab as string);
  const panelRef = useRef<HTMLElement | null>(null);
  const [detail, setDetail] = useState<AttendanceDayDetail | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  // The save itself; the timesheet reload that follows (onChanged) does not keep the button busy.
  const [isSaving, setIsSaving] = useState(false);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]);
    void readAttendanceDay(dayId, signal).then((result) => {
      if (controller.signal.aborted) return;
      if (!result.ok) {
        setDetail(null);
        setError(result.error);
        return;
      }
      setError(null);
      setDetail(result.data);
      setForm(initialForm(result.data));
    });
    return () => controller.abort();
  }, [dayId, calculatedAt]);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) onClose();
      if (event.key === "Tab") {
        const targets = Array.from(panelRef.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]') ?? []).filter((element) => element.getClientRects().length > 0);
        const first = targets[0], last = targets[targets.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [dayId, onClose]);

  const original = detail ? initialForm(detail) : null;
  const activeAdjustment = detail?.adjustments.find((item) => item.active && (!item.type || item.type === "manual")) ?? null;

  const buildPayload = (): AdjustAttendancePayload | null => {
    if (!detail || !form || !original) return null;
    const payload: AdjustAttendancePayload = { reason: form.reason.trim() };
    if (form.checkIn !== original.checkIn) payload.checkIn = form.checkIn ? `${detail.workDate}T${form.checkIn}` : null;
    if (form.checkOut !== original.checkOut || form.checkOutNextDay !== original.checkOutNextDay) {
      payload.checkOut = form.checkOut ? `${form.checkOutNextDay ? nextDate(detail.workDate) : detail.workDate}T${form.checkOut}` : null;
    }
    if (form.workUnits !== "") payload.workUnits = Number(form.workUnits.replace(",", "."));
    if (form.status !== "") payload.status = form.status as AttendanceDayStatus;
    return Object.keys(payload).length > 1 ? payload : null;
  };
  const payload = buildPayload();

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!payload) return;
    startTransition(async () => {
      setError(null);
      setNotice(null);
      setIsSaving(true);
      const result = await adjustAttendanceDayAction(dayId, payload);
      setIsSaving(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDetail(result.data);
      setForm(initialForm(result.data));
      setNotice("Đã lưu sửa công. Kết quả ngày đã được tính lại.");
      onChanged();
    });
  };

  const revoke = () => {
    if (!window.confirm("Bỏ mọi sửa tay của ngày này và trả về kết quả tính từ log chấm công?")) return;
    startTransition(async () => {
      setError(null);
      setNotice(null);
      setIsSaving(true);
      const result = await revokeAttendanceAdjustmentAction(dayId, form?.reason.trim() || "Bỏ sửa tay");
      setIsSaving(false);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDetail(result.data);
      setForm(initialForm(result.data));
      setNotice("Đã bỏ sửa tay.");
      onChanged();
    });
  };

  const figures = detail && dayFigures(detail, reportCell, leaveBreakdown?.overtimeUnits);
  const punches = detail ? dayPunches(detail) : [];
  const requests = detail?.adjustments.filter((item) => item.type && item.type !== "manual") ?? [];
  const manual = detail?.adjustments.filter((item) => !item.type || item.type === "manual") ?? [];
  // A locked period only uses the recorded day, never today's shift details.
  const penaltyTab = penalties && penaltyDisplay(penalties, penaltyMinutes, locked ? undefined : detail?.rules?.shiftParts);
  const tabs = [
    ["summary", "Tổng hợp"], ["requests", `Đơn từ (${requests.length})`],
    ["punches", `Chốt vân tay (${punches.length})`], ["penalties", penaltyTab?.tabLabel ?? "Phạt"],
    ["calculation", "Tiến trình tính công"]
  ];
  const requestLabels: Record<string, string> = { leave: "Đơn xin nghỉ", absence: "Đơn vắng mặt", explanation: "Đơn giải trình chấm công", overtime: "Đơn làm thêm", shift_swap: "Đơn đổi ca", shift_registration: "Đơn đăng ký ca", business_trip: "Đơn công tác", work_regime: "Đơn làm theo chế độ" };
  const width = typeof window === "undefined" ? 480 : Math.min(480, window.innerWidth - 24);
  const left = typeof window === "undefined" ? 12 : Math.max(12, Math.min(anchor?.x ?? (window.innerWidth - width) / 2, window.innerWidth - width - 12));
  const top = typeof window === "undefined" ? 100 : Math.max(80, Math.min(anchor?.y ?? 160, window.innerHeight - Math.min(640, window.innerHeight - 110) - 12));
  return (
    <div className={styles.dayLayer} role="presentation" onClick={onClose}>
      <aside ref={panelRef} style={{ left, top, width }} className={styles.dayPopover} role="dialog" aria-modal="true" aria-labelledby="timesheet-drawer-title" onClick={(event) => event.stopPropagation()}>
        <header className="timesheet-drawer-header">
          <div>
            <h2 id="timesheet-drawer-title">{detail ? `${detail.employee.fullName}, ngày ${displayDate(detail.workDate)}` : "Chi tiết ngày công"}</h2>
          </div>
          <button ref={closeRef} className="icon-button" type="button" aria-label="Đóng" onClick={onClose}>
            <X size={18} weight="bold" aria-hidden="true" />
          </button>
        </header>

        {detail ? <nav className={styles.dayTabs} role="tablist" aria-label="Chi tiết ngày công" onKeyDown={(event) => {
          const index = tabs.findIndex(([key]) => key === tab);
          const next = event.key === "ArrowRight" ? (index + 1) % tabs.length : event.key === "ArrowLeft" ? (index - 1 + tabs.length) % tabs.length : event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : -1;
          if (next >= 0) { event.preventDefault(); setTab(tabs[next][0]); event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus(); }
        }}>{tabs.map(([key, label]) => <button key={key} id={`day-tab-${key}`} type="button" role="tab" aria-selected={tab === key} aria-controls="day-panel" tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>{label}</button>)}</nav> : null}
        {!detail || !figures ? (
          <p className="timesheet-drawer-empty">{error ?? "Đang tải..."}</p>
        ) : (
          <div id="day-panel" role="tabpanel" aria-label={tab === "edit" ? "Sửa công" : tabs.find(([key]) => key === tab)?.[1]} className={`timesheet-drawer-body ${styles.dayBody}`}>
            {tab === "summary" ? <>
            <div className={styles.daySummaryHeading}><div><strong>Công làm việc trong ngày: {dayAmount(figures.units)}</strong>
              {reportCell?.meal && <p>Công ăn trong ngày: {dayAmount(reportCell.meal.total)}</p>}
              {Boolean(leaveBreakdown?.leavePaidUnits ?? detail.paidLeaveUnits) && <p>Công nghỉ có lương trong ngày: {leaveBreakdown?.leavePaidUnits ?? detail.paidLeaveUnits}</p>}{leaveBreakdown?.holidayUnits ? <p>Công lễ trong ngày: {leaveBreakdown.holidayUnits}</p> : null}{leaveBreakdown?.leaveUnpaidUnits ? <p>Nghỉ không lương trong ngày: {leaveBreakdown.leaveUnpaidUnits}</p> : null}{leaveBreakdown?.leave?.map(leave => <p key={`${leave.code}:${leave.paid}`}>{leave.name}: {leave.units} ngày ({leave.paid ? "có lương" : "không lương"})</p>)}</div>{canEdit ? <button type="button" className="icon-button" aria-label="Sửa công ngày này" disabled={locked} title={locked ? "Kỳ công đã chốt" : "Cập nhật chốt vân tay"} onClick={() => setTab("edit")}><PencilSimple size={17} /></button> : null}</div>
            <h3>Thông tin nhân sự</h3>
            <p>Mã: {detail.employee.code}</p><p>Vị trí: {positionName || "—"}</p><p>Phòng ban: {detail.employee.department.name}</p>
            <h3>Ca làm việc</h3>
            <p>Tên ca: {detail.shift?.name ?? "Không có ca"}</p>
            <p>Mã ca: {detail.shift?.code ?? "—"}</p>
            {detail.shift ? <p>Thời gian: {minuteToTime(detail.shift.startMinute)} - {minuteToTime(detail.shift.endMinute)}</p> : null}
            <p>{detail.flags.includes("scheduled_auto_attendance") ? "Tự động chấm công theo phân ca" : "Chốt vân tay"}: {detail.checkIn ? punchLabel(detail.checkIn, timeFormat) : "Chưa có giờ vào"} – {detail.checkOut ? punchLabel(detail.checkOut, timeFormat) : "Chưa có giờ ra"}</p>
            <p>Số giờ: {dayAmount(figures.shiftHours, detail.flags.includes("explained") ? 4 : 2)} giờ</p>
            <p>Số công được tính: {dayAmount(figures.shiftUnits)}</p>
            {reportCell?.meal && <p>Công ăn được tính: {dayAmount(reportCell.meal.shift)}</p>}
            {figures.showOvertime && <>
              <p>Công làm thêm: {dayAmount(figures.overtimeUnits)}</p>
              <p>Giờ làm thêm: {dayAmount(figures.overtimeHours, 2)}</p>
            </>}
            <p>Trạng thái: <span className={VIOLATIONS.has(detail.status) ? "is-danger" : undefined}>{STATUS_LABELS[detail.status]}</span></p>
            {detail.flags.includes("adjusted") ? <p>Đã sửa tay</p> : null}
            {detail.flags.includes("needs_explanation") ? <p>Cần giải trình chấm công</p> : null}
            <button type="button" className={styles.historyLink} onClick={() => setTab("history")}>Lịch sử sửa công</button>
            </> : null}
            {tab === "requests" ? <section className={styles.dayRequests}>
              {requests.length ? requests.map((item) => <article key={item.id}><h3>{requestLabels[item.type ?? ""] ?? "Đơn điều chỉnh công"}</h3><p>{item.reason}{item.type === "absence" && item.paid !== null && item.paid !== undefined ? ` (${item.paid ? "tính công" : "không tính công"})` : item.type === "leave" && item.paid !== null && item.paid !== undefined ? ` (${item.paid ? "có lương" : "không lương"})` : ""}</p>{item.requestWindow ? <p>Thời gian: {vnParts(item.requestWindow.from).time} {displayDate(vnParts(item.requestWindow.from).date)} – {vnParts(item.requestWindow.to).time} {displayDate(vnParts(item.requestWindow.to).date)}</p> : null}<p>{item.active ? "Đang áp dụng" : "Đã thu hồi"}</p>{item.sourceRequestId ? <Link href={`/user/requests/detail?id=${encodeURIComponent(item.sourceRequestId)}` as Route}>Xem đơn liên quan</Link> : null}</article>) : <p>Không có điều chỉnh từ đơn được ghi nhận cho ngày này.</p>}
            </section> : null}
            {tab === "penalties" && (penaltyTab ? (
              penaltyTab.lines.length
                ? penaltyTab.lines.map(line => <div key={line.key}>{line.text}</div>)
                : <div>Không bị phạt</div>
            ) : <section>
              <h3>Vi phạm trong ngày</h3>
              <dl className="timesheet-drawer-facts">
                <div><dt>Đi muộn</dt><dd>{detail.lateMinutes} phút</dd></div>
                <div><dt>Về sớm</dt><dd>{detail.earlyMinutes} phút</dd></div>
                <div><dt>Chấm công</dt><dd>{STATUS_LABELS[detail.status]}</dd></div>
              </dl>
            </section>)}
            {tab === "calculation" && <DayCalculation detail={detail} figures={figures} locked={locked} />}
            {tab === "punches" ? <>
            <h3 className="sr-only">Log chấm công</h3>
            {punches.length > 0 ? (
              <ul className="timesheet-drawer-list">
                {punches.map((punch) => {
                  if (punch.source === "request") return (
                    <li key={punch.punchTime}>
                      <strong>{punchLabel(punch.punchTime, timeFormat)}</strong>
                      <span>(đơn{detail.shift && !detail.flags.includes("multiple_shifts") ? " - " + detail.shift.name : ""}) - {punch.direction === "in" ? "Vào" : "Ra"}</span>
                    </li>
                  );
                  const local = vnParts(punch.punchTime);
                  return (
                    <li key={punch.punchTime}>
                      <strong>{clock(punch.punchTime)}</strong>
                      <span>
                        {local.date !== detail.workDate ? `${displayDate(local.date).slice(0, 5)} · ` : ""}
                        {punch.source === "machine"
                          ? `Máy ${punch.deviceId ?? "?"}`
                          : [punch.direction === "in" ? "Vào" : punch.direction === "out" ? "Ra" : null, punch.source === "hand" ? "Chấm bằng tay" : punch.source === "app" ? "App" : "Web", punch.clientDeviceName, punch.locationName].filter(Boolean).join(" · ")}
                      </span>
                      {punch.photoFileId ? (
                        <a className="timesheet-drawer-photo" href={`/api/files/${punch.photoFileId}`} rel="noreferrer" target="_blank" title="Mở ảnh chấm công">
                          {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived storage URL behind a redirect */}
                          <img alt="Ảnh chấm công" loading="lazy" src={`/api/files/${punch.photoFileId}`} />
                        </a>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="timesheet-drawer-empty">Không có log chấm trong khung của ca.</p>
            )}

            </> : null}
            {tab === "history" ? <>
            <h3>Lịch sử sửa công</h3>
            <p>Cập nhật {vnParts(detail.calculatedAt).time} {displayDate(vnParts(detail.calculatedAt).date)} · {SOURCE_LABELS[detail.lastChangeSource] ?? detail.lastChangeSource}</p>
            {manual.length > 0 ? (
              <ul className="timesheet-drawer-history">
                {manual.map((item) => (
                  <li key={item.id} className={item.active ? undefined : "is-revoked"}>
                    <div>
                      <strong>{item.createdBy ?? "Không rõ"}</strong>
                      <span>
                        {vnParts(item.createdAt).time} {displayDate(vnParts(item.createdAt).date)}
                      </span>
                      {item.active ? <span className="timesheet-tag">Đang áp dụng</span> : <span className="timesheet-tag is-muted">Đã thay / bỏ</span>}
                    </div>
                    <p>
                      {[
                        item.punchesSet ? `Vào ${item.checkIn ? clock(item.checkIn) : "--"}, ra ${item.checkOut ? clock(item.checkOut) : "--"}` : null,
                        item.workUnits !== null ? `Công ${item.workUnits}` : null,
                        item.status ? STATUS_LABELS[item.status] : null
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <p className="timesheet-drawer-reason">Lý do: {item.reason}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="timesheet-drawer-empty">Chưa sửa tay lần nào.</p>
            )}

            </> : null}
            {canEdit && locked ? <p className="timesheet-drawer-locked">Kỳ công tháng này đã chốt nên không sửa được. Mở chốt kỳ công trước nếu cần sửa.</p> : null}
            {tab === "edit" && canEdit && !locked && form ? (
              <form className="timesheet-drawer-form" onSubmit={save}>
                <h3>Sửa công</h3>
                <div className="timesheet-drawer-grid">
                  <label className="account-dialog-field">
                    <span>Giờ vào</span>
                    <FormTimePicker ariaLabel="Giờ vào" value={form.checkIn} onValueChange={(checkIn) => setForm({ ...form, checkIn })} />
                  </label>
                  <label className="account-dialog-field">
                    <span>Giờ ra</span>
                    <FormTimePicker ariaLabel="Giờ ra" value={form.checkOut} onValueChange={(checkOut) => setForm({ ...form, checkOut })} />
                  </label>
                  <label className="timesheet-drawer-check">
                    <input checked={form.checkOutNextDay} type="checkbox" onChange={(event) => setForm({ ...form, checkOutNextDay: event.target.checked })} />
                    Giờ ra là ngày hôm sau
                  </label>
                  <label className="account-dialog-field">
                    <span>Số công</span>
                    <input inputMode="decimal" placeholder={`Theo tính toán (${detail.workUnits})`} value={form.workUnits} onChange={(event) => setForm({ ...form, workUnits: event.target.value })} />
                  </label>
                  <label className="account-dialog-field">
                    <span>Trạng thái</span>
                    <FormSelect ariaLabel="Trạng thái" menuLabel="Chọn trạng thái" placeholder="Theo tính toán" value={form.status} onValueChange={(status) => setForm({ ...form, status })} options={[{ value: "", label: `Theo tính toán (${STATUS_LABELS[detail.status]})` }, ...(Object.keys(STATUS_LABELS) as AttendanceDayStatus[]).filter(status => status !== "pending").map((status) => ({ value: status, label: STATUS_LABELS[status] }))]} />
                  </label>
                </div>
                <label className="account-dialog-field">
                  <span>Lý do (bắt buộc)</span>
                  <textarea maxLength={500} rows={2} value={form.reason} onChange={(event) => setForm({ ...form, reason: event.target.value })} />
                </label>
                {error ? <p className="account-dialog-error" role="alert">{error}</p> : null}
                {notice ? <p className="timesheet-drawer-notice" role="status">{notice}</p> : null}
                <div className="timesheet-drawer-actions">
                  {activeAdjustment ? (
                    <button className="secondary-button" disabled={isSaving} type="button" onClick={revoke}>
                      Bỏ sửa tay
                    </button>
                  ) : null}
                  <button className="primary-button" disabled={isSaving || !payload || form.reason.trim().length < 3} type="submit">
                    {isSaving ? "ĐANG LƯU..." : "CẬP NHẬT"}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        )}
      </aside>
    </div>
  );
}
