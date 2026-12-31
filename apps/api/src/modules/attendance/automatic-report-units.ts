import type { EmployeeDay } from "./engine/employee-days";

// Trial 553 keeps the precision of an approved punch pair. Read the shift's
// original measurements without changing stored hundredths or formula inputs.
export function explainedShiftFigures(day: {
  flags: string[]; workUnits: unknown; paidLeaveUnits: unknown; workedMinutes: number;
  overtimeMinutes: number; policySnapshot: unknown;
}) {
  if (!day.flags.includes("explained") || day.overtimeMinutes || Number(day.paidLeaveUnits) ||
      day.flags.some(flag => ["manual", "adjusted", "business_trip", "absence", "multiple_shifts"].includes(flag))) return;
  const policy = day.policySnapshot as { workUnitMode?: string; workUnitRoundingHundredths?: number; shiftParts?: EmployeeDay["shiftParts"] } | null;
  if (policy?.workUnitMode !== "actual" || policy.workUnitRoundingHundredths !== 1 || policy.shiftParts?.length !== 1) return;
  const [part] = policy.shiftParts;
  const original = part.templateShiftSource?.original;
  const actual = original?.templateActual;
  if (!part.checkIn || !part.checkOut || !actual || part.templateShiftCarry || part.missionCredits?.length ||
      actual.paidUnits !== 0 || !Number.isFinite(actual.minutes) || !Number.isFinite(actual.units) ||
      actual.minutes <= 0 || actual.units <= 0 || original.workedMinutes !== day.workedMinutes ||
      original.workUnits !== Number(day.workUnits) || Math.round(actual.units * 100) !== Math.round(original.workUnits * 100)) return;
  return { units: Number(actual.units.toFixed(4)), hours: Number((actual.minutes / 60).toFixed(4)) };
}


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
