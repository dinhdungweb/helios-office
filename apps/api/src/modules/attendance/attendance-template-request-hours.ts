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

export function templateAbsenceHours(windows: TemplateRequestWindows | undefined, employeeId: string, date: string, from: string | null, to: string | null, timezone: string): number | null {
  const spans = windows?.get(employeeId + ":" + date);
  if (!spans || !from || !to || !/^\d{2}:\d{2}$/.test(from) || !/^\d{2}:\d{2}$/.test(to)) return null;
  const minute = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3));
  const begin = minute(from), finish = minute(to);
  if (begin >= 1440 || finish >= 1440 || begin >= finish || Number(from.slice(3)) >= 60 || Number(to.slice(3)) >= 60) return null;
  const start = zonedInstant(date, begin, timezone), end = zonedInstant(date, finish, timezone);
  return Math.round(spans.reduce((total, span) => total + Math.max(0, Math.min(end, span.end) - Math.max(start, span.start)), 0) / 3600000 * 1e6) / 1e6;
}
