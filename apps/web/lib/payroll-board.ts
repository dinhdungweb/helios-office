import type { PayrollCycleSummary } from "./payroll-cycle";

export const payrollBoardPath = "/apps/payroll/board";
export const payrollBoardTabs = [{ key: "dashboard", label: "Dashboard Lương" }, { key: "ds-stream", label: "Tổng quan" }] as const;

export type PayrollBoardPoint = { label: string; value: number };
type Cycle = Pick<PayrollCycleSummary, "name" | "status" | "createdAt" | "employeeCount" | "payrollMethod" | "totals">;

const vietnamMonth = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" });
const methods = { day_work: "Lương ngày công", piecework: "Lương khoán" };

function groupBy<T>(rows: T[], label: (row: T) => string, value: (row: T) => number): PayrollBoardPoint[] {
  const groups = new Map<string, number>();
  for (const row of rows) groups.set(label(row), (groups.get(label(row)) ?? 0) + value(row));
  return [...groups].map(([name, total]) => ({ label: name, value: total }))
    .sort((left, right) => left.label.localeCompare(right.label, "vi", { numeric: true }));
}

const total = (rows: { amount: number }[]) => rows.reduce((sum, { amount }) => sum + amount, 0);

// The conditions of every widget come from the "Dashboard Lương" tab of 1Office, which goes by the day a payroll was created.
export function payrollBoard(cycles: Cycle[], now: Date) {
  const month = vietnamMonth.format(now);
  const [year, number] = month.split("-").map(Number);
  const previousMonth = number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, "0")}`;
  const rows = cycles.map((cycle) => ({
    ...cycle, people: cycle.employeeCount ?? 0, locked: cycle.status !== "draft",
    created: cycle.createdAt ? vietnamMonth.format(new Date(cycle.createdAt)) : "",
    amount: Number(cycle.totals?.find(({ currency }) => currency === "VND")?.amount ?? 0)
  }));
  const paid = rows.filter(({ locked, people, amount }) => locked && people > 0 && amount > 0);
  const people = (row: { people: number }) => String(row.people), amount = (row: { amount: number }) => row.amount;
  return {
    month: number,
    otherCurrencies: cycles.some(({ totals }) => totals?.some(({ currency }) => currency !== "VND")),
    all: total(rows),
    year: total(rows.filter(({ locked, created }) => locked && created.startsWith(`${year}-`))),
    expected: total(rows.filter(({ locked, created }) => !locked && created === month)),
    previousMonth: total(rows.filter(({ created }) => created === previousMonth)),
    byName: groupBy(rows.filter(({ amount }) => amount > 1_000_000), ({ name }) => name, amount),
    byMethod: groupBy(rows, ({ payrollMethod }) => payrollMethod ? methods[payrollMethod] : "[Không xác định]", amount).filter(({ value }) => value > 0),
    byPeopleThisMonth: groupBy(paid.filter(({ created }) => created === month), people, amount),
    byPeople: groupBy(paid, people, amount)
  };
}

export type PayrollBoard = ReturnType<typeof payrollBoard>;

export function chartTicks(highest: number, intervals = 6) {
  if (highest <= 0) return [0];
  const rough = highest / intervals, power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((factor) => factor * power).find((value) => value >= rough)!;
  return Array.from({ length: Math.ceil(highest / step) + 1 }, (_, index) => index * step);
}

export function axisLabel(value: number) {
  const [scaled, unit] = value >= 1_000_000 ? [value / 1_000_000, "M"] : value >= 1_000 ? [value / 1_000, "k"] : [value, ""];
  const [whole, fraction] = String(Number(scaled.toFixed(2))).split(".");
  return `${whole.replace(/\B(?=(\d{3})+$)/g, " ")}${fraction ? `.${fraction}` : ""}${unit}`;
}

export const boardAmount = (value: number) => Math.round(value).toLocaleString("vi-VN");
