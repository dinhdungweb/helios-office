type Day = { status: string; scheduledStart: string | null; scheduledEnd: string | null; checkIn: string | null; checkOut: string | null; lateMinutes: number; earlyMinutes: number };

const judged = new Set(["on_time", "late", "early_leave", "late_and_early"]);

// "unknown": a day with a missing punch is stored with 0 late and early minutes because they were
// never worked out, so 0 there does not mean that the employee was on time.
export function punctuality(day: Day, side: "in" | "out"): "violation" | "on_time" | "unknown" {
  if ((side === "in" ? day.lateMinutes : day.earlyMinutes) > 0) return "violation";
  if (judged.has(day.status)) return "on_time";
  const [punch, bound] = side === "in" ? [day.checkIn, day.scheduledStart] : [day.checkOut, day.scheduledEnd];
  if (!punch || !bound) return "unknown";
  const gap = Date.parse(punch) - Date.parse(bound);
  return (side === "in" ? gap <= 0 : gap >= 0) ? "on_time" : "unknown";
}
