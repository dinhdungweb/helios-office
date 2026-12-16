import { accrualTarget } from "./leave-rules";
export type Category =
  | "carryover"
  | "annual"
  | "seniority"
  | "used"
  | "advance";
export type Group = {
  total: number;
  used: number;
  expired: number;
  closing: number;
};
export type ReportNumbers = {
  total: Group;
  carryover: Group;
  annual: Group;
  seniority: Group;
  advance: number;
  remaining: number;
};
export type Movement = {
  field: string;
  amount: number;
  date: string;
  category?: string | null;
  seniorityEligible?: boolean;
};
const r = (n: number) => Math.round(n * 100) / 100;
const empty = (): Group => ({ total: 0, used: 0, expired: 0, closing: 0 });
// Trial allocates manual use to a superseded annual grant before seniority.
// The last grant remains subject to the ordinary seniority-first rule.
export function renewedAnnualAllowance(postings: Movement[], through: string) {
  const grants = new Map<string, number>();
  for (const m of postings) {
    if (m.date <= through && m.field === "adjusted" && m.category === "annual")
      grants.set(m.date, r((grants.get(m.date) ?? 0) + m.amount));
  }
  const dates = [...grants.keys()].filter(d => grants.get(d)! > 0).sort();
  let index = -1, available = 0;
  return (date: string, requested: number) => {
    while (index + 1 < dates.length && dates[index + 1] <= date) {
      available = grants.get(dates[++index])!;
    }
    if (index < 0 || index + 1 === dates.length) return 0;
    const amount = Math.min(available, Math.max(0, requested));
    available = r(available - amount);
    return amount;
  };
}

export function leaveSnapshot(
  movements: Movement[],
  date: string,
  person?: { startDate: string; endDate?: string | null },
  year = Number(date.slice(0, 4)),
  allocationThrough = date,
): ReportNumbers {
  const allowance = renewedAnnualAllowance(movements, allocationThrough);
  const carryover = empty(),
    annual = empty(),
    seniority = empty();
  let advance = 0,
    eligible = 0,
    bonus = 0;
  const byEvent = new Map<string, Movement>();
  for (const m of movements.filter((m) => m.date <= date)) {
    const key = `${m.date}:${m.field}:${m.category ?? ""}:${m.seniorityEligible !== false}`;
    const old = byEvent.get(key);
    byEvent.set(key, { ...m, amount: (old?.amount ?? 0) + m.amount });
  }
  const rank = (field: string) =>
    field === "used" ? 1 : field === "expired" ? 2 : 0;
  const events = [...byEvent.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || rank(a.field) - rank(b.field),
  );
  const remaining = (g: Group) => g.total - g.used - g.expired;
  let overdrawn = 0;
  const consume = (
    field: "used" | "expired",
    amount: number,
    manual: boolean,
    at: string,
  ) => {
    let rest = amount;
    if (amount >= 0) {
      const carried = Math.min(rest, Math.max(0, remaining(carryover)));
      carryover[field] += carried;
      rest -= carried;
      if (field === "used") {
        const preferred = allowance(at, Math.min(rest, remaining(annual)));
        if (manual) {
          annual.used += preferred;
          rest -= preferred;
        }
      }
      for (const g of manual ? [seniority, annual] : [annual, seniority]) {
        const used = Math.min(rest, Math.max(0, remaining(g)));
        g[field] += used;
        rest -= used;
      }
      if (manual && field === "used") overdrawn += rest;
      else annual[field] += rest;
    } else {
      if (manual && field === "used") {
        const back = Math.min(-rest, overdrawn);
        overdrawn -= back;
        rest += back;
      }
      for (const g of manual
        ? [annual, seniority, carryover]
        : [seniority, annual, carryover]) {
        const refund = Math.min(-rest, Math.max(0, g[field]));
        g[field] -= refund;
        rest += refund;
      }
      annual[field] += rest;
    }
  };
  for (const m of events) {
    if (
      m.field === "entitled" &&
      (m.category === "annual" || m.category === "seniority")
    ) {
      (m.category === "annual" ? annual : seniority).total += m.amount;
    } else if (
      m.field === "expired" &&
      ["annual", "seniority", "carryover"].includes(m.category ?? "")
    ) {
      (m.category === "carryover"
        ? carryover
        : m.category === "seniority"
          ? seniority
          : annual
      ).expired += m.amount;
    } else if (m.field === "entitled") {
      let deltaBonus = 0;
      if (m.seniorityEligible !== false && person) {
        eligible += m.amount;
        const target = Math.max(
          0,
          Math.min(
            eligible,
            accrualTarget(person, year, Number(m.date.slice(5, 7)), 0),
          ),
        );
        deltaBonus = target - bonus;
        bonus = target;
      }
      annual.total += m.amount - deltaBonus;
      seniority.total += deltaBonus;
    } else if (m.field === "carriedOver") carryover.total += m.amount;
    else if (m.field === "adjusted") {
      if (m.category === "seniority") seniority.total += m.amount;
      else if (m.category === "advance") advance += m.amount;
      else annual.total += m.amount;
    } else if (m.field === "used" || m.field === "expired")
      consume(m.field, m.amount, m.category === "used", m.date);
  }
  for (const g of [carryover, annual, seniority]) {
    g.total = r(g.total);
    g.used = r(g.used);
    g.expired = r(g.expired);
    g.closing = r(remaining(g));
  }
  const total = empty();
  for (const k of ["total", "used", "expired", "closing"] as const)
    total[k] = r(carryover[k] + annual[k] + seniority[k]);
  total.used = r(total.used + overdrawn);
  total.closing = r(total.closing - overdrawn);
  return {
    total,
    carryover,
    annual,
    seniority,
    advance: r(advance),
    remaining: r(total.closing + advance),
  };
}
export function leavePeriod(
  movements: Movement[],
  year: number,
  month?: number,
  person?: { startDate: string; endDate?: string | null },
): ReportNumbers {
  const end = month
    ? new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10)
    : `${year}-12-31`;
  const result = leaveSnapshot(movements, end, person, year);
  if (!month) return result;
  const before = new Date(Date.UTC(year, month - 1, 0))
    .toISOString()
    .slice(0, 10);
  // Reclassify prior usage consistently on both sides of the monthly opening.
  const initial = leaveSnapshot(movements, before, person, year, end);
  for (const key of ["total", "carryover", "annual", "seniority"] as const) {
    const g = result[key],
      p = initial[key];
    g.total = r(g.total - p.total + p.closing);
    g.used = r(g.used - p.used);
    g.expired = r(g.expired - p.expired);
    g.closing = r(g.total - g.used - g.expired);
  }
  result.advance = r(result.advance - initial.advance);
  result.remaining = r(result.total.closing + result.advance);
  return result;
}
