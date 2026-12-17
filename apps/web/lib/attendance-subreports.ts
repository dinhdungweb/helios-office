import type { TimesheetCell } from "./timesheet-api";
import type { ScheduleGrid } from "./shift-format";

// The Trial date link narrows the list, independently of the row's detail mode.
// Apply the same equality to every OR branch, including legacy tab filters.
export function automaticDateCriteria(raw: string | undefined, field: "startDate" | "endDate", date: string | null, previous?: string | null) {
  if (!date) return null;
  const value = date.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  try {
    const groups: unknown = JSON.parse(raw || "[]");
    if (!Array.isArray(groups) || groups.length > 10) return null;
    if (!groups.length) return JSON.stringify([[{field, op:"eq", value}]]);
    const next = [];
    const [priorField, priorDate] = (previous ?? "").split(":");
    const replace = (priorField === "startDate" || priorField === "endDate") && priorField !== field;
    for (const group of groups) {
      if (!group || typeof group !== "object") return null;
      if (Array.isArray(group)) {
        const others = group.filter(condition => condition.field !== field &&
          !(replace && condition.field === priorField && condition.op === "eq" && condition.value === priorDate));
        if (others.length >= 12) return null;
        next.push([...others, {field, op:"eq", value}]);
      } else {
        const copy: Record<string,unknown> = {...group};
        if (replace && copy[priorField] === priorDate) delete copy[priorField];
        next.push({...copy, [field]:value});
      }
    }
    return JSON.stringify(next);
  } catch {
    return null;
  }
}

// A preview, not a payroll entitlement. Only calculated, employed days contribute.
export function mealPreview(cell: TimesheetCell, today: string, minMinutes: number): number | null {
  if (!cell.id || cell.employed === false || cell.date > today) return null;
  if (!Number.isFinite(minMinutes) || minMinutes <= 0) return null;
  return cell.workedMinutes >= minMinutes ? 1 : 0;
}

export function automaticScheduleRows(grid: ScheduleGrid) {
  return grid.employees.flatMap(person => person.days.flatMap(day => {
    const plan = day.plan;
    if (!plan?.autoAttendance || plan.kind !== "shifts" || !(day.shiftId || day.shiftIds?.length)) return [];
    return [{ employee: person, day, plan, shifts: (day.shiftIds?.length ? day.shiftIds : [day.shiftId]).flatMap(id => grid.shifts.filter(shift => shift.id === id)) }];
  }));
}

// Trial 585: the first half of the pair is a day marker. Explicit source
// formulas populate their own tabs. Only a DATES formula fills the daily board.
// A split template returns only the dates in each segment, not a full month.
export function mealCalendarCells(dates: string[], cells: ReturnType<typeof mealBoardCell>[]) {
  const byDate = new Map(cells.map(cell => [cell.date, cell]));
  return dates.map(date => byDate.get(date) ?? {
    date, shown:false, blankShift:false, count:0, value:null, absent:false, issue:null,
  });
}

// Trial measures all rows of the filtered workbook, including both header levels.
export function mealColumnWidths(headers: (string | null)[], rows: (string | number | null)[][]) {
  return headers.map((header, i) => {
    const length = rows.reduce((max, row) => Math.max(max, String(row[i] ?? "").length), header?.length ?? 0);
    return Math.min(255, (length * 12) / 10);
  });
}

// Pagination counts people, even if one employee has several distinct rows.
export function addMealExportPage(seen: Set<string>, ids: string[], rowCount: number) {
  const page = new Set(ids);
  if (ids.length !== rowCount || !page.size || [...page].some(id=>!id || seen.has(id)))
    throw new Error("changed");
  for (const id of page) seen.add(id);
}

export function mealBoardCell(
  cell: {
    date: string;
    meal: { shift: number | null; overtime: number | null; total: number | null; issue: string | null } | null;
    mealCount?: { planned: number; shift: number; overtime: number; absent: boolean } | null;
  },
  mode: "shift" | "overtime" | "total",
  today: string,
  hasDailyMeal: boolean,
  hasSourceMeal: boolean,
) {
  const { meal, mealCount: counts, date } = cell;
  const worked = (counts?.shift ?? 0) > 0;
  const issue = meal?.issue;
  const daily = hasDailyMeal ? meal?.total : undefined;
  const shown = date <= today && (!!counts?.planned || !!issue || !!daily);
  const value = mode === "total" && !hasDailyMeal && hasSourceMeal && !issue ? 0 : meal?.[mode] ?? null;
  // A DATES formula can show a day with no shift. Trial leaves the right
  // side of the shift pair blank on screen but writes 0|0 to Excel.
  const blankShift = mode === "shift" && !counts?.planned && !worked && value === 0 && !issue;
  return { date, shown, blankShift, count: mode === "overtime" ? counts?.overtime ?? 0 : Number(worked),
    value, absent: !!counts?.absent, issue };
}

// Trial 584 exports overtime as numeric meal units. Other tabs keep a count and value pair.
export function mealReportValue(
  mode: "shift" | "overtime" | "total",
  count: number,
  value: number | null,
) {
  if (mode === "overtime" && value !== null) return value;
  return `${count}|${value === null ? "—" : value}`;
}
