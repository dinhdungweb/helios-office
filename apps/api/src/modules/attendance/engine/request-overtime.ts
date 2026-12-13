import type { PunchPairingMode } from "@prisma/client";
import { unionIntervals } from "./attendance-engine";

export type RecordedPunch = { time: Date; direction?: "in" | "out" | null };
type Span = { start: number; end: number };

// Only real punches (including approved check-in/out corrections) may satisfy Chốt=Có.
// Synthetic punches borrowed from other overtime rows and automatic shifts never enter here.
export function recordedOvertimeSpans(window: Span, punches: RecordedPunch[], pairing: PunchPairingMode = "first_last"): Span[] {
  const unique = new Map<number, RecordedPunch>();
  for (const punch of punches) {
    const time = punch.time.getTime();
    if (Number.isFinite(time) && (punch.direction || !unique.has(time))) unique.set(time, punch);
  }

  // Form complete pairs before applying first/last. Otherwise the first punch of
  // yesterday's day shift and the last of today's fabricate an entire night shift.
  const spans: Span[] = [];
  let start: number | null = null;
  for (const [time, punch] of [...unique].sort(([a], [b]) => a - b)) {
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
