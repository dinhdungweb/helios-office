import type { TimesheetLeavePeriod } from "./timesheet-leave";

type Day = {
  lateMinutes: number; earlyMinutes: number; nightMinutes: number;
  otNormalDayMinutes: number; otNormalNightMinutes: number;
  otRestDayMinutes: number; otRestNightMinutes: number;
  otHolidayDayMinutes: number; otHolidayNightMinutes: number;
};
type Values = Record<string, string | number | null>;
type Subcolumn = { label: string; value: number | null };
type Figures = Record<string, number | null>;

/** Trial 587: the "Công ca" and "Công lễ" columns show the monthly WORKDAY_SHIFT and
 * WORKDAY_HOLIDAY lines of the template. A month holds these codes only when a line
 * replaces them; otherwise the daily total applies, as before. */
export function monthlyWorkUnits(month: Values, part: "SHIFT" | "HOLIDAY" | "MISSION"): number | null {
  const key = Object.hasOwn(month, "WORKDAY_" + part) ? "WORKDAY_" + part : "CAL_WORKDAY_" + part;
  return typeof month[key] === "number" ? month[key] : null;
}

export function templateSummary(
  selected: string[], days: (Day | null)[], totals: Figures, month: Values, columnTotals: Values,
  comp: Figures | null, annual: TimesheetLeavePeriod | undefined, reasons: Subcolumn[]
) {
  const output: Record<string, Subcolumn[]> = {};
  if (!selected.length) return output;
  const round = (n: number) => Math.round(n * 1e6) / 1e6;
  const raw = (key: keyof Day, scale = 1) => round(days.reduce((n, day) => n + (day?.[key] ?? 0), 0) / scale);
  // Explicit monthly values take precedence over daily and shift overrides.
  // A failed expression stays blank instead of silently falling back to raw data.
  const value = (key: string, fallback: number | null) => {
    if (Object.hasOwn(month, key)) return typeof month[key] === "number" ? month[key] : null;
    for (const scope of ["DATES", "SHIFTS"]) {
      const id = scope + "!" + key;
      if (Object.hasOwn(columnTotals, id)) return typeof columnTotals[id] === "number" ? columnTotals[id] : null;
    }
    return fallback;
  };
  const field = (label: string, n: number | null): Subcolumn => ({ label, value: n });
  const fines = (kind: string) => [
    field("Tiền phạt", value("CAL_FINE_" + kind, 0)), field("Công phạt", value("CAL_WORKDAY_" + kind, 0))
  ];
  const night = value("CAL_WORKHOUR_NIGHT", raw("nightMinutes", 60));
  const overtime = [
    field("Số giờ", totals.overtimeHours), field("Số công", totals.overtimeUnits)
  ];
  const parts = [
    ["NORMAL", "Ngày thường", "otNormalDayMinutes", "otNormalNightMinutes"],
    ["DAYOFF", "Ngày nghỉ", "otRestDayMinutes", "otRestNightMinutes"],
    ["HOLIDAY", "Ngày lễ", "otHolidayDayMinutes", "otHolidayNightMinutes"]
  ] as const;
  for (const key of selected) {
    switch (key) {
      case "lateDays": output[key] = [field("Số phút", value("LATE_MINUTE", raw("lateMinutes"))), ...fines("LATE")]; break;
      case "earlyDays": output[key] = [field("Số phút", value("SOON_MINUTE", raw("earlyMinutes"))), ...fines("SOON")]; break;
      case "missingDays": output[key] = [field("Số lần", value("NO_CHECKINOUT", totals.missingDays)), ...fines("NO_CHECKINOUT")]; break;
      case "absentDays": output[key] = fines("LEAVE_NOREASON"); break;
      case "daysOff": if (reasons.length) output[key] = reasons; break;
      case "annualLeaveUnits":
        if (annual) output[key] = [field("Đầu kỳ", annual.opening), field("Đã dùng", annual.used), field("Cuối kỳ", annual.closing)];
        break;
      case "compensatoryUnits":
        output[key] = [field("Đầu kỳ", comp?.COMPENSATORY_BEGIN ?? 0), field("Đã dùng", comp?.COMPENSATORY_USE ?? 0),
          field("Số giờ thêm", comp?.COMPENSATORY_ADD ?? 0), field("Cuối kỳ", comp?.COMPENSATORY_REST ?? 0)];
        break;
      case "workUnits":
        output[key] = [field("Công ca", totals.workUnits), field("Công lễ", monthlyWorkUnits(month, "HOLIDAY")),
          field("Công công tác", monthlyWorkUnits(month, "MISSION"))];
        break;
      case "overtimeHours": {
        const byType = (kind: string, index: number) => value("CAL_HOUR_OVERTIME_" + kind,
          round((raw(parts[index][2]) + raw(parts[index][3])) / 60));
        output[key] = [
          field("Giờ làm đêm", value("CAL_WORKHOUR_OVERTIME_NIGHT", round(parts.reduce((n, part) => n + raw(part[3]), 0) / 60))),
          field("Giờ ngày lễ", byType("HOLIDAY", 2)), field("Giờ ngày nghỉ", byType("LEAVEDAY", 1)),
          field("Giờ ngày ca", byType("SHIFTDAY", 0)), ...overtime,
          ...parts.flatMap(([kind, name, light, dark]) => [
            field(name + " ca ngày", value("OVERTIME_" + kind + "_LIGHT", raw(light, 60))),
            field(name + " ca đêm", value("OVERTIME_" + kind + "_NIGHT", raw(dark, 60)))
          ])
        ];
        break;
      }
      case "overtimeUnits": output[key] = overtime; break;
      case "totalUnits": output[key] = [field("Giờ đêm", night), field("Tổng giờ", totals.workedHours), field("Số công", totals.totalUnits)]; break;
    }
  }
  return output;
}
