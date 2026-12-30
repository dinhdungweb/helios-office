import type { Payment } from "./profile-pay";

// A correction can produce a second payslip covering the same days. Sum net
// amounts but count each calendar day/month once, independently per currency.
export function personalFinance(rows: Payment[]) {
  const groups = new Map<string, { net: number; days: Set<string>; months: Set<string> }>();
  for (const p of rows) {
    const net = Number(p.net);
    const start = Date.parse(p.periodStart.slice(0, 10));
    const end = Date.parse(p.periodEnd.slice(0, 10));
    if (
      p.status !== "published" ||
      p.net == null ||
      !Number.isFinite(net) ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      end < start
    )
      continue;
    const g = groups.get(p.currency) ?? { net: 0, days: new Set<string>(), months: new Set<string>() };
    g.net += net;
    for (let t = start; t <= end; t += 86_400_000) {
      const day = new Date(t).toISOString().slice(0, 10);
      g.days.add(day);
      g.months.add(day.slice(0, 7));
    }
    groups.set(p.currency, g);
  }
  const format = (period?: "days" | "months") =>
    Array.from(groups, ([currency, g]) => {
      const value = g.net / (period ? g[period].size : 1);
      return value.toLocaleString("vi-VN", { maximumFractionDigits: currency === "VND" ? 0 : 2 }) + " " + currency;
    }).join(" · ") || "--";
  return { total: format(), daily: format("days"), monthly: format("months") };
}
