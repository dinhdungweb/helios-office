import { manualCorrections } from "./leave-manual-reset";
import { leavePeriod, type Movement } from "./leave-report-math";
import { calculatePolicyYear } from "./leave-policy-engine";
import type { PolicyPerson, PolicyMovement } from "./leave-policy.types";

const item = (day: number, category: string, amount: number) => ({
  date: "2026-12-" + day,
  category,
  amount,
});
const a = item(10, "annual", 2),
  u = item(11, "used", 0.5),
  b = item(12, "annual", 1.5);
const trial = [
  a,
  u,
  b,
  item(12, "carryover", 1),
  item(12, "seniority", 2),
  item(13, "used", 1.25),
  item(14, "advance", 0.5),
];
function movements(rows: typeof trial): Movement[] {
  return [
    ...rows.map((r) => ({
      ...r,
      field:
        r.category === "used"
          ? "used"
          : r.category === "carryover"
            ? "carriedOver"
            : "adjusted",
    })),
    ...manualCorrections(rows, []),
  ];
}
describe("AT-34 Trial monthly and annual manual entries", () => {
  it("expires only unused days and subtracts actual request usage only once", () => {
    expect(leavePeriod(movements([a, u, b]), 2026).annual).toEqual({
      total: 3.5,
      used: 0.5,
      expired: 1.5,
      closing: 1.5,
    });
    expect(
      manualCorrections(
        [a, b],
        [],
        [{ date: u.date, amount: 0.5, field: "used" }],
      ),
    ).toEqual([
      { field: "expired", date: b.date, category: "annual", amount: 1.5 },
    ]);
  });
  it("matches all five types without rounding the actual ledger", () => {
    const s = leavePeriod(movements(trial), 2026);
    expect(s).toEqual({
      remaining: 3.25,
      advance: 0,
      total: { total: 6.5, used: 1.25, expired: 2, closing: 3.25 },
      annual: { total: 3.5, used: 0, expired: 2, closing: 1.5 },
      seniority: { total: 2, used: 0.25, expired: 0, closing: 1.75 },
      carryover: { total: 1, used: 1, expired: 0, closing: 0 },
    });
    expect(leavePeriod(movements(trial), 2026, 12)).toEqual(s);
    expect(leavePeriod(movements(trial), 2026, 11).remaining).toBe(0);
  });
  it("shows the deficit in totals and caps the amounts consumed from each grant", () => {
    const s = leavePeriod(
      movements(
        trial.map((m) => (m.date === "2026-12-13" ? { ...m, amount: 5 } : m)),
      ),
      2026,
    );
    expect(s.remaining).toBe(-0.5);
    expect([
      s.total.used,
      s.annual.used,
      s.annual.closing,
      s.seniority.used,
      s.carryover.used,
    ]).toEqual([5, 1.5, 0, 2, 1]);
  });
  it("reverses offsets on deletion and does not repeat on a reimport", () => {
    const previous = manualCorrections(trial, []);
    expect(manualCorrections(trial, previous)).toEqual([]);
    expect(manualCorrections([], previous)).toEqual(
      previous.map((m) => ({ ...m, amount: -m.amount })),
    );
    expect(manualCorrections([a, item(12, "annual", -1)], [])).toEqual([]);
  });
  it("uses the same allocation when the policy engine replays postings and reversals", () => {
    const person: PolicyPerson = {
      id: "qa",
      start: "2026-12-01",
      official: null,
      end: null,
      departmentIds: [],
      positionId: null,
      titleId: null,
      levelId: null,
      contracts: [],
      leaves: [],
      attendance: [],
      employment: [],
      hasTermination: false,
    };
    const input = movements(trial).map((m) => ({
      ...m,
      ledgerCategory: m.category,
      category: m.field === "expired" ? "expired" : m.category,
    })) as PolicyMovement[];
    const calc = (events: PolicyMovement[]) =>
      calculatePolicyYear(
        { monthlyStartDay: 1, policies: [] },
        person,
        2026,
        "2026-12-15",
        { annual: 0, carryover: 0, seniority: 0, carryExpiry: null },
        events,
      ).closing;
    const baseline = calc([]);
    expect(calc(input)).toMatchObject({
      annual: baseline.annual + 1.5,
      seniority: baseline.seniority + 1.75,
      carryover: baseline.carryover,
    });
  });
});
