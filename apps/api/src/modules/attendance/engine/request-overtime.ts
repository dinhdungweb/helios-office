import type { PunchPairingMode } from "@prisma/client";
import { localDate } from "./zoned-time";
import { unionIntervals } from "./attendance-engine";

export type RecordedPunch = { time: Date; direction?: "in" | "out" | null };
type Span = { start: number; end: number };

// Only real punches (including approved check-in/out corrections) may satisfy Chốt=Có.
// Synthetic punches borrowed from other overtime rows and automatic shifts never enter here.
export function recordedOvertimeSpans(window: Span, punches: RecordedPunch[], pairing: PunchPairingMode = "first_last", timeZone?: string): Span[] {
  const unique = new Map<number, RecordedPunch>();
  for (const punch of punches) {
    const time = punch.time.getTime();
    if (Number.isFinite(time) && (punch.direction || !unique.has(time))) unique.set(time, punch);
  }

  const ordered = [...unique].sort(([a], [b]) => a - b);
  // An unlabelled reader can record several punches at either endpoint.
  // Do not discard an odd final checkout in a single local first/last day.
  if (pairing === "first_last" && timeZone && ordered.length >= 2 && ordered.every(([, p]) => !p.direction)) {
    const day = localDate(window.start, timeZone);
    const first = ordered[0][0], last = ordered[ordered.length - 1][0];
    if (localDate(window.end - 1, timeZone) === day && localDate(first, timeZone) === day && localDate(last, timeZone) === day) {
      const start = Math.max(first, window.start), end = Math.min(last, window.end);
      return end > start ? [{ start, end }] : [];
    }
  }

  // Form complete pairs before applying first/last. Otherwise the first punch of
  // yesterday's day shift and the last of today's fabricate an entire night shift.
  const spans: Span[] = [];
  let start: number | null = null;
  for (const [time, punch] of ordered) {
    if (punch.direction === "in" || (!punch.direction && start === null)) {
      start = time;
      continue;
    }
    if (start !== null && time > window.start && start < window.end) {
      spans.push({ start: Math.max(window.start, start), end: Math.min(window.end, time) });
    }
    start = null;
  }
  if (pairing === "first_last" && spans.length) return [{ start: spans[0].start, end: spans[spans.length - 1].end }];
  return unionIntervals(spans);
}
