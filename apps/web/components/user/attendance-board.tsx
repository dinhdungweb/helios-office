"use client";
import { FormMonthPicker } from "@/components/ui/form-month-picker";
import { AttendanceConfirmationButton, monthAnswerNotice, needsMonthAnswer } from "@/components/attendance/attendance-confirmation-button";
import { PageToasts, type PageNotice } from "@/components/ui/page-toasts";
import { StateBlock } from "@/components/ui/primitives";
import { CheckInDialog } from "@/components/attendance/my-device-card";
import type { MyDeviceData } from "@/lib/my-device";
import { AttendanceRequestMenu } from "@/components/attendance/attendance-request-menu";
import type { AttendanceRequestOptions } from "@/lib/attendance-request-options";
import type {PersonalTemplateReport} from "@/lib/personal-attendance-templates";
import {PersonalTemplateStats} from "@/components/attendance/personal-template-stats";

import { useEffect, useMemo, useRef, useState, useTransition, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import type { Route } from "next";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { MyMonthConfirmation, AttendanceData, AttendanceDayResult, AttendanceDayStatus, MonthStandard, MyScheduleData, MyScheduleDay, MyScheduleShift } from "@/lib/attendance-api";
import {
  CalendarCheck,
  CheckCircle,
  Clock,
  X
} from "@/lib/icons";

import { attendanceCredit, presentAttendanceDay, type AttendanceTone as ScoreTone } from "@/lib/personal-attendance-presentation";
import { clockLabel, type TimeFormat } from "@/lib/attendance-clock";

type AttendanceDay = {
  isEmpty?: boolean;
  date?: string;
  label?: string;
  fullDate?: string;
  weekday?: string;
  score?: string;
  scoreTone?: ScoreTone;
  // Recorded check-in and check-out, "08:01 - 17:05".
  time?: string;
  // Second line under the score: the shift's hours or a short status.
  caption?: string;
  captionTone?: ScoreTone;
  timeTone?: ScoreTone;
  symbols?: string[];
  description?: string;
  computed?: {name:string;value:number|null;unit:string;columns:{label:string;value:number|string|null}[]};
  schedule?: MyScheduleDay;
  result?: AttendanceDayResult;
  isToday?: boolean;
  isFuture?: boolean;
};

type AttendanceStat = {
  label: string;
  value: string;
};

type AttendanceDetailPosition = {
  top: number;
  left: number;
};

const weekdays = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"];
const longWeekdays = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
const SOURCE_LABELS: Record<MyScheduleDay["source"], string> = {
  assignment: "Xếp riêng cho bạn",
  department: "Ca mặc định của phòng ban",
  company: "Ca mặc định của công ty",
  none: ""
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function minuteToTime(minute: number) {
  return `${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`;
}

function shiftHours(shift: MyScheduleShift) {
  return `${minuteToTime(shift.startMinute)} - ${minuteToTime(shift.endMinute)}`;
}

function formatHours(minutes: number) {
  const hours = minutes / 60;
  return Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
}

// AT-50: check-in/out follow the policy's Định dạng thời gian (24 giờ by default).
function formatTime(value: string | null, format: TimeFormat = "24h") {
  return value ? clockLabel(value, format) || null : null;
}

function vietnamDate(value: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(value);
}

function isDayOffHoliday(schedule: MyScheduleDay | undefined) {
  return Boolean(schedule?.holiday && schedule.holiday.type !== "compensatory_workday");
}

const VIOLATIONS = new Set<AttendanceDayStatus>(["late", "early_leave", "late_and_early", "missing_checkin", "missing_checkout"]);

const STATUS_LABELS: Record<AttendanceDayStatus, string> = {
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

const CHANGE_SOURCE_LABELS: Record<string, string> = {
  punch_sync: "có lượt chấm công mới",
  recalculation: "tính lại", daily: "tính toán lại hằng ngày", backfill: "tính bổ sung ngày còn thiếu",
  manual: "HR sửa tay"
};

function violationCaption(result: AttendanceDayResult) {
  const parts: string[] = [];
  if (result.lateMinutes > 0) parts.push(`Muộn ${result.lateMinutes}'`);
  if (result.earlyMinutes > 0) parts.push(`Sớm ${result.earlyMinutes}'`);
  if (result.status === "missing_checkin") parts.push("Thiếu giờ vào");
  if (result.status === "missing_checkout") parts.push("Thiếu giờ ra");
  return parts.join(" · ");
}

function buildAttendanceDays(month: string, results: AttendanceDayResult[], scheduleDays: MyScheduleDay[] | null, timeFormat: TimeFormat = "24h"): AttendanceDay[] {
  const [year, monthNumber] = month.split("-").map(Number);
  const resultMap = new Map(results.map((result) => [result.workDate, result]));
  const scheduleMap = new Map((scheduleDays ?? []).map((day) => [day.date, day]));
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const leadingEmptyCells = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
  const today = vietnamDate(new Date());
  const days: AttendanceDay[] = Array.from({ length: leadingEmptyCells }, () => ({ isEmpty: true }));

  for (let day = 1; day <= lastDay; day += 1) {
    const date = `${year}-${pad(monthNumber)}-${pad(day)}`;
    const result = resultMap.get(date);
    const schedule = scheduleMap.get(date);
    const shift = schedule?.shift ?? null;
    const isFuture = date > today;
    const checkIn = formatTime(result?.checkIn ?? null, timeFormat);
    const checkOut = formatTime(result?.checkOut ?? null, timeFormat);
    const base: AttendanceDay = {
      date,
      label: day === 1 ? `${pad(day)}/${pad(monthNumber)}` : pad(day),
      fullDate: `${pad(day)}/${pad(monthNumber)}/${year}`,
      weekday: longWeekdays[new Date(Date.UTC(year, monthNumber - 1, day)).getUTCDay()],
      schedule,
      result,
      isToday: date === today,
      isFuture,
      caption: shift ? shiftHours(shift) : undefined,
      captionTone: "muted",
      time: checkIn || checkOut ? `${checkIn ?? "--:--"} - ${checkOut ?? "--:--"}` : undefined
    };

    const display = presentAttendanceDay(result, schedule, isFuture ? "future" : base.isToday ? "today" : "past");
    const range = result?.approvedRequestRange;
    const approvedTime = range ? `${clockLabel(range.from, timeFormat)} - ${clockLabel(range.to, timeFormat)}` : undefined;
    days.push({
      ...base,
      score: display.score,
      scoreTone: display.tone,
      symbols: display.symbols,
      description: [display.description, result && VIOLATIONS.has(result.status) ? violationCaption(result) : undefined].filter(Boolean).join(" · "),
      time: display.leaveLabel ?? base.time ?? approvedTime ?? (result && !base.isToday && result.status !== "pending" && result.status !== "day_off" && result.status !== "holiday" ? "Chưa có giờ chấm" : shift && !isDayOffHoliday(schedule) ? shiftHours(shift) : undefined),
      timeTone: display.leaveLabel ? (display.tone === "warning" ? "warning" : "success") : base.time ? display.timeTone : undefined,
      caption: shift?.name ?? display.description,
      captionTone: "muted"
    });
  }

  while (days.length % 7 !== 0) {
    days.push({ isEmpty: true });
  }

  return days;
}

function buildPersonalTemplateDays(report:PersonalTemplateReport,results:AttendanceDayResult[],scheduleDays:MyScheduleDay[]|null,timeFormat:TimeFormat):AttendanceDay[]{
 const months=[...new Set(report.dates.map(date=>date.slice(0,7)))];
 const dates=new Set(report.dates),cells=new Map(report.rows.flatMap(row=>row.cells.map(cell=>[cell.date,cell] as const)));
 const unit=report.display.startsWith("work")?"Số công":report.display.startsWith("minutes")?"Số phút":"Số giờ";
 const days=months.flatMap(month=>buildAttendanceDays(month,results,scheduleDays,timeFormat)).filter(day=>day.date&&dates.has(day.date)).map(day=>{
  const cell=cells.get(day.date!);
  if(!cell||day.isFuture||!cell.result)return day;
  return {...day,score:day.score==="N"?"N":cell.displayValue==null?"—":String(Number(cell.displayValue.toFixed(4))),computed:{name:report.name,value:cell.displayValue,unit,columns:report.columns.filter(column=>column.scope!=="MONTH").map(column=>({label:column.label,value:cell.formulaValues[column.scope+"!"+column.key]??null}))}};
 });
 const leading=days[0]?.date?(new Date(days[0].date).getUTCDay()+6)%7:0;
 const result:AttendanceDay[]=[...Array.from({length:leading},()=>({isEmpty:true})),...days];
 while(result.length%7)result.push({isEmpty:true});
 return result;
}

function ShiftChip({ shift }: { shift: MyScheduleShift }) {
  return (
    <span className="attendance-shift-chip" style={{ "--shift-color": shift.color ?? "#64748b" } as CSSProperties} title={`${shift.name} ${shiftHours(shift)}`}>
      {shift.code}
    </span>
  );
}

function AttendanceDayCell({
  day,
  isSelected,
  onSelect
}: {
  day: AttendanceDay;
  isSelected: boolean;
  onSelect: (day: AttendanceDay, event: MouseEvent<HTMLButtonElement>) => void;
}) {
  if (day.isEmpty) {
    return <div className="attendance-month-cell attendance-month-cell--empty" aria-hidden="true" />;
  }

  const shift = day.schedule?.shift ?? null;
  const classes = [
    "attendance-month-cell",
    isSelected ? "is-selected" : "",
    day.isToday ? "is-today" : "",
    day.schedule && !day.schedule.employed ? "is-outside" : "",
    isDayOffHoliday(day.schedule) ? "is-holiday" : ""
  ].filter(Boolean);

  return (
    <button
      className={classes.join(" ")}
      type="button"
      aria-label={`${day.weekday} ${day.fullDate}${shift ? `, ca ${shift.code}` : ""}, ${day.computed?.unit.toLocaleLowerCase("vi")??"giờ"} ${day.score}${day.symbols?.length ? ` ${day.symbols.join(" ")}` : ""}${day.description ? `, ${day.description}` : ""}`}
      title={day.description || undefined}
      aria-current={day.isToday ? "date" : undefined}
      onClick={(event) => onSelect(day, event)}
    >
      <span className="attendance-day-head">
        <span className="attendance-day-number">{day.label}</span>
        {shift ? <ShiftChip shift={shift} /> : isDayOffHoliday(day.schedule) ? <span className="attendance-shift-chip is-holiday">Lễ</span> : null}
      </span>
      <strong className={`attendance-day-score attendance-day-score--${day.scoreTone ?? "muted"}`}>
        {day.score}
        {day.symbols?.length ? <sup className="attendance-day-flag">{day.symbols.join("·")}</sup> : null}
      </strong>
      <span className="attendance-day-lines">
        {day.time ? <span className={`attendance-day-time${day.timeTone ? ` is-${day.timeTone}` : ""}`}>{day.time}</span> : null}
        {day.caption ? <span className={day.captionTone === "danger" ? "attendance-day-shift is-danger" : "attendance-day-shift"}>{day.caption}</span> : null}
      </span>
    </button>
  );
}

function AttendanceDetailDialog({
  day,
  onClose,
  position,
  requestOptions,
  timeFormat = "24h"
}: {
  day: AttendanceDay;
  onClose: () => void;
  position: AttendanceDetailPosition;
  requestOptions?: AttendanceRequestOptions | null;
  timeFormat?: TimeFormat;
}) {
  const popup = useRef<HTMLElement>(null);
  const [expanded, setExpanded] = useState(!requestOptions);
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const element = popup.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const box = element.getBoundingClientRect();
      const anchor = element.offsetParent?.getBoundingClientRect().top ?? 0;
      setOffset(Math.min(0, window.innerHeight - 16 - box.height - anchor - position.top));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [position]);
  const result = day.result ?? null;
  const schedule = day.schedule;
  const credit = result ? attendanceCredit(result, schedule) : null;
  const shift = schedule?.shift ?? null;
  const checkIn = formatTime(result?.checkIn ?? null, timeFormat);
  const checkOut = formatTime(result?.checkOut ?? null, timeFormat);
  const inNote = result?.lateMinutes ? `Muộn ${result.lateMinutes} phút` : checkIn ? "Đúng giờ" : null;
  const outNote = result?.earlyMinutes ? `Sớm ${result.earlyMinutes} phút` : checkOut ? "Đúng giờ" : null;
  const cardClass = (value: string | null, late: boolean) =>
    !value ? "attendance-detail-card attendance-detail-card--missing" : late ? "attendance-detail-card attendance-detail-card--late" : "attendance-detail-card attendance-detail-card--success";

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]")) onClose();
    };
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || target.closest("[data-attendance-popup]") ||
          popup.current?.contains(target) || document.querySelector("dialog[open]")) return;
      onClose();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", outside);
    };
  }, [onClose]);

  return (
    <div className="attendance-detail-layer" role="presentation">
      <section
        ref={popup}
        className="attendance-detail-dialog"
        style={{ top: position.top + offset, left: position.left }}
        role="dialog"
        aria-labelledby="attendance-detail-title"
      >
        <header className="attendance-detail-header">
          <h2 id="attendance-detail-title">
            Chấm công, ngày {day.fullDate}
          </h2>
          <button className="attendance-inspect" type="button" aria-expanded={expanded}
            aria-controls="attendance-extra" onClick={() => setExpanded(value => !value)}
            aria-label="Chi tiết ca và cách tính">{expanded ? "Thu gọn" : "Chi tiết"}</button>
          <button className="icon-button" type="button" aria-label="Đóng chi tiết chấm công" onClick={onClose}>
            <X size={18} weight="duotone" aria-hidden="true" />
          </button>
        </header>

        <div className="attendance-detail-summary">
          <article className={cardClass(checkIn, Boolean(result?.lateMinutes))}>
            <span>Giờ vào</span>
            <strong>{checkIn ?? "__:__"}</strong>
            {inNote ? <small>{inNote}</small> : null}
            {checkIn && !result?.lateMinutes ? <CheckCircle size={23} weight="duotone" aria-hidden="true" /> : null}
          </article>

          <article className={cardClass(checkOut, Boolean(result?.earlyMinutes))}>
            <span>Giờ ra</span>
            <strong>{checkOut ?? "__:__"}</strong>
            {outNote ? <small>{outNote}</small> : null}
            {checkOut && !result?.earlyMinutes ? <CheckCircle size={23} weight="duotone" aria-hidden="true" /> : null}
          </article>

          <article className="attendance-detail-card attendance-detail-card--workday">
            <span>
              {credit && credit.minutes > 0 ? `${formatHours(credit.minutes)}h` : "-"}
            </span>
            <div aria-hidden="true" />
            <strong title="Công được hưởng">{credit ? Number((credit.workUnits + credit.leavePaid + credit.onlinePaid + credit.holidayPaid).toFixed(2)) : 0}</strong>
          </article>
        </div>

        {requestOptions && day.date && <AttendanceRequestMenu date={day.date} options={requestOptions} close={onClose}/>}
        <div id="attendance-extra" className="attendance-extra" hidden={!expanded}>
        <p className="attendance-detail-shift">Ca làm việc</p>
        {shift ? (
          <>
            <div className="attendance-detail-shift-card">
              <ShiftChip shift={shift} />
              <div>
                <strong>{shift.name}</strong>
                <small>
                  {shift.type === "flexible" ? `Linh hoạt trong ${shiftHours(shift)}` : shiftHours(shift)}
                  {shift.endMinute <= shift.startMinute ? " (qua đêm)" : ""} · {formatHours(shift.requiredMinutes)} giờ · {shift.workUnits} công · {SOURCE_LABELS[schedule!.source]}
                  {schedule!.note ? ` · ${schedule!.note}` : ""}
                </small>
              </div>
            </div>
          </>
        ) : (
          <p className="attendance-detail-empty">
            {schedule && !schedule.employed
              ? "Ngày này nằm ngoài thời gian làm việc của bạn."
              : schedule
                ? "Bạn không có ca làm việc ngày này."
                : "Chưa xem được lịch ca của bạn."}
          </p>
        )}
        {schedule?.holiday ? (
          <p className="attendance-detail-holiday">
            {schedule.holiday.type === "compensatory_workday" ? "Ngày làm bù" : "Ngày nghỉ lễ"}: <strong>{schedule.holiday.name}</strong>
            {schedule.holiday.type !== "compensatory_workday" ? (schedule.holiday.paid ? " · có hưởng công" : " · không hưởng công") : null}
          </p>
        ) : null}

        {day.computed&&<><p className="attendance-detail-shift">Kết quả theo mẫu {day.computed.name}</p><dl className="attendance-detail-table"><div><dt>{day.computed.unit}</dt><dd>{day.computed.value??"—"}</dd></div>{day.computed.columns.map((column,index)=><div key={index}><dt>{column.label}</dt><dd>{column.value??"—"}</dd></div>)}</dl></>}
        <p className="attendance-detail-shift">Kết quả tính công gốc</p>
        {result ? (
          <>
            <dl className="attendance-detail-table">
              <div>
                <dt>Trạng thái</dt>
                <dd className={VIOLATIONS.has(result.status) || result.status === "absent" ? "is-danger" : undefined}>{STATUS_LABELS[result.status]}</dd>
              </div>
              {result.lateMinutes > 0 ? (
                <div>
                  <dt>Đi muộn</dt>
                  <dd className="is-danger">{result.lateMinutes} phút</dd>
                </div>
              ) : null}
              {result.earlyMinutes > 0 ? (
                <div>
                  <dt>Về sớm</dt>
                  <dd className="is-danger">{result.earlyMinutes} phút</dd>
                </div>
              ) : null}
              <div>
                <dt>Giờ làm trong ca</dt>
                <dd>{formatHours(result.workedMinutes)} giờ</dd>
              </div>
              {result.outsideShiftMinutes > 0 ? (
                <div>
                  <dt>Giờ ngoài ca</dt>
                  <dd>{formatHours(result.outsideShiftMinutes)} giờ</dd>
                </div>
              ) : null}
              {result.nightMinutes > 0 ? (
                <div>
                  <dt>Giờ làm đêm</dt>
                  <dd>{formatHours(result.nightMinutes)} giờ</dd>
                </div>
              ) : null}
              <div>
                <dt>Số công làm việc</dt>
                <dd>{result.workUnits}</dd>
              </div>
              {credit && credit.holidayPaid > 0 ? <div><dt>Công lễ</dt><dd>{credit.holidayPaid}</dd></div> : null}
              {credit && credit.leavePaid > 0 ? <div><dt>Công nghỉ có lương</dt><dd>{credit.leavePaid}</dd></div> : null}
              {credit && credit.onlinePaid > 0 ? <div><dt>Công làm online</dt><dd>{credit.onlinePaid}</dd></div> : null}
              {result.leave?.map(item => <div key={`${item.code}:${item.paid}`}><dt>{item.name} ({item.symbol})</dt><dd>{item.units} công · {item.paid ? "có lương" : "không lương"}</dd></div>)}
            </dl>
            <p className="attendance-detail-meta">
              {result.punchCount} lần chấm · cập nhật {formatTime(result.calculatedAt)} {formatDayMonth(result.calculatedAt)} từ{" "}
              {CHANGE_SOURCE_LABELS[result.lastChangeSource] ?? result.lastChangeSource}
              {result.flags.includes("needs_explanation") ? " · cần giải trình" : ""}
              {result.flags.includes("adjusted") ? " · đã sửa tay" : ""}
            </p>
          </>
        ) : (
          <p className="attendance-detail-empty">{day.isFuture ? "Chưa tới ngày này." : "Ngày này chưa được tính công."}</p>
        )}
        </div>
      </section>
    </div>
  );
}

