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
  it("AT-35 replaces only outstanding policy seniority, reversibly (Trial 13165)", () => {
    const policy: Movement[] = [
      { date: "2026-01-01", category: "seniority", field: "entitled", amount: 1 },
      { date: "2026-07-01", category: "seniority", field: "expired", amount: 1 },
      { date: "2026-07-01", category: "seniority", field: "entitled", amount: 1 },
    ];
    const replacement = item(17, "seniority", 0.25);
    const reset = manualCorrections([replacement], [], policy);
    expect(reset).toEqual([{ ...replacement, field: "expired", amount: 1 }]);
    expect(leavePeriod([...policy, ...movements([replacement]), ...reset], 2026).seniority)
      .toEqual({ total: 2.25, used: 0, expired: 2, closing: 0.25 });
    expect(manualCorrections([replacement], reset, policy)).toEqual([]);
    expect(manualCorrections([item(17, "carryover", 0.75)], reset, policy))
      .toEqual([{ ...reset[0], amount: -1 }]);
    expect(manualCorrections([item(17, "seniority", -0.25)], [], policy)).toEqual([]);
    expect(manualCorrections([replacement], [], [
      ...policy, { date: "2026-12-16", field: "used", amount: 0.75 },
    ])).toEqual([{ ...reset[0], amount: 0.25 }]);
  });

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
  it.each([
    ["2026-11-30", 1.5, 0.75, 2.75, 0],
    ["2026-11-30", 0.5, 1, 3, 0.75],
    ["2026-12-05", 0.5, 0.5, 2.5, 1.25],
  ] as const)("Trial 13165 allocates %s usage of %s around a replacement grant", (date, amount, senior, closing, expired) => {
    const input: Movement[] = [
      { date: "2026-07-01", field: "entitled", amount: 2, category: "seniority" },
      { date: "2026-07-01", field: "expired", amount: 1, category: "seniority" },
      ...movements([
        { date: "2026-11-28", category: "annual", amount: 1.25 },
        { date, category: "used", amount },
        { date: "2026-12-03", category: "annual", amount: 2 },
      ]),
    ];
    const year = leavePeriod(input, 2026);
    const month = leavePeriod(input, 2026, 12);
    for (const report of [year, month]) {
      expect(report.annual.closing).toBe(2);
      expect(report.annual.expired).toBe(expired);
      expect(report.seniority.closing).toBe(senior);
      expect(report.remaining).toBe(closing);
    }
    expect(month.total.used).toBe(date.startsWith("2026-12") ? amount : 0);
    expect(month.annual.used).toBe(0);
    expect(leavePeriod(input, 2026, 11).seniority.used).toBe(date.startsWith("2026-11") ? Math.min(1, amount) : 0);
    const undo = { date: "2026-12-03", category: "annual", field: "adjusted", amount: -2 };
    expect(leavePeriod([...input, undo], 2026).seniority.used).toBe(Math.min(1, amount));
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
    const renewed = movements([
      item(10, "seniority", 1), item(11, "annual", 1.25),
      item(12, "used", 0.5), item(13, "annual", 2),
    ]).map(m => ({ ...m, ledgerCategory: m.category, category: m.field === "expired" ? "expired" : m.category })) as PolicyMovement[];
    expect(calc(renewed)).toMatchObject({ annual: baseline.annual + 2, seniority: baseline.seniority + 1 });
    expect(calc(input)).toMatchObject({
      annual: baseline.annual + 1.5,
      seniority: baseline.seniority + 1.75,
      carryover: baseline.carryover,
    });
  });
});

it("AT-34/35 Trial 13165 retires just the outstanding day and rounds only the report", async () => {
  const grants: Movement[] = [
    { date: "2026-07-01", field: "entitled", category: "seniority", amount: 1 },
    { date: "2026-08-01", field: "expired", category: "seniority", amount: 1 },
    { date: "2026-08-01", field: "entitled", category: "seniority", amount: 1 },
  ];
  const rows = [item(21, "seniority", 0.65)];
  const corrections = manualCorrections(rows, [], grants);
  const ledger = [...grants, ...movements(rows), ...corrections];
  const { LeaveReportExportHandler } = await import("./leave-report-transfer.handler");
  for (const month of [12, undefined]) {
    const report = leavePeriod(ledger, 2026, month);
    expect(report.remaining).toBe(0.65);
    const load = async () => [{ ...report, employee: { code: "QA", department: { name: "QA" } } }];
    const exporter = new LeaveReportExportHandler({} as never, { load } as never);
    const [record] = await exporter.rows({ year: 2026, month }, { scope: {} } as never);
    expect(record).toMatchObject({
      remaining: 0.7, total_total: month ? 1.7 : 2.7, seniority_expired: month ? 1 : 2, seniority_closing: 0.7,
    });
  }
  const undo = manualCorrections([], corrections, grants);
  expect(leavePeriod([...grants, ...corrections, ...undo], 2026, 12).remaining).toBe(1);
});
