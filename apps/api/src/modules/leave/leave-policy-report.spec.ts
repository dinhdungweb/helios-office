import {
  defaultLeavePolicy,
  type PolicyPerson,
  type PolicyMovement,
} from "./leave-policy.types";
import { LeaveReportService } from "./leave-report.service";
import { personalLeavePeriods } from "./personal-leave-periods";
import { monthlyPolicyGrant, policyAdvance, policyFor, calculatePolicyYear } from "./leave-policy-engine";
import { leaveSnapshot, type Movement } from "./leave-report-math";
const person: PolicyPerson = {
  id: "qa",
  start: "2025-07-01",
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
describe("AT-34/35 Trial 13165, advances on the monthly and annual board", () => {
  const employee = { id: "qa", code: "QA", fullName: "QA", startDate: new Date("2020-01-01"), endDate: null };
  const effectiveDate = new Date("2026-12-01");
  const transactions = [
    { field: "adjusted", category: "seniority", amount: 1, effectiveDate },
    { field: "adjusted", category: "advance", amount: 2, effectiveDate }
  ];
  const data = {
    employee: { findMany: async () => [employee] },
    leaveBalance: { findMany: async () => [{
      employeeId: "qa", leaveType: { code: "annual" }, transactions,
      entitled: 0, used: 0, pending: 0, adjusted: 3, carriedOver: 0, expired: 0
    }] }
  };
  const rule = defaultLeavePolicy("common", "2026-01");
  const load = async (month: number | undefined, policies: typeof rule[]) => {
    const reports = new LeaveReportService(data as never, { employeeWhere: () => ({}) } as never,
      {} as never, {} as never, undefined, {
        configuration: async () => ({ monthlyStartDay: 1, policies }),
        person: async () => person
      } as never);
    const [row] = await reports.load({year:2026,month}, {} as never);
    return row;
  };
  it.each([12,undefined])("honors disabled advances before filtering while keeping a manually granted day (%s)", async month => {
    expect(await load(month,[rule])).toMatchObject({ advance:0, remaining:1, seniority:{closing:1} });
    expect(await load(month,[])).toMatchObject({ advance:2, remaining:3 });
    expect(await load(month,[{...rule,advanceEnabled:true}])).toMatchObject({ advance:2, remaining:3 });
    expect(transactions[1].amount).toBe(2);
  });
});

describe("AT-35 policy ledger and report agree", () => {
  it("expires the old annual remainder without consuming newly transferred carryover", () => {
    const config = {
      monthlyStartDay: 1,
      policies: [
        {
          ...defaultLeavePolicy("qa", "2026-01"),
          seniorityEnabled: false,
          cycleMonth: 7,
          cycleEndMonth: 6,
          cycleEndYear: "next" as const,
          carryCapEnabled: true,
          carryCap: 5,
          carryExpiry: "cycle:1",
        },
      ],
    };
    const usage: PolicyMovement[] = [
      { date: "2026-05-05", category: "used", amount: 3 },
    ];
    for (const asOf of ["2026-07-01", "2026-08-01"]) {
      const generated = calculatePolicyYear(
        config,
        person,
        2026,
        asOf,
        { annual: 6, seniority: 0, carryover: 0, carryExpiry: null },
        usage,
      );
      const movements: Movement[] = [
        ...Object.values(generated.entries),
        ...usage.map((e) => ({ ...e, field: "used" })),
      ];
      const report = leaveSnapshot(movements, asOf);
      expect(report.carryover.closing).toBe(generated.closing.carryover);
      expect(report.annual.closing).toBe(generated.closing.annual);
      expect(report.seniority.closing).toBe(generated.closing.seniority);
      if (asOf === "2026-07-01") {
        expect(report.carryover.closing).toBe(5);
        expect(report.annual.closing).toBe(1);
        expect(report.annual.expired).toBe(4);
      }
    }
  });
  it("shows configured seniority and automatic deductions in their actual groups", () => {
    const config = {
      monthlyStartDay: 1,
      policies: [
        {
          ...defaultLeavePolicy("qa", "2026-01"),
          seniorityEnabled: true,
          senioritySteps: [{ years: 5, days: 12 }],
          deductionEnabled: true,
          deductionReasons: ["unpaid"],
          deductionEveryDays: 2,
          deductionDays: 0.5,
        },
      ],
    };
    const staff = {
      ...person,
      start: "2020-01-01",
      leaves: [
        {
          date: "2026-01-02",
          units: 4,
          code: "unpaid",
          paid: false,
          deductsBalance: false,
          from: "2026-01-02",
          to: "2026-01-05",
          maternity: false,
        },
      ],
    };
    const generated = calculatePolicyYear(
      config,
      staff,
      2026,
      "2026-01-31",
      { annual: 0, seniority: 0, carryover: 0, carryExpiry: null },
      [],
    );
    const report = leaveSnapshot(
      Object.values(generated.entries),
      "2026-01-31",
    );
    expect(report.seniority.total).toBe(1);
    expect(report.annual.used).toBe(1);
    expect(report.remaining).toBe(1);
    expect(report.remaining).toBe(
      generated.closing.annual +
        generated.closing.seniority +
        generated.closing.carryover,
    );
  });
  it("retains separate carry deadlines across the calendar-year boundary", () => {
    const config = {
      monthlyStartDay: 1,
      policies: [
        {
          ...defaultLeavePolicy("qa", "2026-01"),
          seniorityEnabled: false,
          cycleMonth: 7,
          cycleEndMonth: 6,
          cycleEndYear: "next" as const,
        },
      ],
    };
    const opening = {
      annual: 0,
      seniority: 0,
      carryover: 6,
      carryExpiry: "2027-03-31",
      carryLots: [
        { amount: 1, expires: "2027-03-31" },
        { amount: 5, expires: "2027-06-30" },
      ],
    };
    const r = calculatePolicyYear(
      config,
      person,
      2027,
      "2027-04-01",
      opening,
      [],
    );
    expect(r.closing.carryover).toBe(5);
    expect(r.closing.carryLots).toEqual([{ amount: 5, expires: "2027-06-30" }]);
  });
});

describe("AT-34/35 Trial 13155, contracts 7324 and 7325", () => {
  const common = { ...defaultLeavePolicy("shared", "2023-12"), contractTypes: ["permanent"], minimumWorkedDays: 20 };
  const scoped = {
    ...defaultLeavePolicy("qa", "2026-07"), to: "2027-01",
    departments: ["qa"], positions: ["qa-role"], contractTypes: ["training", "part-time"],
    startSource: "first_contract", accrueFrom: "eligibility" as const,
    cycleMonth: 7, cycleEndMonth: 6, cycleEndYear: "next" as const,
    advanceEnabled: true, advanceMode: "custom" as const, advanceDays: 2, advanceMinimumMonths: 1,
    longUnpaidExcluded: true, longUnpaidLeaveCutoff: 15, longUnpaidReturnCutoff: 15,
  };
  const config = { monthlyStartDay: 1, policies: [common, scoped] };
  const staff = {
    ...person, start: "2025-01-01", departmentIds: ["qa"], positionId: "qa-role",
    contracts: [
      { type: "probation", typeId: "training", start: "2026-09-15", end: "2026-11-14", probation: true },
      { type: "official", typeId: "part-time", start: "2026-11-15", end: "2026-12-31", probation: false },
    ],
  };
  const opening = { annual: 0, seniority: 0, carryover: 0, carryExpiry: null };
  const today = "2026-12-23";
  const employment = { startDate: staff.start, endDate: null };
  const result = calculatePolicyYear(config, staff, 2026, today, opening, []);
  const movements = Object.values(result.entries);

  it("uses the applicable contract, defers Sep 15, and grants November only once", () => {
    expect(policyFor(config, staff, "2026-11")).toBe(scoped);
    expect(["09", "10", "11", "12"].map(m =>
      monthlyPolicyGrant(config, staff, "2026-" + m, today).annual)).toEqual([0, 2, 1, 1]);
    expect(result.closing.annual).toBe(4);
    expect(policyAdvance(config, staff, today)).toBe(2);
    expect(policyAdvance(config, staff, "2026-10-14")).toBe(0);
    expect(policyAdvance(config, staff, "2026-11-30")).toBe(0);
    expect(policyAdvance(config, { ...staff, positionId: "other" }, today)).toBe(0);
    expect(monthlyPolicyGrant(config, { ...staff, contracts: [] }, "2026-11", today).annual).toBe(0);
    const switched = { ...staff, contracts: [
      staff.contracts[0], { ...staff.contracts[1], typeId: "permanent" },
    ] };
    expect(policyFor(config, switched, "2026-10")).toBe(scoped);
    expect(policyFor(config, switched, "2026-12")).toBe(common);
  });

  it("shows the two-day allowance in each eligible month without accumulating it", () => {
    const detail = personalLeavePeriods(new Map([[2026, movements]]), today, employment, config, staff);
    expect(detail.policyNumber).toBe(2);
    expect(detail.months.slice(0, 4).map(m => [m.remaining, m.advance])).toEqual([[6, 2], [5, 2], [4, 2], [0, 0]]);
    expect(detail.annual[0]).toMatchObject({ remaining: 6, advance: 2 });
    const noMatch = personalLeavePeriods(new Map(), today, employment, config, { ...staff, contracts: [] });
    expect(noMatch.policyNumber).toBeNull();
    expect(noMatch.months[0].advance).toBe(0);
  });

  it("retains the Sep credit across the 1–30 Oct HR suspension, but never credits Oct", () => {
    const suspended = { ...staff, suspensions: [{ from: "2026-10-01", to: "2026-10-30", maternity: false }] };
    const grants = (p: PolicyPerson, rules = config) => ["09", "10", "11", "12"].map(m =>
      monthlyPolicyGrant(rules, p, "2026-" + m, today).annual);
    expect(grants(suspended)).toEqual([0, 0, 2, 1]);
    expect(grants({ ...staff, suspensions: [{ from: "2026-10-01", to: "2026-10-29", maternity: false }] }))
      .toEqual([0, 2, 1, 1]);
    expect(grants(suspended, { ...config, policies: [common, { ...scoped, previousMonths: "discard" }] }))
      .toEqual([0, 0, 1, 1]);
    expect(grants({ ...staff, suspensions: [{ from: "2026-10-01", to: "2026-11-30", maternity: false }] }))
      .toEqual([0, 0, 0, 2]);
    expect(policyAdvance(config, suspended, "2026-10-31")).toBe(2);
    expect(calculatePolicyYear(config, suspended, 2026, today, opening, []).closing.annual).toBe(3);
  });

  it("projects October and November on the report used by the list and export", async () => {
    const db = {
      department: { findMany: async () => [{ id: "branch", parentId: "qa" }] },
      employee: { findMany: async () => [{
        id: "qa", code: "QA", fullName: "QA", startDate: new Date(staff.start), endDate: null,
        departmentId: "branch", positionId: staff.positionId, contracts: staff.contracts.map(c => ({
          type: c.type, contractTypeId: c.typeId, startDate: new Date(c.start), endDate: new Date(c.end),
        })),
      }] },
      leaveBalance: { findMany: async () => [{
        employeeId: "qa", leaveType: { code: "annual" }, entitled: 4, used: 0, pending: 0, adjusted: 0,
        carriedOver: 0, expired: 0, transactions: movements.map(m => ({ ...m, effectiveDate: new Date(m.date) })),
      }] },
    };
    const readPerson = jest.fn(async () => staff);
    const reports = new LeaveReportService(db as never, { employeeWhere: () => ({}) } as never,
      {} as never, {} as never, undefined, {
        configuration: async () => config, person: readPerson,
      } as never);
    jest.useFakeTimers({ now: new Date(today) });
    try {
      for (const month of [10, 11, 12]) {
        const [row] = await reports.load({ year: 2026, month }, {} as never);
        expect(row).toMatchObject({ advance: 2, remaining: month - 6 });
        expect(readPerson).toHaveBeenCalledTimes(month === 12 ? 1 : 0);
      }
    } finally {
      jest.useRealTimers();
    }
  });
});
