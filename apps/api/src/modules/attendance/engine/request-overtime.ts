import type { PunchPairingMode } from "@prisma/client";
import { localDate } from "./zoned-time";
import { unionIntervals } from "./attendance-engine";

export type RecordedPunch = { time: Date; direction?: "in" | "out" | null };
type Span = { start: number; end: number };

// Only real punches (including approved check-in/out corrections) may satisfy Chốt=Có.
// Synthetic punches borrowed from other overtime rows and automatic shifts never enter here.
export function recordedOvertimeSpans(window: Span, punches: RecordedPunch[], pairing: PunchPairingMode = "first_last", timeZone?: string): Span[] {
  return matchRecordedOvertime(window, punches, pairing, timeZone)?.spans ?? [];
}

// Keep the actual endpoints for the report. Only the part inside the approval earns credit.
export function matchRecordedOvertime(window: Span, punches: RecordedPunch[], pairing: PunchPairingMode, timeZone?: string) {
  const unique = new Map<number, RecordedPunch>();
  for (const punch of punches) {
    const time = punch.time.getTime();
    if (Number.isFinite(time) && (punch.direction || !unique.has(time))) unique.set(time, punch);
  }

  const ordered = [...unique].sort(([a], [b]) => a - b);
  const unlabelled = pairing === "first_last" && ordered.length >= 2 && ordered.every(([, p]) => !p.direction);
  if (unlabelled && timeZone) {
    const day = localDate(window.start, timeZone);
    const first = ordered[0][0], last = ordered[ordered.length - 1][0];
    if (localDate(window.end - 1, timeZone) === day && localDate(first, timeZone) === day && localDate(last, timeZone) === day) {
      const start = Math.max(first, window.start), end = Math.min(last, window.end);
      return end > start ? { first, last, spans: [{ start, end }] } : null;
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
      spans.push({ start, end: time });
    }
    start = null;
  }
  if (!spans.length) return null;
  const first = spans[0].start;
  // Trial 549: 22:50, 23:45, 00:15 for 23:00–01:30 ends at 00:15.
  // Only extend an overlapping pair, never to an unrelated next-day shift.
  const last = unlabelled && start !== null && start <= window.end
    ? start : spans[spans.length - 1].end;
  const matched = pairing === "first_last" ? [{ start: first, end: last }] : spans;
  const clipped = matched.map(span => ({
    start: Math.max(window.start, span.start), end: Math.min(window.end, span.end),
  }));
  return { first, last, spans: pairing === "first_last" ? clipped : unionIntervals(clipped) };
}
