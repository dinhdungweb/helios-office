import type { DayResult } from "./attendance-engine";

type ShiftFigures = Pick<DayResult, "workedMinutes" | "workUnits" | "paidLeaveUnits" | "lateMinutes" | "earlyMinutes"> & { status: string };

const priority: DayResult["status"][] = [
  "missing_checkin", "missing_checkout", "absent", "late_and_early", "late",
  "early_leave", "leave", "holiday", "on_time", "day_off",
];

export function combinedShiftStatus(parts: readonly { status: string }[], late: number, early: number) {
  if (late > 0 && early > 0) return "late_and_early";
  // A missed first shift must not mark the whole day absent while the
  // second shift is open. Preserve completed work and violations, if any.
  if (parts.some(part => part.status === "pending")) {
    return priority.find(status => status !== "absent" && parts.some(part => part.status === status)) ?? "pending";
  }
  return priority.find(status => parts.some(part => part.status === status)) ?? "on_time";
}

// Manual changes apply to the whole day. An overtime-only adjustment leaves
// the original shift breakdown usable, provided all shift figures still agree.
export function matchesShiftSummary(day: ShiftFigures, parts: readonly ShiftFigures[]) {
  const keys = ["workedMinutes", "workUnits", "paidLeaveUnits", "lateMinutes", "earlyMinutes"] as const;
  return day.status === combinedShiftStatus(parts, day.lateMinutes, day.earlyMinutes) &&
    keys.every(key => Math.round(parts.reduce((sum, part) => sum + part[key], 0) * 100) === Math.round(day[key] * 100));
}
