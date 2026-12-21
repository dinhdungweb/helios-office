import type {Shift} from "@prisma/client";
import {offsetFromStart, readSegments, segmentSpans, shiftLengthMinutes} from "../shifts/shift-rules";
import {zonedInstant} from "./engine/zoned-time";

type Window = {start: number; end: number};
type Part = {shiftId: string | null; scheduledStart?: Date | string | null; scheduledEnd?: Date | string | null};
export type RequestHoursDay = Part & {employeeId: string; workDate: Date; policySnapshot: unknown};
export type TemplateRequestWindows = ReadonlyMap<string, readonly Window[] | null>;

// Union the actual working spans, so overlapping assigned shifts do not count the
// same approved absence twice. Old/changed/ambiguous schedules stay unavailable.
export function templateRequestWindows(days: RequestHoursDay[], shifts: ReadonlyMap<string, Shift>): TemplateRequestWindows {
  const result = new Map<string, Window[] | null>();
  for (const day of days) {
    const key = day.employeeId + ":" + day.workDate.toISOString().slice(0, 10);
    const snapshot = day.policySnapshot as {shiftParts?: Part[]; timezone?: string} | null;
    const parts = snapshot?.shiftParts?.length ? snapshot.shiftParts : day.shiftId ? [day] : [];
    const windows: Window[] = [];
    let missing = false;
    for (const part of parts) {
      const shift = shifts.get(part.shiftId ?? "");
      const begin = part.scheduledStart ?? (parts.length === 1 ? day.scheduledStart : null);
      const finish = part.scheduledEnd ?? (parts.length === 1 ? day.scheduledEnd : null);
      const start = begin ? new Date(begin).getTime() : NaN;
      const end = finish ? new Date(finish).getTime() : NaN;
      const clock = Number.isFinite(start) ? new Intl.DateTimeFormat("en-GB", {timeZone: snapshot?.timezone ?? "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23"}).format(new Date(start)).split(":").map(Number) : [];
      if (!shift || shift.type !== "fixed" || !Number.isFinite(start) || !Number.isFinite(end) || clock[0] * 60 + clock[1] !== shift.startMinute || end - start !== shiftLengthMinutes(shift.startMinute, shift.endMinute) * 60000) {
        missing = true;
        break;
      }
      const segments = readSegments(shift.segments);
      const spans = segments ? segmentSpans(segments) : shift.breakStartMinute != null && shift.breakEndMinute != null
        ? [{start: 0, end: offsetFromStart(shift.startMinute, shift.breakStartMinute)}, {start: offsetFromStart(shift.startMinute, shift.breakEndMinute), end: (end - start) / 60000}]
        : [{start: 0, end: (end - start) / 60000}];
      windows.push(...spans.map(span => ({start: start + span.start * 60000, end: start + span.end * 60000})).filter(span => span.end > span.start));
    }
    const merged: Window[] = [];
    for (const window of windows.sort((a, b) => a.start - b.start)) {
      const previous = merged.at(-1);
      if (previous && previous.end >= window.start) previous.end = Math.max(previous.end, window.end);
      else merged.push({...window});
    }
    result.set(key, missing ? null : merged);
  }
  return result;
}

// Trial 552 exports 59 minutes as 0.99 absence hours. Do not use this
// display unit to deduct worked time or to change the approved request.
export function absenceHoursFromMinutes(minutes: number) {
  return Math.ceil(minutes * 100 / 60) / 100;
}

export function templateAbsenceHours(windows: TemplateRequestWindows | undefined, employeeId: string, date: string, from: string | null, to: string | null, timezone: string): number | null {
  const spans = windows?.get(employeeId + ":" + date);
  if (!spans || !from || !to || !/^\d{2}:\d{2}$/.test(from) || !/^\d{2}:\d{2}$/.test(to)) return null;
  const minute = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  const begin = minute(from), finish = minute(to);
  if (begin >= 1440 || finish >= 1440 || begin >= finish || Number(from.slice(3)) >= 60 || Number(to.slice(3)) >= 60) return null;
  const start = zonedInstant(date, begin, timezone), end = zonedInstant(date, finish, timezone);
  const elapsed = spans.reduce((total, span) =>
    total + Math.max(0, Math.min(end, span.end) - Math.max(start, span.start)), 0);
  return absenceHoursFromMinutes(elapsed / 60000);
}

// For an absence starting during a break and continuing into the next
// work span, MEETINGS starts at the first working minute (Trial 552).
export function templateAbsenceStart(windows: TemplateRequestWindows | undefined, employeeId: string,
  date: string, from: string, timezone: string) {
  const spans = windows?.get(employeeId + ":" + date);
  if (!spans || spans.length < 2) return from;
  const [hour, minute] = from.split(":").map(Number);
  const start = zonedInstant(date, hour * 60 + minute, timezone);
  const next = spans.find((span, i) => i > 0 && spans[i - 1].end <= start && start < span.start);
  return next ? new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).format(next.start) : from;
}
