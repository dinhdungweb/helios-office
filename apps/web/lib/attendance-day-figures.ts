import type { AttendanceDayDetail } from "./attendance-actions";
import type { TemplateReport } from "./attendance-template-types";

export type DayReportCell = Pick<TemplateReport["items"][number]["cells"][number],
  "result" | "calculatedCore" | "shiftFigures" | "meal">;

// Only the read-only day view combines approved request times and original logs.
export function dayPunches(detail: Pick<AttendanceDayDetail, "punches" | "adjustments">) {
  const punches = [...detail.punches];
  const seen = new Set(punches.map(row => Date.parse(row.punchTime)));
  for (const item of detail.adjustments) {
    if (!item.active || item.type !== "explanation" || !item.sourceRequestId) continue;
    for (const [direction, punchTime] of [["in", item.checkIn], ["out", item.checkOut]] as const) {
      if (!punchTime) continue;
      const instant = Date.parse(punchTime);
      if (!Number.isFinite(instant) || seen.has(instant)) continue;
      seen.add(instant);
      punches.push({ punchTime, direction, source: "request", deviceId: null, verifyType: null,
        clientDeviceName: null, locationName: null, photoFileId: null });
    }
  }
  return punches.sort((a, b) => Date.parse(a.punchTime) - Date.parse(b.punchTime));
}

// The displayed cell may be in hours, minutes or units, with or without overtime.
// The popup always reads the actual daily outputs, including user-defined formulas.
export function dayFigures(day: Pick<AttendanceDayDetail, "workUnits" | "workedMinutes" | "overtimeMinutes">,
  cell?: DayReportCell, boardOvertimeUnits?: number) {
  const raw = cell?.result ?? day;
  const core = cell?.calculatedCore;
  // Do not replace a formula error (null) or a deliberate zero with raw attendance.
  const read = (key: string, fallback: number | null) => core?.[key] === undefined ? fallback : core[key];
  const overtimeHours = read("CAL_WORKHOUR_OVERTIME", raw.overtimeMinutes / 60);
  const overtimeUnits = read("CAL_WORKDAY_OVERTIME", boardOvertimeUnits ?? (raw.overtimeMinutes ? null : 0));
  return {
    units: read("CAL_WORKDAY", overtimeUnits === null ? null : raw.workUnits + overtimeUnits),
    hours: read("CAL_WORKHOUR", overtimeHours === null ? null : raw.workedMinutes / 60 + overtimeHours),
    shiftUnits: cell?.shiftFigures ? cell.shiftFigures.units : raw.workUnits,
    shiftHours: cell?.shiftFigures ? cell.shiftFigures.hours : raw.workedMinutes / 60,
    overtimeHours, overtimeUnits,
    showOvertime: Boolean(raw.overtimeMinutes || overtimeHours || overtimeUnits)
  };
}

export function dayAmount(value: number | null, digits = 6) {
  return value === null || !Number.isFinite(value) ? "—" : String(Number(value.toFixed(digits)));
}
