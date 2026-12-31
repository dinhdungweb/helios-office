"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AttendanceRequestMenu, calendarRequestLabels } from "@/components/attendance/attendance-request-menu";
import { StatusBadge } from "@/components/user/request-status-badge";
import type { AttendanceDayResult, MyScheduleDay } from "@/lib/attendance-api";
import { clockLabel, type TimeFormat } from "@/lib/attendance-clock";
import { punctuality } from "@/lib/attendance-day-punctuality";
import { penaltyRows } from "@/lib/attendance-day-penalties";
import type { AttendanceRequestOptions } from "@/lib/attendance-request-options";
import type { DayPenalty } from "@/lib/attendance-template-types";
import { CheckCircle, Clock, X } from "@/lib/icons";
import { punchLine, readMyAttendanceDay, requestHours, type MyAttendanceDayResult } from "@/lib/my-attendance-day";
import { attendanceCredit } from "@/lib/personal-attendance-presentation";
import css from "./attendance-day-popup.module.css";

type Figures = { hours: number | null; units: number | null } | null;
export type PopupDay = {
  date?: string;
  fullDate?: string;
  schedule?: MyScheduleDay;
  result?: AttendanceDayResult;
  computed?: { penalties: DayPenalty[]; shiftFigures: Figures; dayFigures: Figures };
};

const number = (value: number) => String(Number(value.toFixed(2)));
// 1Office writes "8:30" on this popup, without the leading zero.
const short = (time: string) => time.replace(/^0(?=\d)/, "");
const minuteTime = (minute: number) => `${Math.floor(minute / 60) % 24}:${String(minute % 60).padStart(2, "0")}`;

// AT-24: a day of the personal timesheet, laid out as 1Office does. A block
// without data is left out.
export function AttendanceDayPopup({ day, onClose, position, requestOptions, timeFormat = "24h" }: {
  day: PopupDay;
  onClose: () => void;
  position: { top: number; left: number };
  requestOptions?: AttendanceRequestOptions | null;
  timeFormat?: TimeFormat;
}) {
  const popup = useRef<HTMLElement>(null);
  const [offset, setOffset] = useState(0);
  const [detail, setDetail] = useState<MyAttendanceDayResult | null>(null);
  const { date, schedule, computed } = day;
  const result = day.result ?? null;

  useEffect(() => {
    if (!date) return;
    const request = new AbortController();
    void readMyAttendanceDay(date, request.signal).then(value => {
      if (!request.signal.aborted) setDetail(value);
    });
    return () => request.abort();
  }, [date]);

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

  const credit = result ? attendanceCredit(result, schedule) : null;
  const hours = computed?.dayFigures?.hours ?? (credit ? credit.minutes / 60 : 0);
  const units = computed?.dayFigures?.units ?? (credit ? credit.workUnits + credit.leavePaid + credit.onlinePaid + credit.holidayPaid : 0);
  const checkIn = result?.checkIn ? clockLabel(result.checkIn, timeFormat) : "";
  const checkOut = result?.checkOut ? clockLabel(result.checkOut, timeFormat) : "";
  const late = result?.lateMinutes ?? 0;
  const early = result?.earlyMinutes ?? 0;
  const shift = schedule?.shift ?? null;
  const penalties = result ? penaltyRows(computed?.penalties ?? [], result) : [];
  const { punches, requests } = detail?.ok ? detail.data : { punches: [], requests: [] };
  const holiday = schedule?.holiday;

  const card = (label: string, time: string, side: "in" | "out", violation: number, notes: [string, string]) => {
    const state = result && time ? punctuality(result, side) : "unknown";
    return <article className={css.card} data-tone={!time ? "empty" : state === "violation" ? "danger" : state === "on_time" ? "success" : "plain"}>
      <span>{label}</span>
      <strong>{time ? short(time) : "__:__"}</strong>
      {state === "unknown" ? null : <small>{state === "violation" ? `${notes[0]} ${violation}p` : notes[1]}</small>}
      {state === "on_time" ? <CheckCircle size={20} weight="duotone" aria-hidden /> : null}
    </article>;
  };

  return (
    <div className={css.layer} role="presentation">
      <section ref={popup} className={css.popup} style={{ top: position.top + offset, left: position.left }}
        role="dialog" aria-labelledby="attendance-detail-title" aria-busy={!detail}>
        <header className={css.header}>
          <h2 id="attendance-detail-title">Chấm công, ngày {day.fullDate}</h2>
          <button className="icon-button" type="button" aria-label="Đóng chi tiết chấm công" onClick={onClose}>
            <X size={18} weight="duotone" aria-hidden />
          </button>
        </header>
        <div className={css.body}>
          <div className={css.cards}>
            {card("Giờ vào", checkIn, "in", late, ["Đến muộn", "Đến đúng giờ"])}
            {card("Giờ ra", checkOut, "out", early, ["Về sớm", "Về đúng giờ"])}
            <article className={css.card} data-tone="units">
              <span>{hours > 0 ? <><Clock size={14} aria-hidden /> {number(hours)}h</> : "-"}</span>
              <i aria-hidden />
              <strong title="Công được hưởng">{number(units)}</strong>
            </article>
          </div>

          {holiday ? <p className={css.note}>
            {holiday.type === "compensatory_workday" ? "Ngày làm bù" : "Ngày nghỉ lễ"}: {holiday.name}
          </p> : null}
          {schedule && !schedule.employed ? <p className={css.note}>Ngày này nằm ngoài thời gian làm việc của bạn.</p> : null}

          {shift ? <section className={css.block}>
            <h3>Ca làm việc {shift.name} - {shift.code}</h3>
            <dl>
              <div><dt>Thời gian</dt><dd>{minuteTime(shift.startMinute)} - {minuteTime(shift.endMinute)}</dd></div>
              {result ? <>
                <div><dt>Số giờ</dt><dd>{number(computed?.shiftFigures?.hours ?? result.workedMinutes / 60)}</dd></div>
                <div><dt>Số công</dt><dd>{number(computed?.shiftFigures?.units ?? result.workUnits)}</dd></div>
              </> : null}
              {checkIn || checkOut ? <div><dt>Chốt vân tay</dt><dd>{checkIn || "__:__"} - {checkOut || "__:__"}</dd></div> : null}
            </dl>
          </section> : null}

          {penalties.length ? <section className={css.block}>
            <h3>Tiền phạt</h3>
            <dl>{penalties.map(row => <div key={row.key}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl>
          </section> : null}

          {punches.length ? <section className={css.block}>
            <h3>Chốt công trong ngày</h3>
            <ul>{punches.map((punch, index) => {
              const line = punchLine(punch);
              return <li key={index}>{line.at}, <span>{line.place}</span></li>;
            })}</ul>
          </section> : null}

          {requests.length ? <section className={css.block}>
            <h3>Đơn từ trong ngày</h3>
            <ul className={css.requests}>{requests.map(request => <li key={request.id}>
              <Link href={`/user/requests/detail?id=${encodeURIComponent(request.id)}` as Route}>{calendarRequestLabels[request.type] ?? "Đơn từ"}</Link>
              <span>{requestHours(request.windows)}</span>
              <StatusBadge status={request.status} />
            </li>)}</ul>
          </section> : null}

          {detail && !detail.ok ? <p className={css.note} role="alert">{detail.error}</p> : null}
        </div>
        {requestOptions && date ? <AttendanceRequestMenu date={date} options={requestOptions} close={onClose} /> : null}
      </section>
    </div>
  );
}
