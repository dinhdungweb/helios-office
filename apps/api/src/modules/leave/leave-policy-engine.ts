import { renewedAnnualAllowance } from "./leave-report-math";
import { accrualTarget } from "./leave-rules";
import {
  defaultLeavePolicy,
  type LeavePolicyConfiguration,
  type LeavePolicyRule,
  type PolicyPerson,
  type PolicyAutomaticEntry,
  type PolicyMovement,
  type PolicyOpening,
} from "./leave-policy.types";

const round = (n: number) => Math.round(n * 100) / 100;
export const monthEnd = (month: string) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
export const monthAdd = (date: string, count: number) => {
  const [y, m] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + count, 1)).toISOString().slice(0, 7);
};
const monthsBetween = (from: string, to: string) =>
  (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
  Number(to.slice(5, 7)) -
  Number(from.slice(5, 7));
const addMonths = (date: string, n: number) => {
  const m = monthAdd(date, n);
  return `${m}-${String(Math.min(Number(date.slice(8, 10)), Number(monthEnd(m).slice(8, 10)))).padStart(2, "0")}`;
};
export function policyFor(
  config: LeavePolicyConfiguration,
  person: Pick<
    PolicyPerson,
    "id" | "departmentIds" | "positionId" | "titleId" | "levelId"
  > & Partial<Pick<PolicyPerson, "contracts">>,
  month: string,
) {
  const scoped = config.policies.filter(
    (p) =>
      p.from <= month &&
      (!p.to || p.to >= month) &&
      (!p.departments.length ||
        p.departments.some((id) => person.departmentIds.includes(id))) &&
      (!p.positions.length ||
        (!!person.positionId && p.positions.includes(person.positionId))) &&
      (!p.titles.length ||
        (!!person.titleId && p.titles.includes(person.titleId))) &&
      (!p.levels.length ||
        (!!person.levelId && p.levels.includes(person.levelId))) &&
      (!p.employees.length || p.employees.includes(person.id)),
  );
  if (!scoped.length) return null;
  // Trial 7324/7325: the first scope may cover the entire company but
  // accept only permanent contracts. Check the actual payroll window.
  const { start, end } = windowOf(config, month);
  const contracts = person.contracts;
  const eligible = contracts
    ? scoped.filter(p => hasPolicyContract(p, contracts, start, end))
    : scoped;
  // Keep the scoped restriction when no contract qualifies. Returning null
  // here would switch the accrual engine to the legacy statutory grant.
  const matches = eligible.length ? eligible : scoped;
  const first = matches[0];
  // Trial 13165 kept the first eligible scope even when a later department
  // rule covered the month. Revisions of the same scope still supersede it.
  const scopeFields = [
    "departments",
    "positions",
    "titles",
    "levels",
    "employees",
  ] as const;
  for (let i = matches.length - 1; i > 0; i--) {
    const candidate = matches[i];
    if (
      scopeFields.every((key) => {
        const a = first[key],
          b = candidate[key];
        if (a.length !== b.length) return false;
        if (!a.length) return true;
        const ids = new Set(a);
        return b.every((id) => ids.has(id));
      })
    )
      return candidate;
  }
  return first;
}
export function contractMatches(
  c: PolicyPerson["contracts"][number],
  types: string[],
) {
  return (
    !types.length ||
    types.includes(c.type) ||
    (!!c.typeId && types.includes(c.typeId))
  );
}
export function hasPolicyContract(
  rule: LeavePolicyRule, contracts: PolicyPerson["contracts"], start: string, end: string,
) {
  return !rule.contractTypes.length || contracts.some(c =>
    c.start <= end && (!c.end || c.end >= start) && contractMatches(c, rule.contractTypes));
}

// Historical monthly reports retain a fixed allowance earned during the
// period even when the qualifying contract ended before the last day.
// Never use this projection to authorize a new leave request.
export function historicalAdvance(
  rule: LeavePolicyRule, person: Pick<PolicyPerson, "contracts" | "hasTermination">, start: string, end: string,
) {
  if (!rule.advanceEnabled || rule.advanceMode !== "custom" ||
      (rule.blockAdvanceOnTermination && person.hasTermination)) return 0;
  return person.contracts.some(c =>
    contractMatches(c, rule.contractTypes) && contractMatches(c, rule.advanceContracts) &&
    (!c.end || c.end >= start) &&
    addMonths(c.start, rule.advanceMinimumMonths) <= (c.end && c.end < end ? c.end : end)
  ) ? rule.advanceDays : 0;
}

function sourceDate(source: string, person: PolicyPerson, p: LeavePolicyRule) {
  if (source === "hire") return person.start;
  if (source === "official") return person.official;
  return (
    person.contracts
      .filter((c) =>
        source.startsWith("contract:")
          ? c.typeId === source.slice(9) || c.type === source.slice(9)
          : contractMatches(c, p.contractTypes),
      )
      .map((c) => c.start)
      .sort()[0] ?? null
  );
}
function tenureYears(person: PolicyPerson, p: LeavePolicyRule, date: string) {
  let start = sourceDate(p.senioritySource, person, p);
  if (!start) return 0;
  const hires = person.employment
    .filter((e) => e.kind === "hire" && e.date <= date)
    .map((e) => e.date)
    .sort();
  if (p.rehireMode === "restart") {
    const latest = hires.at(-1) ?? person.start;
    if (latest > start) start = latest;
  }
  if (
    p.rehireMode !== "restart" &&
    p.senioritySource === "hire" &&
    hires.length
  )
    start = hires[0] < start ? hires[0] : start;
  let gap = 0;
  if (p.rehireMode === "exclude_gap")
    for (const end of person.employment.filter(
      (e) => e.kind === "termination" && e.date <= date,
    )) {
      const next = hires.find((h) => h > end.date);
      if (next) gap += new Date(next).getTime() - new Date(end.date).getTime();
    }
  const adjusted = new Date(new Date(date).getTime() - gap)
    .toISOString()
    .slice(0, 10);
  return Math.max(
    0,
    Number(adjusted.slice(0, 4)) -
      Number(start.slice(0, 4)) -
      (adjusted.slice(5) < start.slice(5) ? 1 : 0),
  );
}
export function policySeniority(
  person: PolicyPerson,
  p: LeavePolicyRule,
  date: string,
) {
  if (!p.seniorityEnabled) return 0;
  let years = tenureYears(person, p, date),
    days = 0;
  for (let i = 0; i < p.senioritySteps.length; i++) {
    const step = p.senioritySteps[i];
    if (years < step.years) break;
    years -= step.years;
    days += step.days;
    if (i === p.senioritySteps.length - 1)
      days += Math.floor(years / step.years) * step.days;
  }
  return days;
}
export function policyMonth(config: LeavePolicyConfiguration, date: string) {
  const day = Math.min(
    config.monthlyStartDay,
    Number(monthEnd(date.slice(0, 7)).slice(8)),
  );
  return Number(date.slice(8)) < day ? monthAdd(date, -1) : date.slice(0, 7);
}
export function windowOf(config: LeavePolicyConfiguration, month: string) {
  const start = `${month}-${String(Math.min(config.monthlyStartDay, Number(monthEnd(month).slice(8)))).padStart(2, "0")}`;
  const next = monthAdd(month, 1),
    finish = `${next}-${String(Math.min(config.monthlyStartDay, Number(monthEnd(next).slice(8)))).padStart(2, "0")}`;
  return {
    start,
    end: new Date(new Date(finish).getTime() - 86400000)
      .toISOString()
      .slice(0, 10),
  };
}
export function cycleStart(
  p: LeavePolicyRule,
  date: string,
  config: LeavePolicyConfiguration,
) {
  const month = policyMonth(config, date);
  const y =
    Number(month.slice(0, 4)) -
    (Number(month.slice(5, 7)) < p.cycleMonth ? 1 : 0);
  return windowOf(config, `${y}-${String(p.cycleMonth).padStart(2, "0")}`)
    .start;
}
function monthlyPortion(days: number, p: LeavePolicyRule, month: string) {
  const index = (Number(month.slice(5, 7)) - p.cycleMonth + 12) % 12;
  return round((days * (index + 1)) / 12) - round((days * index) / 12);
}
function monthlyDays(p: LeavePolicyRule, month: string) {
  return p.monthlyMode === "first" && p.annualDays >= 12
    ? Number(month.slice(5, 7)) === p.cycleMonth
      ? p.annualDays - 11
      : 1
    : monthlyPortion(p.annualDays, p, month);
}
function suspended(p: LeavePolicyRule, person: PolicyPerson, start: string, end: string) {
  // Place each cutoff inside the actual leave period, including cycles whose
  // first and last days fall in different calendar months.
  const cutoff = (day: number) => {
    const month = (day < Number(start.slice(8)) ? end : start).slice(0,7);
    return month + "-" + String(Math.min(day, Number(monthEnd(month).slice(8)))).padStart(2,"0");
  };
  const excluded = (l: { from: string; to: string | null; maternity: boolean; paid?: boolean }) => {
    const enabled = l.maternity
      ? p.maternityExcluded
      : !l.paid &&
        new Date(l.to ?? end).getTime() - new Date(l.from).getTime() >=
          29 * 86400000 &&
        p.longUnpaidExcluded;
    if (!enabled || l.from > end || (l.to !== null && l.to < start))
      return false;
    const startCut = l.maternity
        ? p.maternityLeaveCutoff
        : p.longUnpaidLeaveCutoff,
      endCut = l.maternity ? p.maternityReturnCutoff : p.longUnpaidReturnCutoff;
    if (
      startCut !== null && l.from > cutoff(startCut)
    )
      return false;
    if (l.to === null) return true;
    // toDate is inclusive. A return on the cutoff is not before it.
    const returned = new Date(Date.parse(l.to) + 86400000).toISOString().slice(0, 10);
    if (
      returned <= end && endCut !== null && returned < cutoff(endCut)
    )
      return false;
    return true;
  };
  return person.leaves.some(excluded) || !!person.suspensions?.some(excluded);
}
export function monthlyPolicyGrant(
  config: LeavePolicyConfiguration,
  person: PolicyPerson,
  month: string,
  asOf: string,
  forecast = false,
) {
  const p = policyFor(config, person, month),
    window = windowOf(config, month),
    end = window.end,
    start = window.start;
  if (!p) {
    const y = Number(month.slice(0, 4)),
      m = Number(month.slice(5, 7)),
      info = { startDate: person.start, endDate: person.end };
    const previous = m > 1 ? accrualTarget(info, y, m - 1) : 0,
      total = accrualTarget(info, y, m) - previous;
    const seniority =
      accrualTarget(info, y, m, 0) -
      (m > 1 ? accrualTarget(info, y, m - 1, 0) : 0);
    return {
      date: `${month}-01`,
      annual: round(total - seniority),
      seniority,
      bonus: 0,
    };
  }
  const zero = { date: start, annual: 0, seniority: 0, bonus: 0 };
  const anchor = sourceDate(p.startSource, person, p);
  if (
    !anchor ||
    person.start > end ||
    (person.end && person.end < start) ||
    anchor > end
  )
    return zero;
  const matching = person.contracts
    .filter((c) => contractMatches(c, p.contractTypes))
    .sort((a, b) => a.start.localeCompare(b.start));
  if (
    p.contractTypes.length &&
    !matching.some((c) => c.start <= end && (!c.end || c.end >= start))
  )
    return zero;
  const contractAnchor = p.contractTypes.length ? matching[0].start : anchor;
  const eligible = addMonths(contractAnchor, p.minimumContractMonths);
  let firstMonth = eligible.slice(0, 7);
  if (
    p.joinCutoff !== null &&
    Number(eligible.slice(8)) >= p.joinCutoff &&
    !(p.grantOnContractStart && p.minimumContractMonths === 0)
  )
    firstMonth = monthAdd(firstMonth, 1);
  if (month < firstMonth) return zero;
  // The cutoff on the accrual date can remove only a backfilled month.
  // It must never invalidate the current month's contract-start grant.
  const accrue = p.accrueFrom === "probation"
    ? (p.startSource === "first_contract" ? person.start : anchor)
    : eligible;
  if (accrue > end) return zero;
  if (
    p.terminationCutoff !== null &&
    person.end?.slice(0, 7) === month &&
    Number(person.end.slice(8)) < p.terminationCutoff
  )
    return zero;
  if (suspended(p, person, start, end)) return zero;
  const last = asOf < end ? asOf : end;
  // Trial's FIRST mode grants the vested seniority allowance independently
  // of the monthly attendance threshold. Later anniversaries add only the delta.
  let vested = 0;
  if (p.monthlyMode === "first" && p.seniorityEnabled && eligible <= last && start <= last) {
    const previous = new Date(Date.parse(start) - 86400000).toISOString().slice(0, 10);
    const initial = month === firstMonth || month === p.from || Number(month.slice(5)) === p.cycleMonth;
    const earnedThrough = person.end && person.end < last ? person.end : last;
    vested = Math.max(0, policySeniority(person, p, earnedThrough) -
      (initial ? 0 : policySeniority(person, p, previous)));
  }
  const vestedOnly = { ...zero, date: eligible > start ? eligible : start, seniority: vested };
  const unpaid = person.leaves
    .filter((l) => !l.paid && l.date >= start && l.date <= last)
    .reduce((s, l) => s + l.units, 0);
  // A half-shift can be half of a hundredth. Keep that precision while
  // excluding floating-point noise such as 0.1 + 0.2 > 0.3.
  if (p.maxUnpaidDays !== null && Math.round(unpaid * 1000) / 1000 > p.maxUnpaidDays)
    return zero;
  const attendance = person.attendance
    .filter((a) => a.date >= start && a.date <= last)
    .sort((a, b) => a.date.localeCompare(b.date));
  const worked = attendance.reduce(
    (s, a) => s + (a.worked > 0 ? Math.min(1, a.units) : 0),
    0,
  );
  // AttendanceDay.workUnits is Decimal(5,2). Compare at that precision both
  // here and when locating the first date that meets the grant threshold.
  if (!forecast && p.minimumWorkedDays !== null && round(worked) < p.minimumWorkedDays)
    return vestedOnly;
  let grant =
    p.grantDay === "end"
      ? end
      : p.grantDay === "start"
        ? start
        : /^\d+$/.test(p.grantDay)
          ? `${month}-${String(Math.min(Number(p.grantDay), Number(monthEnd(month).slice(8)))).padStart(2, "0")}`
          : start;
  if (/^\d+$/.test(p.grantDay) && grant < start) {
    const next = monthAdd(month, 1);
    grant = `${next}-${String(Math.min(Number(p.grantDay), Number(monthEnd(next).slice(8)))).padStart(2, "0")}`;
    if (grant > end) grant = end;
  }
  if (p.grantDay === "worked" || p.grantDay === "actual_worked") {
    let count = 0;
    const threshold = p.grantWorkedDays ?? p.minimumWorkedDays ?? 20;
    const day = attendance.find((a) => {
      // Trial day_new_attendance_on counts actual work only. The separate
      // minimumWorkedDays condition determines eligibility for the month.
      if (a.worked <= 0) return false;
      count += Math.min(1, a.units);
      return round(count) >= threshold;
    });
    if (!day && !forecast) return vestedOnly;
    grant = day?.date ?? end;
  }
  // A scheduled monthly payment can precede the contract date for an
  // existing employee. Never anticipate a minimum service requirement.
  if (month === firstMonth && eligible > grant &&
      (p.minimumContractMonths > 0 || !p.contractTypes.length)) grant = eligible;
  if (grant < person.start) grant = person.start;
  if (
    p.grantOnContractStart &&
    p.minimumContractMonths === 0 &&
    contractAnchor.slice(0, 7) === month
  )
    grant = contractAnchor;
  if (grant > asOf || (person.end && grant > person.end)) return vestedOnly;
  const included = [month];
  // Trial 13155: the deferred September grant survived an October
  // suspension. Pay it once on return, without crediting suspended months.
  if (p.previousMonths !== "discard" && accrue.slice(0, 7) < firstMonth) {
    const first = accrue.slice(0, 7);
    const skipFirst = p.previousMonths === "exclude_contract_month" &&
      p.joinCutoff !== null && Number(accrue.slice(8)) >= p.joinCutoff;
    const cycle = cycleStart(p, start, config).slice(0, 7);
    let creditMonth = firstMonth;
    if (firstMonth > cycle && firstMonth >= p.from) {
      while (creditMonth < month) {
        const period = windowOf(config, creditMonth);
        if (!suspended(p, person, period.start, period.end) ||
            policyFor(config, person, creditMonth) !== p) break;
        creditMonth = monthAdd(creditMonth, 1);
      }
    }
    if (creditMonth === month) {
      for (let m = first < cycle ? cycle : first; m < firstMonth; m = monthAdd(m, 1)) {
        const period = windowOf(config, m);
        if ((m !== first || !skipFirst) && !suspended(p, person, period.start, period.end))
          included.push(m);
      }
    }
  }
  const annual = included.reduce((s, m) => s + monthlyDays(p, m), 0),
    seniority = p.monthlyMode === "first" ? vested : included.reduce(
      (sum, m) => sum + monthlyPortion(policySeniority(person, p, end), p, m),
      0,
    );
  let bonus = 0;
  if (p.bonusEnabled) {
    const origin =
      p.bonusStart === "hire" ? person.start : cycleStart(p, start, config);
    let continuous = monthsBetween(origin, month) + 1;
    if (p.bonusContinuity === "attendance") {
      continuous = 0;
      // Count consecutive periods that actually grant leave. Attendance and
      // unpaid-day thresholds already participate in that grant decision.
      // Disable bonuses while inspecting periods to avoid recursive awards.
      const withoutBonuses = {
        ...config,
        policies: config.policies.map((rule) => ({
          ...rule,
          bonusEnabled: false,
        })),
      };
      for (let m = month; m >= origin.slice(0, 7); m = monthAdd(m, -1)) {
        if (
          monthlyPolicyGrant(withoutBonuses, person, m, asOf, forecast)
            .annual <= 0
        )
          break;
        continuous++;
      }
    }
    if (continuous > 0 && continuous % p.bonusEveryMonths === 0)
      bonus = p.bonusDays;
  }
  return {
    date: grant,
    annual: round(annual),
    seniority: round(seniority),
    bonus,
  };
}

export function carryExpiry(
  p: LeavePolicyRule,
  date: string,
  monthlyStartDay = Number(date.slice(8)),
) {
  if (!p.carryExpiry) return null;
  if (p.carryExpiry === "custom") {
    const valid = (year: number) => {
      const month = `${year}-${p.carryExpiryDate!.slice(0, 2)}`;
      return `${month}-${String(Math.min(Number(p.carryExpiryDate!.slice(3)), Number(monthEnd(month).slice(8)))).padStart(2, "0")}`;
    };
    const year = Number(date.slice(0, 4));
    const candidate = valid(year);
    return candidate < date ? valid(year + 1) : candidate;
  }
  const [mode, value] = p.carryExpiry.split(":");
  const n = Number(value);
  const finishMonth = monthAdd(date, n),
    finish = `${finishMonth}-${String(Math.min(monthlyStartDay, Number(monthEnd(finishMonth).slice(8)))).padStart(2, "0")}`;
  let result =
    mode === "cycle"
      ? new Date(new Date(finish).getTime() - 86400000)
          .toISOString()
          .slice(0, 10)
      : monthEnd(monthAdd(`${date.slice(0, 4)}-01`, n - 1));
  while (result < date) result = monthEnd(monthAdd(result, 12));
  return result;
}

// Replay actual dated manual grants/usage alongside configured grants. Automatic entries are
// returned separately; reconciling them never rewrites a request or a manual adjustment.
export function calculatePolicyYear(
  config: LeavePolicyConfiguration,
  person: PolicyPerson,
  year: number,
  asOf: string,
  opening: PolicyOpening,
  movements: PolicyMovement[],
  replay?: { from: string; previous: Record<string, PolicyAutomaticEntry> },
) {
  const until = asOf < `${year}-12-31` ? asOf : `${year}-12-31`;
  const entries: Record<string, PolicyAutomaticEntry> = {};
  const since = replay?.from ?? `${year}-01-01`;
  // A monthly replay starts from posted transactions, including manual leave.
  // Keep their keys so reconciliation never undoes an earlier period.
  if (replay) {
    movements = [...movements];
    opening = { annual: 0, seniority: 0, carryover: 0, carryExpiry: null };
    for (const [key, entry] of Object.entries(replay.previous)) {
      if (entry.date >= since) continue;
      entries[key] = entry;
      movements.push({
        date: entry.date, amount: entry.amount,
        category: entry.field === "expired" ? "expired" : entry.category === "deduction" ? "used" : entry.category,
        ledgerCategory: entry.category,
      });
    }
  }
  let annual = opening.annual,
    seniority = opening.seniority;
  const lots: { amount: number; expires: string | null }[] =
    opening.carryLots?.map((l) => ({ ...l })) ??
    (opening.carryover
      ? [{ amount: opening.carryover, expires: opening.carryExpiry }]
      : []);
  const add = (
    key: string,
    date: string,
    category: PolicyAutomaticEntry["category"],
    amount: number,
    fieldOverride?: PolicyAutomaticEntry["field"],
  ) => {
    if (!amount || (entries[key] && entries[key].date < since)) return;
    const field =
      category === "carryover"
        ? "carriedOver"
        : category === "expired"
          ? "expired"
          : category === "deduction"
            ? "used"
            : "entitled";
    entries[key] = {
      date,
      category,
      field: fieldOverride ?? field,
      amount: round(amount),
    };
  };
  add("opening:annual", `${year}-01-01`, "annual", annual);
  add("opening:seniority", `${year}-01-01`, "seniority", seniority);
  add("opening:carry", `${year}-01-01`, "carryover", opening.carryover);
  const events: { date: string; order: number; run: () => void }[] = [];
  const consume = (amount: number, manual = false, at?: string) => {
    let rest = amount;
    for (const lot of lots.sort((a, b) =>
      (a.expires ?? "9999").localeCompare(b.expires ?? "9999"),
    )) {
      const used = Math.min(Math.max(0, lot.amount), rest);
      lot.amount -= used;
      rest -= used;
    }
    if (at) {
      const preferred = allowance(at, Math.min(rest, annual));
      if (manual) {
        annual -= preferred;
        rest -= preferred;
      }
    }
    if (manual) {
      const fromSenior = Math.min(Math.max(0, seniority), rest);
      seniority -= fromSenior;
      rest -= fromSenior;
    }
    const usedAnnual = Math.min(Math.max(0, annual), rest);
    annual -= usedAnnual;
    rest -= usedAnnual;
    const usedSenior = Math.min(Math.max(0, seniority), rest);
    seniority -= usedSenior;
    rest -= usedSenior;
    annual -= rest;
  };
  for (let m = 0; m <= 12; m++) {
    const month =
        m === 0 ? `${year - 1}-12` : `${year}-${String(m).padStart(2, "0")}`,
      start = windowOf(config, month).start,
      p =
        policyFor(config, person, month) ??
        defaultLeavePolicy("legacy", `${year}-01`);
    if (start > until) break;
    if (start >= since && Number(month.slice(5, 7)) === p.cycleMonth)
      events.push({
        date: start,
        order: 1,
        run: () => {
          const carryDebt = -lots.reduce(
            (sum, lot) => sum + Math.min(0, lot.amount),
            0,
          );
          if (carryDebt) {
            for (const lot of lots) if (lot.amount < 0) lot.amount = 0;
            annual -= carryDebt;
            add(`cycle:${month}:carryDebt`, start, "carryover", carryDebt);
            add(`cycle:${month}:annualDebt`, start, "annual", -carryDebt);
          }
          // FIRST awards are renewed in their own group, with the unused
          // entitlement expiring at the cycle boundary (Trial 13165).
          const positive = Math.max(0, annual) + (p.monthlyMode === "first" ? 0 : Math.max(0, seniority)),
            room = p.carryExpiry
              ? p.carryCapEnabled
                ? Math.max(
                    0,
                    p.carryCap -
                      lots.reduce((s, l) => s + Math.max(0, l.amount), 0),
                  )
                : positive
              : 0;
          const carried = Math.min(positive, room),
            annualTransfer = Math.min(Math.max(0, annual), carried),
            seniorTransfer = carried - annualTransfer;
          add(`cycle:${month}:annual`, start, "annual", -annualTransfer);
          add(`cycle:${month}:seniority`, start, "seniority", -seniorTransfer);
          add(`cycle:${month}:carry`, start, "carryover", carried);
          add(
            `cycle:${month}:expiredAnnual`,
            start,
            "annual",
            Math.max(0, annual) - annualTransfer,
            "expired",
          );
          add(
            `cycle:${month}:expiredSeniority`,
            start,
            "seniority",
            Math.max(0, seniority) - seniorTransfer,
            "expired",
          );
          if (carried)
            lots.push({
              amount: carried,
              expires: carryExpiry(p, start, config.monthlyStartDay),
            });
          if (annual < 0) {
            if (!p.carryNegative) {
              add(`cycle:${month}:negative`, start, "annual", -annual);
              annual = 0;
            }
          } else annual = 0;
          seniority = 0;
        },
      });
    const grant = monthlyPolicyGrant(config, person, month, until);
    if (grant.date >= since && grant.date <= until)
      events.push({
        date: grant.date,
        order: 2,
        run: () => {
          annual += grant.annual + grant.bonus;
          seniority += grant.seniority;
          add(
            `grant:${month}:annual`,
            grant.date,
            "annual",
            grant.annual + grant.bonus,
          );
          add(
            `grant:${month}:seniority`,
            grant.date,
            "seniority",
            grant.seniority,
          );
        },
      });
    if (p.deductionEnabled) {
      const from = `${month}-${String(Math.min(config.monthlyStartDay, Number(monthEnd(month).slice(8)))).padStart(2, "0")}`,
        toMonth = monthAdd(month, 1),
        to = `${toMonth}-${String(Math.min(config.monthlyStartDay, Number(monthEnd(toMonth).slice(8)))).padStart(2, "0")}`;
      const through = until < to ? until : to;
      const counted = person.leaves
        .filter(
          (l) =>
            l.date >= from &&
            l.date < to &&
            l.date <= through &&
            p.deductionReasons.includes(l.code),
        )
        .sort((a, b) => a.date.localeCompare(b.date));
      const units = counted.reduce((s, l) => s + l.units, 0),
        prior = counted
          .filter((l) => l.date < `${year}-01-01`)
          .reduce((s, l) => s + l.units, 0);
      const amount = round(
        (Math.floor(round(units) / p.deductionEveryDays) -
          Math.floor(round(prior) / p.deductionEveryDays)) *
          p.deductionDays,
      );
      if (amount && counted.at(-1)!.date >= since)
        events.push({
          date: counted.at(-1)!.date,
          order: 4,
          run: () => {
            consume(amount);
            add(
              `deduction:${month}`,
              counted.at(-1)!.date,
              "deduction",
              amount,
            );
          },
        });
    }
  }
  // A correction cancels the matching dated posting before allocation.
  const net = new Map<string, PolicyMovement>();
  for (const [idx, event] of movements.entries()) {
    if (!event.ledgerCategory) {
      net.set(String(idx), event);
      continue;
    }
    const key = [event.date, event.category, event.ledgerCategory ?? ""].join(
      ":",
    );
    net.set(key, {
      ...event,
      amount: (net.get(key)?.amount ?? 0) + event.amount,
    });
  }
  const allowance = renewedAnnualAllowance(
    [...net.values()].filter(e => e.category === "annual" && e.ledgerCategory === "annual")
      .map(e => ({ date: e.date, amount: e.amount, category: e.ledgerCategory, field: e.field ?? "adjusted" })),
    until,
  );
  for (const [i, e] of [...net.values()].entries())
    if (e.amount !== 0 && e.date >= `${year}-01-01` && e.date <= until)
      events.push({
        date: e.date,
        order: 3,
        run: () => {
          if (e.category === "annual" || e.category === "advance")
            annual += e.amount;
          else if (e.category === "seniority") seniority += e.amount;
          else if (e.category === "carryover") {
            const rule =
              policyFor(config, person, policyMonth(config, e.date)) ??
              defaultLeavePolicy("legacy", `${year}-01`);
            lots.push({
              amount: e.amount,
              expires: carryExpiry(rule, e.date, config.monthlyStartDay),
            });
          } else if (e.category === "used") {
            if (e.amount >= 0) consume(e.amount, e.ledgerCategory === "used", e.date);
            else annual -= e.amount;
          } else if (e.category === "expired") {
            if (e.ledgerCategory === "annual") annual -= e.amount;
            else if (e.ledgerCategory === "seniority") seniority -= e.amount;
            else if (e.ledgerCategory === "carryover") {
              let left = e.amount;
              for (const lot of lots) {
                const cut = Math.min(Math.max(0, lot.amount), left);
                lot.amount -= cut;
                left -= cut;
              }
            } else consume(e.amount);
          }
          void i;
        },
      });
  events.sort((a, b) => a.date.localeCompare(b.date) || a.order - b.order);
  let expiredSeq = 0;
  const expire = (day: string) => {
    for (const lot of lots)
      if (lot.expires && lot.expires < day && lot.amount > 0) {
        const amount = lot.amount;
        lot.amount = 0;
        const at = new Date(new Date(lot.expires).getTime() + 86400000)
          .toISOString()
          .slice(0, 10);
        if (at < since) { lot.amount = amount; continue; }
        add(`expiry:${at}:${expiredSeq++}`, at, "carryover", amount, "expired");
      }
  };
  for (const event of events) {
    if (event.date >= since) expire(event.date);
    event.run();
  }
  expire(until);
  return {
    entries,
    closing: {
      annual: round(annual),
      seniority: round(seniority),
      carryover: round(lots.reduce((s, l) => s + l.amount, 0)),
      carryLots: lots
        .filter((l) => Math.abs(l.amount) > 0.001)
        .map((l) => ({ amount: round(l.amount), expires: l.expires })),
      carryExpiry:
        lots
          .filter((l) => l.amount > 0 && l.expires)
          .map((l) => l.expires!)
          .sort()[0] ?? null,
    },
  };
}

export function policyAdvance(
  config: LeavePolicyConfiguration,
  person: PolicyPerson,
  asOf: string,
  requestedDate = asOf,
) {
  const p = policyFor(config, person, policyMonth(config, asOf));
  if (
    !p?.advanceEnabled ||
    (p.blockAdvanceOnTermination && person.hasTermination)
  )
    return 0;
  const contract = person.contracts
    .filter(
      (c) =>
        c.start <= asOf &&
        (!c.end || c.end >= asOf) &&
        contractMatches(c, p.contractTypes) && contractMatches(c, p.advanceContracts),
    )
    .sort((a, b) => a.start.localeCompare(b.start))[0];
  if (!contract || addMonths(contract.start, p.advanceMinimumMonths) > asOf)
    return 0;
  if (p.advanceMode === "custom") return p.advanceDays;
  const start = cycleStart(p, asOf, config),
    index = monthsBetween(start, policyMonth(config, asOf)),
    endIndex =
      p.advanceMode === "half"
        ? (Math.floor(index / 6) + 1) * 6 - 1
        : p.advanceMode === "quarter"
          ? (Math.floor(index / 3) + 1) * 3 - 1
          : 11;
  const until =
    p.advanceMode === "future"
      ? requestedDate
      : windowOf(config, monthAdd(start, endIndex)).end;
  const currentMonth = policyMonth(config, asOf),
    futureCurrent = monthlyPolicyGrant(
      config,
      person,
      currentMonth,
      windowOf(config, currentMonth).end,
      true,
    ),
    current = monthlyPolicyGrant(config, person, currentMonth, asOf);
  let days = round(
    (futureCurrent.date <= until
      ? futureCurrent.annual + futureCurrent.seniority
      : 0) -
      current.annual -
      current.seniority,
  );
  for (
    let m = monthAdd(currentMonth, 1);
    m <= policyMonth(config, until) && m <= monthAdd(start, 11);
    m = monthAdd(m, 1)
  ) {
    const grant = monthlyPolicyGrant(
      config,
      person,
      m,
      windowOf(config, m).end,
      true,
    );
    if (grant.date <= until) days += grant.annual + grant.seniority;
  }
  return Math.max(0, round(days));
}
