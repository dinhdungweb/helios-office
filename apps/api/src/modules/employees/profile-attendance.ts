import { BadRequestException } from "@nestjs/common";
import { attendanceTemplateBounds, type TemplateCycle } from "../attendance/attendance-template-rules";
import { personalMonthViewable } from "../attendance/personal-timesheet-access";

export type ProfilePeriod = { month: string; from: string; to: string; locked: boolean };
type SavedPeriod = Omit<ProfilePeriod, "locked"> & { lockedAt: Date | null; member: boolean };
type ReportCell = {
  date: string;
  result: { lateMinutes: number; earlyMinutes: number; overtimeMinutes: number } | null;
  leave?: { symbol: string; units: number }[];
  calculatedCore?: Record<string, number | null>;
};
export type ProfileReportRow = {
  employee: { id: string };
  segment?: { from: string; to: string } | null;
  totalUnits: number | null;
  cells: ReportCell[];
};

function previousMonth(date: string) {
  const d = new Date(date.slice(0, 7) + "-01T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
}

// A zero-valued attendance row still establishes a cycle. Missing months do not.
// A closed cycle uses its original dates and roster, even after a transfer.
export function profilePeriods(
  cycle: TemplateCycle,
  dates: string[],
  saved: SavedPeriod[],
  today: string,
  limit: number,
  start: string,
  end: string,
) {
  const current = today.slice(0, 7);
  const periods = new Map<string, ProfilePeriod>();
  const frozen = new Set<string>();
  for (const p of saved) {
    if (p.lockedAt) frozen.add(p.month);
    if (
      !p.member ||
      p.month > current ||
      p.from > today ||
      !personalMonthViewable(p.month, current, limit, !!p.lockedAt)
    )
      continue;
    if (p.lockedAt || (p.to >= start && p.from <= end))
      periods.set(p.month, { month: p.month, from: p.from, to: p.to, locked: !!p.lockedAt });
  }
  if (!limit) {
    const bounds = new Map<string, { from: string; to: string } | null>();
    for (const date of dates) {
      if (date > today || date < start || date > end) continue;
      const months = [date.slice(0, 7)];
      if (cycle.endNextMonth) months.push(previousMonth(date));
      for (const month of months) {
        if (frozen.has(month) || periods.has(month)) continue;
        if (!bounds.has(month)) {
          try {
            bounds.set(month, attendanceTemplateBounds(month, cycle));
          } catch (error) {
            if (!(error instanceof BadRequestException)) throw error;
            bounds.set(month, null);
          }
        }
        const span = bounds.get(month);
        if (span && date >= span.from && date <= span.to) periods.set(month, { ...span, month, locked: false });
      }
    }
  }
  return [...periods.values()].sort((a, b) => a.month.localeCompare(b.month));
}

type Detail = { date: string; value: number | string };
export type ProfileDay = { late: number; early: number; leave: string[]; extension: number; overtime: number };

export function profilePeriodTotals(
  period: ProfilePeriod,
  rows: ProfileReportRow[],
  today: string,
  extensions: Map<string, number>,
  leaveSymbols: Map<string, string[]>,
) {
  const days = new Map<string, ProfileDay>();
  let units = 0;
  for (const row of rows) {
    if (row.totalUnits == null || !Number.isFinite(row.totalUnits)) {
      throw new BadRequestException("Chưa tính được tổng số công kỳ " + period.month + ".");
    }
    // The board's MONTH!CAL_WORKDAY can override the sum of its DATES cells.
    units += row.totalUnits;
    for (const cell of row.cells) {
      const { date, result } = cell;
      if (
        date > today ||
        date < period.from ||
        date > period.to ||
        (row.segment && (date < row.segment.from || date > row.segment.to))
      )
        continue;
      if (days.has(date) && !result) continue;
      const symbols =
        cell.leave
          ?.filter((l) => l.units > 0)
          .map((l) => l.symbol)
          .filter(Boolean) ?? [];
      days.set(date, {
        late: result?.lateMinutes ?? 0,
        early: result?.earlyMinutes ?? 0,
        overtime: result ? (cell.calculatedCore?.CAL_WORKHOUR_OVERTIME ?? result.overtimeMinutes / 60) : 0,
        leave: symbols.length || period.locked ? symbols : (leaveSymbols.get(date) ?? []),
        extension: extensions.get(date) ?? 0,
      });
    }
  }
  return { month: period.month, units, days };
}

export function profileMetrics(reports: ReturnType<typeof profilePeriodTotals>[]) {
  const work: Detail[] = [],
    late: Detail[] = [],
    early: Detail[] = [],
    leave: Detail[] = [],
    extension: Detail[] = [],
    overtime: Detail[] = [];
  const days = new Map<string, ProfileDay>();
  for (const period of reports) {
    work.push({ date: period.month, value: period.units });
    for (const [date, day] of period.days) days.set(date, day);
  }
  for (const [date, day] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
    if (day.late > 0) late.push({ date, value: day.late });
    if (day.early > 0) early.push({ date, value: day.early });
    if (day.leave.length) leave.push({ date, value: [...new Set(day.leave)].join(", ") });
    if (day.extension > 0) extension.push({ date, value: day.extension });
    if (day.overtime > 0) overtime.push({ date, value: day.overtime });
  }
  function metric(name: string, unit: string, items: Detail[], detailUnit = unit, monthly = false) {
    const total = unit === "lần" ? items.length : items.reduce((n, x) => n + Number(x.value), 0);
    return { name, unit, detailUnit, monthly, items, total, average: work.length ? total / work.length : 0 };
  }
  return [
    metric("Ngày công", "công", work, "công", true),
    metric("Đi muộn", "lần", late, "phút"),
    metric("Về sớm", "lần", early, "phút"),
    metric("Xin nghỉ", "lần", leave, ""),
    metric("Tăng ca", "giờ", extension),
    metric("Làm thêm", "giờ", overtime),
  ];
}
