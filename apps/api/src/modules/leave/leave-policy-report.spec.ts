import {
  defaultLeavePolicy,
  type PolicyPerson,
  type PolicyMovement,
} from "./leave-policy.types";
import { calculatePolicyYear } from "./leave-policy-engine";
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
