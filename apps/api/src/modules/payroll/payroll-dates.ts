const day = 86_400_000;
const parse = (value: string) => new Date(`${value}T00:00:00Z`);
const text = (date: Date) => date.toISOString().slice(0, 10);

export function isoDay(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parse(value).getTime()) && text(parse(value)) === value;
}

// A month step keeps the day, or takes the last day of a shorter month.
export function shiftDate(value: string, step: number, unit: "day" | "month") {
  const date = parse(value);
  if (unit === "day") return text(new Date(date.getTime() + step * day));
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + step + 1, 0));
  last.setUTCDate(Math.min(date.getUTCDate(), last.getUTCDate()));
  return text(last);
}

function isoWeek(date: Date) {
  const thursday = new Date(date.getTime() + (4 - (date.getUTCDay() || 7)) * day);
  return Math.ceil(((thursday.getTime() - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / day + 1) / 7);
}

// The date letters 1Office formulas use, such as Y-m-d or d/m/Y.
export function formatDate(value: string, format: string) {
  const date = parse(value);
  const [year, month, date2] = value.split("-");
  const letters: Record<string, string> = { Y: year, y: year.slice(2), m: month, n: String(Number(month)), d: date2, j: String(Number(date2)),
    N: String(date.getUTCDay() || 7), w: String(date.getUTCDay()), W: String(isoWeek(date)) };
  return format.replace(/[a-z]/gi, (letter) => letters[letter] ?? letter);
}

// Whole units between two dates; negative when the end comes first.
export function dateDifference(start: string, end: string, unit: "d" | "m" | "y"): number {
  if (end < start) return -dateDifference(end, start, unit);
  if (unit === "d") return (parse(end).getTime() - parse(start).getTime()) / day;
  const [from, to] = [parse(start), parse(end)];
  const months = (to.getUTCFullYear() - from.getUTCFullYear()) * 12 + to.getUTCMonth() - from.getUTCMonth() - (to.getUTCDate() < from.getUTCDate() ? 1 : 0);
  return unit === "m" ? months : Math.floor(months / 12);
}