// "22/10" in Vietnam time.
function formatDayMonth(value: string) {
  const [, month, day] = vietnamDate(new Date(value)).split("-");
  return `${day}/${month}`;
}

const isScheduledDay = (day: AttendanceDay) => Boolean(day.schedule?.employed && day.schedule.shift && !isDayOffHoliday(day.schedule));

// Units of the shifts still scheduled after today; null once the month is over.
function remainingScheduledUnits(days: AttendanceDay[], month: string) {
  const today = vietnamDate(new Date());
  return month < today.slice(0, 7) ? null : days
    .filter((day) => !day.isEmpty && day.date && day.date > today && isScheduledDay(day))
    .reduce((total, day) => total + day.schedule!.shift!.workUnits, 0);
}

function AttendanceStatsPanel({ days, month, scheduleAvailable, groupStandard, compact = false, advance = false }: { days: AttendanceDay[]; month: string; scheduleAvailable: boolean; groupStandard?: MonthStandard | null; compact?: boolean; advance?: boolean }) {
  const [activeStatTab, setActiveStatTab] = useState<"active" | "inactive">("active");
  const [year, monthNumber] = month.split("-").map(Number);
  const monthDays = days.filter((day) => !day.isEmpty);
  const results = monthDays.flatMap((day) => (day.result ? [day.result] : []));
  const sum = (pick: (result: AttendanceDayResult) => number) => results.reduce((total, result) => total + pick(result), 0);
  const round = (value: number) => String(Number(value.toFixed(2)));
  const workUnits = sum((result) => result.workUnits);
  const credits = monthDays.flatMap(day => day.result ? [attendanceCredit(day.result, day.schedule)] : []);
  const total = (key: "holidayPaid" | "leavePaid" | "onlinePaid" | "leaveUnpaid" | "minutes") => credits.reduce((value, item) => value + item[key], 0);
  const creditedUnits = workUnits + total("holidayPaid") + total("leavePaid") + total("onlinePaid");
  const workedHours = sum((result) => result.workedMinutes) / 60;
  const creditedHours = total("minutes") / 60;
  // Standard: the shifts scheduled this month, minus days off for a holiday.
  const scheduled = monthDays.filter(isScheduledDay);
  // AT-25: a group rule set in Cài đặt → Công chuẩn replaces the schedule's figure.
  const standardUnits = groupStandard ? groupStandard.units : scheduled.reduce((total, day) => total + day.schedule!.shift!.workUnits, 0);
  const standardHours = groupStandard ? groupStandard.hours : scheduled.reduce((total, day) => total + day.schedule!.shift!.requiredMinutes / 60, 0);
  const standard = (value: number) => (groupStandard || scheduleAvailable ? round(value) : "--");
  // AT-47 Ứng trước ngày công: worked so far plus the shifts still scheduled after today.
  const remainingUnits = advance && scheduleAvailable ? remainingScheduledUnits(days, month) : null;
  const hours = (pick: (result: AttendanceDayResult) => number | undefined) => round(sum((result) => pick(result) ?? 0) / 60);
  const count = (match: (result: AttendanceDayResult) => boolean) => String(results.filter(match).length);
  const overtimeMinutes = sum((result) => result.overtimeMinutes ?? 0);
  const absentUnits = monthDays.reduce((value, day) => value + (day.result?.status === "absent" ? day.result.shift?.workUnits ?? day.schedule?.shift?.workUnits ?? 0 : 0), 0);
  const onTrip = results.some((result) => result.flags.includes("business_trip") || result.approvedRequestTypes?.includes("business_trip"));
  // The 1Office list in its order. This board has no formulas: fines are 0 until a timesheet
  // template sets them, and "--" marks figures only a template can work out.
  const generatedStats: AttendanceStat[] = [
    ...(remainingUnits !== null ? [{ label: "Công tạm tính đến cuối tháng", value: round(creditedUnits + remainingUnits) }] : []),
    { label: "Công làm việc", value: round(workUnits) },
    { label: "Giờ làm việc thực tính", value: round(workedHours) },
    { label: groupStandard ? `Số công chuẩn (${groupStandard.rule ?? "theo nhóm"})` : "Số công chuẩn (theo lịch ca)", value: standard(standardUnits) },
    { label: "Số lần đi muộn", value: count((result) => result.lateMinutes > 0) },
    { label: "Số lần về sớm", value: count((result) => result.earlyMinutes > 0) },
    { label: "Số phút đi muộn", value: String(sum((result) => result.lateMinutes)) },
    { label: "Số phút về sớm", value: String(sum((result) => result.earlyMinutes)) },
    { label: "Số công nghỉ không lý do", value: round(absentUnits) },
    { label: "Số lần quên check in/out", value: count((result) => result.status === "missing_checkin" || result.status === "missing_checkout") },
    { label: "Giờ làm việc thực tính ban đêm", value: hours((result) => result.nightMinutes) },
    { label: "Giờ làm việc thực tính ban ngày", value: hours((result) => Math.max(0, result.workedMinutes - result.nightMinutes)) },
    { label: "Công làm thêm", value: overtimeMinutes ? "--" : "0" },
    { label: "Giờ làm thêm", value: round(overtimeMinutes / 60) },
    { label: "Công ăn làm thêm", value: "--" },
    { label: "Công ăn theo ca", value: "--" },
    { label: "Công ăn", value: "--" },
    { label: "Tiền phạt đi muộn", value: "₫0" },
    { label: "Tiền phạt về sớm", value: "₫0" },
    { label: "Tiền phạt nghỉ không lý do", value: "₫0" },
    { label: "Tiền phạt quên check in/out", value: "₫0" },
    { label: "Tiền phạt chấm công", value: "₫0" },
    { label: "Công phạt đi muộn", value: "0" },
    { label: "Công phạt về sớm", value: "0" },
    { label: "Công phạt nghỉ không lý do", value: "0" },
    { label: "Công phạt quên check in/out", value: "0" },
    { label: "Công theo ca", value: round(workUnits) },
    { label: "Công lễ", value: round(total("holidayPaid")) },
    { label: "Công công tác", value: onTrip ? "--" : "0" },
    { label: "Giờ làm thêm ban đêm", value: hours((result) => (result.otNormalNightMinutes ?? 0) + (result.otRestNightMinutes ?? 0) + (result.otHolidayNightMinutes ?? 0)) },
    { label: "Giờ làm thêm trong ngày lễ", value: hours((result) => (result.otHolidayDayMinutes ?? 0) + (result.otHolidayNightMinutes ?? 0)) },
    { label: "Giờ làm thêm trong ngày nghỉ tuần", value: hours((result) => (result.otRestDayMinutes ?? 0) + (result.otRestNightMinutes ?? 0)) },
    { label: "Giờ làm thêm trong ngày đi làm", value: hours((result) => (result.otNormalDayMinutes ?? 0) + (result.otNormalNightMinutes ?? 0)) },
    { label: "Làm thêm ngày thường ca ngày", value: hours((result) => result.otNormalDayMinutes) },
    { label: "Làm thêm ngày thường ca đêm", value: hours((result) => result.otNormalNightMinutes) },
    { label: "Làm thêm ngày nghỉ ca ngày", value: hours((result) => result.otRestDayMinutes) },
    { label: "Làm thêm ngày nghỉ ca đêm", value: hours((result) => result.otRestNightMinutes) },
    { label: "Làm thêm ngày lễ ca ngày", value: hours((result) => result.otHolidayDayMinutes) },
    { label: "Làm thêm ngày lễ ca đêm", value: hours((result) => result.otHolidayNightMinutes) },
    { label: "Số công tăng ca", value: "" },
    { label: "Số giờ tăng ca", value: "" },
    { label: "Số công nghỉ phép", value: round(total("leavePaid") + total("leaveUnpaid")) },
    // Helios figures without a 1Office counterpart.
    { label: "Công nghỉ có lương", value: round(total("leavePaid")) },
    { label: "Công làm online", value: round(total("onlinePaid")) },
    { label: "Công nghỉ không lương", value: round(total("leaveUnpaid")) },
    { label: "Số ngày có ca", value: scheduleAvailable ? String(scheduled.length) : "--" },
    { label: "Số ngày vắng", value: count((result) => result.status === "absent") },
    { label: "Giờ ngoài ca", value: hours((result) => result.outsideShiftMinutes) }
  ];
  const standardSource = groupStandard ? groupStandard.rule ?? "Theo nhóm" : "Theo lịch ca";
  const populated = (item: AttendanceStat) => Number.isFinite(Number(item.value)) && Number(item.value) !== 0;
  const visibleStats = compact && results.length === 0 ? [] : activeStatTab === "active"
    ? generatedStats.filter(populated)
    : generatedStats.filter(item => !populated(item));

  return (
    <aside className="attendance-stats-panel" aria-labelledby="attendance-stats-title">
      <header className="attendance-stats-header">
        <h2 id="attendance-stats-title">Thống kê T{pad(monthNumber)}, {year}</h2>
      </header>

      <div className="attendance-summary-grid">
        <article className="attendance-summary-card">
          <span>
            <CalendarCheck size={18} weight="duotone" aria-hidden="true" />
          </span>
          <div>
            <p>Công thực tế</p>
            <strong>
              {round(creditedUnits)}<span title={"Công chuẩn · " + standardSource}>/{standard(standardUnits)}</span>
            </strong>
          </div>
        </article>
        <article className="attendance-summary-card">
          <span>
            <Clock size={18} weight="duotone" aria-hidden="true" />
          </span>
          <div>
            <p>Giờ làm thực tế</p>
            <strong>
              {round(creditedHours)}<span title={"Giờ chuẩn · " + standardSource}>/{standard(standardHours)}</span>
            </strong>
          </div>
        </article>
      </div>

      <div className="attendance-stat-tabs" role="tablist" aria-label="Loại dữ liệu công">
        <button
          className={activeStatTab === "active" ? "is-active" : undefined}
          type="button"
          role="tab"
          aria-selected={activeStatTab === "active"}
          onClick={() => setActiveStatTab("active")}
        >
          Dữ liệu phát sinh
        </button>
        <button
          className={activeStatTab === "inactive" ? "is-active" : undefined}
          type="button"
          role="tab"
          aria-selected={activeStatTab === "inactive"}
          onClick={() => setActiveStatTab("inactive")}
        >
          Dữ liệu không phát sinh
        </button>
      </div>

      {visibleStats.length > 0 && <dl className="attendance-stat-list">
        {visibleStats.map((item) => (
          <div key={item.label}>
            <dt>{item.label}</dt>
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>}
    </aside>
  );
}

export function DashboardAttendanceStats({ data, schedule, standard }: {
  data: AttendanceData;
  schedule: MyScheduleData;
  standard?: MonthStandard | null;
}) {
  const days = buildAttendanceDays(schedule.month, data.days, schedule.source === "api" ? schedule.days : null);
  return (
    <AttendanceStatsPanel
      compact
      days={days}
      groupStandard={standard}
      month={schedule.month}
      scheduleAvailable={schedule.source === "api"}
    />
  );
}

// AT-09: personal monthly attendance calendar with each day's shift from the schedule. Pages key it
// by month, so selection and the picker reset when the month changes.
export function AttendanceBoard({
  device,
  requestOptions,
  data,
  moduleTabs,
  schedule,
  standard,
  advance = false,
  timeFormat = "24h",
  templateReport,
  confirmation,
  notices = [],
  className=""
}: {
  className?:string;
  templateReport?:PersonalTemplateReport;
  confirmation?: MyMonthConfirmation | null;
  notices?: PageNotice[];
  device?: MyDeviceData | null;
  requestOptions?: AttendanceRequestOptions | null;
  data: AttendanceData;
  moduleTabs: ReactNode;
  schedule: MyScheduleData;
  standard?: MonthStandard | null;
  advance?: boolean;
  timeFormat?: TimeFormat;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const calendarPanelRef = useRef<HTMLDivElement>(null);
  const month = schedule.month;
  const [year, monthNumber] = month.split("-").map(Number);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [detailPosition, setDetailPosition] = useState<AttendanceDetailPosition>({ top: 0, left: 0 });
  const [deviceOpen, setDeviceOpen] = useState(false);
  const [isNavigating, startNavigation] = useTransition();
  const scheduleDays = schedule.source === "api" ? schedule.days : null;
  const attendanceDays = useMemo(() => templateReport?buildPersonalTemplateDays(templateReport,data.days,scheduleDays,timeFormat):buildAttendanceDays(month, data.days, scheduleDays, timeFormat), [data.days, month, scheduleDays, timeFormat,templateReport]);
  const detailDay = attendanceDays.find((day) => day.date === selectedDate) ?? null;

  const [flash, setFlash] = useState<PageNotice | null>(null);
  const formulaIssues = [...new Set(templateReport?.rows.flatMap((row) => row.formulaIssues) ?? [])];
  const toasts: PageNotice[] = [
    ...notices,
    ...(data.source === "unavailable" && !data.blocked ? [{ id: "data", tone: "error" as const, title: "Chưa tải được dữ liệu chấm công", text: data.error }] : []),
    ...(schedule.source === "unavailable" ? [{ id: "schedule", tone: "error" as const, title: "Chưa xem được lịch ca", text: schedule.error }] : []),
    ...(formulaIssues.length ? [{ id: "formula", tone: "error" as const, title: "Kết quả còn lỗi công thức", text: formulaIssues.slice(0, 2).join(" ") + (formulaIssues.length > 2 ? ` Và ${formulaIssues.length - 2} lỗi khác.` : "") }] : []),
    ...(confirmation && needsMonthAnswer(confirmation) ? [{ id: "confirmation", tone: "info" as const, text: monthAnswerNotice(confirmation) }] : []),
    ...(flash ? [flash] : [])
  ];

  function goToMonth(target: string) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("month", target);
    setSelectedDate(null);
    startNavigation(() => router.push(`${pathname}?${params.toString()}` as Route, { scroll: false }));
  }

  useEffect(() => {
    const resized = () => {
      if (!document.querySelector("dialog[open]")) setSelectedDate(null);
    };
    window.addEventListener("resize", resized);
    return () => window.removeEventListener("resize", resized);
  }, []);

  function handleSelectDay(day: AttendanceDay, event: MouseEvent<HTMLButtonElement>) {
    const panel = calendarPanelRef.current;

    if (panel) {
      const panelRect = panel.getBoundingClientRect();
      const cellRect = event.currentTarget.getBoundingClientRect();
      const edge = 16;
      const dialogWidth = 524;
      const dialogHeight = requestOptions ? 228 : 465;
      const hasRightSpace = cellRect.right + dialogWidth <= window.innerWidth - edge;
      const rawLeft = hasRightSpace ? cellRect.right - panelRect.left : cellRect.left - panelRect.left - dialogWidth;
      const minLeft = edge - panelRect.left;
      const maxLeft = window.innerWidth - edge - dialogWidth - panelRect.left;
      const rawTop = cellRect.top - panelRect.top;
      const maxTop = window.innerHeight - edge - dialogHeight - panelRect.top;

      setDetailPosition({
        left: Math.max(minLeft, Math.min(rawLeft, maxLeft)),
        top: Math.max(edge - panelRect.top, Math.min(rawTop, maxTop))
      });
    }

    setSelectedDate(day.date ?? null);
  }

  return (
    <main className={`attendance-board-page ${className}`} aria-label="Bảng công">
      <PageToasts items={toasts} />
      <header className="attendance-board-toolbar">
        {moduleTabs}

        <AttendanceConfirmationButton data={confirmation} onOpen={() => setSelectedDate(null)}
          onSaved={text => setFlash({ id: "saved-" + Date.now(), tone: "success", text })}/>
        {device && <button className="attendance-device-toggle" type="button" aria-haspopup="dialog"
          onClick={() => { setSelectedDate(null); setDeviceOpen(true); }}>
          <Clock size={16} aria-hidden/> Chấm công<span> GPS/Wi-Fi</span>
        </button>}
        <FormMonthPicker compact required={false} disabled={isNavigating} label={pad(monthNumber) + "/" + year}
          value={pad(monthNumber) + "/" + year} currentYear={year}
          onChange={value => goToMonth(value.slice(3) + "-" + value.slice(0, 2))}/>
      </header>
      {deviceOpen && device && <CheckInDialog data={device} onClose={() => setDeviceOpen(false)}
        onNotice={({ tone, text }) => setFlash({ id: "punch-" + Date.now(), tone, text })}/>}

      {data.blocked ? <StateBlock title="Không xem được bảng chấm công tháng này">{data.error}</StateBlock> : null}

      {data.blocked ? null : <section className={isNavigating ? "attendance-board-layout is-loading" : "attendance-board-layout"} aria-busy={isNavigating}>
        <div className="attendance-calendar-panel" aria-labelledby="attendance-calendar-title" ref={calendarPanelRef}>
          <h2 className="sr-only" id="attendance-calendar-title">
            Bảng công tháng {pad(monthNumber)}/{year}
          </h2>
          <div className="attendance-calendar-grid">
            {weekdays.map((weekday) => (
              <div className="attendance-weekday" key={weekday}>
                {weekday}
              </div>
            ))}
            {attendanceDays.map((day, index) => (
              <AttendanceDayCell day={day} isSelected={Boolean(day.date) && day.date === selectedDate} key={day.date ?? `empty-${index}`} onSelect={handleSelectDay} />
            ))}
          </div>
          {detailDay ? <AttendanceDetailDialog key={detailDay.date} requestOptions={requestOptions} day={detailDay} onClose={() => setSelectedDate(null)} position={detailPosition} timeFormat={timeFormat} /> : null}
        </div>

        {templateReport?<PersonalTemplateStats data={templateReport} month={month} remainingUnits={advance&&schedule.source==="api"?remainingScheduledUnits(attendanceDays,month):null}/>:<AttendanceStatsPanel advance={advance} days={attendanceDays} groupStandard={standard} month={month} scheduleAvailable={schedule.source === "api"} />}
      </section>}
    </main>
  );
}
