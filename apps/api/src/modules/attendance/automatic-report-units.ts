import type { EmployeeDay } from "./engine/employee-days";

// Trials 552 and 553 keep four decimals for approved absence. Only restore a
// ratio that agrees with the stored hundredths, never a manual correction.
export function automaticReportUnits(
  day: { flags: string[]; workedMinutes: number; workUnits: unknown; paidLeaveUnits: unknown; policySnapshot: unknown },
  shift: { requiredMinutes: number; workUnits: number } | null
) {
  const stored = Number(day.workUnits);
  const policy = day.policySnapshot as { workUnitRoundingHundredths?: number; shiftParts?: EmployeeDay["shiftParts"] } | null;
  if (!shift || !day.flags.includes("absence") ||
    day.flags.some(flag => ["manual", "adjusted", "business_trip", "explained"].includes(flag)) ||
    Number(day.paidLeaveUnits) !== 0 || policy?.workUnitRoundingHundredths !== 1 ||
    (policy.shiftParts?.length ?? 0) > 1 || shift.requiredMinutes <= 0 ||
    day.workedMinutes <= 0 || day.workedMinutes >= shift.requiredMinutes) return stored;

  const units = shift.workUnits * day.workedMinutes / shift.requiredMinutes;
  if (!day.flags.includes("scheduled_auto_attendance") && !day.flags.includes("absence_requires_punches")) {
    // Ordinary punches: only project a single full pair when unpaid time
    // explains the entire gap. Keep sub-minute source data for custom formulas.
    const part = policy.shiftParts?.[0];
    const actual = part?.templateShiftSource?.original.templateActual;
    if (!part?.checkIn || !part.checkOut || !part.unpaidAbsenceMinutes ||
      day.workedMinutes + part.unpaidAbsenceMinutes !== shift.requiredMinutes ||
      actual?.minutes !== day.workedMinutes || actual.paidUnits !== 0 ||
      Math.abs(actual.units - units) > 1e-9) return stored;
  }
  return Math.round(units * 100) === Math.round(stored * 100) ? Math.round(units * 10000) / 10000 : stored;
}
