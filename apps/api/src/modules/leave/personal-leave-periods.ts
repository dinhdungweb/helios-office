import {
  carryExpiry,
  cycleStart,
  windowOf,
  monthAdd,
  monthEnd,
  policyMonth,
  policyFor,
  policyAdvance,
  historicalAdvance,
  hasPolicyContract,
} from "./leave-policy-engine";
import type {
  LeavePolicyConfiguration,
  PolicyPerson,
} from "./leave-policy.types";
import { leavePeriod, leaveSnapshot, type Movement } from "./leave-report-math";

export type LeaveEvent = {
  date: string;
  field: string;
  kind: string;
  category: string | null;
  note: string | null;
  expires: string | null;
  amount: number;
};
const round = (v: number) => Math.round(v * 100) / 100;

// The usage tab lists the actual grants. Opening and expiry postings are
// reconciliation entries, already reflected in the period totals.
export function personalLeaveHistory(
  history: LeaveEvent[],
  states: { year: number; entries: Record<string, Movement> }[],
  today: string,
  config?: LeavePolicyConfiguration,
  person?: PolicyPerson,
) {
  const covered = new Set(states.map((s) => s.year));
  const rows = history.map(row => ({ ...row })).filter(
    (h) =>
      h.date <= today &&
      !(
        h.kind === "policy" &&
        h.category === "seniority" &&
        covered.has(Number(h.date.slice(0, 4)))
      ),
  );
  if (config && person) {
    for (const row of rows) {
      if (
        row.kind !== "manual" ||
        !["annual", "seniority", "carryover"].includes(row.category ?? "")
      ) continue;
      const rule = policyFor(config, person, policyMonth(config, row.date));
      if (!rule) continue;
      const cycle = cycleStart(rule, row.date, config);
      const next = windowOf(config, monthAdd(cycle, 12)).start;
      row.expires = carryExpiry(rule, next, config.monthlyStartDay);
    }
  }
  const grants = states
    .flatMap((s) =>
      Object.entries(s.entries)
        .filter(
          ([key, m]) =>
            key.startsWith("grant:") &&
            m.category === "seniority" &&
            m.amount > 0 &&
            m.date <= today,
        )
        .map(([, m]) => m),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const m of grants) {
    const rule =
      config && person
        ? policyFor(config, person, policyMonth(config, m.date))
        : null;
    const cycle = rule && config ? cycleStart(rule, m.date, config) : null;
    const next =
      cycle && config ? windowOf(config, monthAdd(cycle, 12)).start : null;
    rows.push({
      date: m.date,
      field: m.field,
      category: "seniority",
      amount: m.amount,
      kind: "policy",
      expires:
        next && rule && config
          ? carryExpiry(rule, next, config.monthlyStartDay)
          : null,
      note:
        cycle === m.date
          ? "Cộng thâm niên đầu năm " + m.date.slice(0, 4)
          : "Cộng thâm niên đầu tiên",
    });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date));
}

// Four annual rows are anchored to the active cycle. The manual adjustment
// endpoint still accepts calendar years, even when the active cycle began last year.
export function personalLeaveYear(
  today: string,
  config?: LeavePolicyConfiguration,
  person?: PolicyPerson,
) {
  if (config && person) {
    const active = policyFor(config, person, policyMonth(config, today));
    if (active) return Number(cycleStart(active, today, config).slice(0, 4));
  }
  return Number(today.slice(0, 4));
}

export function personalLeavePeriods(
  years: Map<number, Movement[]>,
  today: string,
  employment: { startDate: string; endDate: string | null },
  config?: LeavePolicyConfiguration,
  person?: PolicyPerson,
  opening = new Map<number, Movement[]>(),
) {
  const year = personalLeaveYear(today, config, person);
  const current = config?.policies.length
    ? policyMonth(config, today)
    : today.slice(0, 7);
  const choose = (date: string) =>
    config && person
      ? policyFor(config, person, policyMonth(config, date))
      : null;
  const active = choose(today);
  const policyNumber =
    active && config && person && hasPolicyContract(active, person.contracts, today, today)
      ? config.policies.indexOf(active) + 1 : null;
  const period = (y: number, month?: number) => {
    const key = month ? y + "-" + String(month).padStart(2, "0") : String(y);
    const nominal = month ? monthEnd(key) : key + "-12-31";
    const rule = !month && y === year ? active : choose(nominal < today ? nominal : today);
    const first = month
      ? key
      : y + "-" + String(rule?.cycleMonth ?? 1).padStart(2, "0");
    const start =
      rule && config ? windowOf(config, first).start : first + "-01";
    const last = month ? first : monthAdd(first, 11);
    const end = rule && config ? windowOf(config, last).end : monthEnd(last);
    const entries = years.get(y) ?? [];
    const before = new Date(Date.parse(start) - 86400000)
      .toISOString()
      .slice(0, 10);
    const snapshot = leaveSnapshot(entries, before, employment, y, end);
    const value = leavePeriod(entries, y, month, employment);
    // A payroll year can span two calendar ledgers. Carry the first ledger
    // forward once, without counting the persisted January opening as a grant.
    if (start.slice(8) !== "01" || !end.startsWith(String(y))) {
      const next = (years.get(y + 1) ?? []).filter((m) => m.date <= end);
      const reverse = (opening.get(y + 1) ?? [])
        .filter((m) => m.date <= end)
        .map((m) => ({ ...m, amount: -m.amount }));
      const closing = leaveSnapshot(
        [...entries, ...next, ...reverse],
        end,
        employment,
        y,
      );
      for (const k of ["annual", "seniority", "carryover", "total"] as const) {
        const g = closing[k],
          p = snapshot[k];
        value[k] = {
          total: round(g.total - p.total + p.closing),
          used: round(g.used - p.used),
          expired: round(g.expired - p.expired),
          closing: g.closing,
        };
      }
      value.advance = round(closing.advance - snapshot.advance);
    }
    if (rule && !rule.advanceEnabled) value.advance = 0;
    if (
      rule?.advanceEnabled &&
      today >= start &&
      today <= end &&
      config &&
      person
    ) {
      value.advance = round(
        value.advance + policyAdvance(config, person, today),
      );
    }
    if (month && end < today && rule && person) {
      value.advance = round(value.advance + historicalAdvance(rule, person, start, end));
    }
    value.remaining = round(value.total.closing + value.advance);
    // Monthly seniority is split into new grants and the prior closing balance.
    const prior = month
      ? snapshot.seniority.closing +
        (start.endsWith("-01-01")
          ? (opening.get(y) ?? [])
              .filter((m) => m.category === "seniority")
              .reduce((s, m) => s + m.amount, 0)
          : 0)
      : 0;
    return { ...value, year: y, month, prior, start, end };
  };
  return {
    policyNumber,
    calendarYear: Number(today.slice(0, 4)),
    annual: Array.from({ length: 4 }, (_, i) => period(year - i)),
    months: Array.from({ length: 37 }, (_, i) => {
      const m = monthAdd(current, -i);
      return period(Number(m.slice(0, 4)), Number(m.slice(5)));
    }),
  };
}
