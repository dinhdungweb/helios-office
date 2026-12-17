import {
  personalLeavePeriods,
  personalLeaveHistory,
} from "./personal-leave-periods";
import {
  defaultLeavePolicy,
  type PolicyPerson,
  type LeavePolicyConfiguration,
} from "./leave-policy.types";
import { LeaveReportService } from "./leave-report.service";
import { leavePeriod, type Movement } from "./leave-report-math";

const employment = { startDate: "2023-01-01", endDate: null };
const movements: Movement[] = [
  { date: "2026-07-01", field: "adjusted", category: "seniority", amount: 2 },
  { date: "2026-07-31", field: "expired", amount: 1 },
];
describe("AT-34 AT-35 individual leave", () => {
  it("shows four annual and 37 monthly rows, preserving prior seniority and leap days", () => {
    const rule = {
      ...defaultLeavePolicy("a", "2023-01"),
      cycleMonth: 7,
      cycleEndMonth: 6,
      cycleEndYear: "next",
      advanceEnabled: false,
    };
    const config = {
      policies: [{ ...rule, employees: ["other"] }, rule],
      monthlyStartDay: 1,
    } as LeavePolicyConfiguration;
    const result = personalLeavePeriods(
      new Map([[2026, movements]]),
      "2026-12-16",
      employment,
      config,
      { id: "qa", departmentIds: [] } as unknown as PolicyPerson,
    );
    expect(result.policyNumber).toBe(2);
    expect(result.annual).toHaveLength(4);
    expect(result.annual[0]).toMatchObject({
      start: "2026-07-01",
      end: "2027-06-30",
      total: { total: 2, expired: 1, closing: 1 },
    });
    expect(result.months).toHaveLength(37);
    expect(result.months[0]).toMatchObject({
      prior: 1,
      remaining: 1,
      seniority: { total: 1 },
    });
    expect(result.months[5]).toMatchObject({
      prior: 0,
      remaining: 1,
      seniority: { total: 2 },
    });
    expect(result.months[34].end).toBe("2024-02-29");
    expect(result.months[36].start).toBe("2023-12-01");
  });
  it("counts January once across ledgers and respects a non-calendar cutoff", () => {
    const rule = {
      ...defaultLeavePolicy("a", "2023-01"),
      cycleMonth: 7,
      cycleEndMonth: 6,
      cycleEndYear: "next",
      advanceEnabled: false,
    };
    const config = {
      policies: [rule],
      monthlyStartDay: 15,
    } as LeavePolicyConfiguration;
    const opening: Movement = {
      date: "2026-01-01",
      field: "entitled",
      category: "seniority",
      amount: 1,
    };
    const years = new Map<number, Movement[]>([
      [2025, [{ ...opening, date: "2025-07-15" }]],
      [
        2026,
        [
          opening,
          { date: "2026-01-11", field: "used", amount: 0.5 },
          {
            date: "2026-07-15",
            field: "entitled",
            category: "seniority",
            amount: 1,
          },
        ],
      ],
    ]);
    const result = personalLeavePeriods(
      years,
      "2026-12-16",
      employment,
      config,
      { id: "qa", departmentIds: [] } as unknown as PolicyPerson,
      new Map([[2026, [opening]]]),
    );
    expect(result.annual[1]).toMatchObject({
      start: "2025-07-15",
      end: "2026-07-14",
      seniority: { total: 1, used: 0.5, closing: 0.5 },
    });
    expect(result.annual[0]).toMatchObject({
      seniority: { total: 1.5, used: 0, closing: 1.5 },
    });
    expect(result.months[12]).toMatchObject({
      start: "2025-12-15",
      end: "2026-01-14",
      prior: 1,
      remaining: 0.5,
    });
    expect(result.months[11]).toMatchObject({
      start: "2026-01-15",
      remaining: 0.5,
    });
  });
  it("selects the live July cycle on either side of the cutoff, keeping manual edits in the calendar year", () => {
    const config = {
      policies: [{
        ...defaultLeavePolicy("cycle", "2021-01"),
        cycleMonth: 7,
        cycleEndMonth: 6,
        cycleEndYear: "next",
        advanceEnabled: false,
      }],
      monthlyStartDay: 15,
    } as LeavePolicyConfiguration;
    const years = new Map<number, Movement[]>([
      [2022, [{ ...movements[0], date: "2022-07-15" }]],
      [2025, [{ ...movements[0], date: "2025-07-15" }]],
      [2026, [{ date: "2026-04-05", field: "used", amount: 0.5 }]],
    ]);
    const at = (date: string) => personalLeavePeriods(
      years, date, employment, config,
      { id: "qa", departmentIds: [] } as unknown as PolicyPerson,
    );
    const before = at("2026-07-14");
    expect(before.calendarYear).toBe(2026);
    expect(before.annual[0]).toMatchObject({
      start: "2025-07-15", end: "2026-07-14",
      total: { total: 2, used: 0.5, closing: 1.5 },
    });
    expect(before.annual[3]).toMatchObject({ year: 2022, total: { total: 2 } });
    expect(before.months[0].start).toBe("2026-06-15");
    expect(at("2026-07-15").annual[0].start).toBe("2026-07-15");
    const january = at("2026-01-10");
    expect(january.annual[0].year).toBe(2025);
    expect(january.months[36].start).toBe("2022-12-15");
    expect(january.calendarYear).toBe(2026);
  });
  it("agrees with the board with no configured policy", () => {
    const result = personalLeavePeriods(
      new Map([[2026, movements]]),
      "2026-12-16",
      employment,
    );
    expect(result.policyNumber).toBeNull();
    expect(result.annual[0]).toMatchObject(
      leavePeriod(movements, 2026, undefined, employment),
    );
    for (const m of result.months.slice(0, 12))
      expect(m).toMatchObject(
        leavePeriod(movements, 2026, m.month, employment),
      );
  });
  it("shows the original grants once with the policy expiry, retaining manual history", () => {
    const rule = {
      ...defaultLeavePolicy("a", "2023-12"),
      cycleMonth: 7,
      cycleEndMonth: 6,
      cycleEndYear: "next",
      carryExpiry: "cycle:1",
    };
    const config = {
      policies: [rule],
      monthlyStartDay: 1,
    } as LeavePolicyConfiguration;
    const credit = {
      date: "2026-07-01",
      amount: 1,
      field: "entitled",
      category: "seniority",
    };
    const posting = { ...credit, expires: null, note: null, kind: "policy" };
    const rows = personalLeaveHistory(
      [posting, { ...posting, kind: "manual" }],
      [
        {
          year: 2026,
          entries: {
            "opening:seniority": credit,
            "grant:2026-07:seniority": credit,
          },
        },
      ],
      "2026-12-16",
      config,
      { id: "qa", departmentIds: [] } as unknown as PolicyPerson,
    );
    expect(rows).toHaveLength(2);
    expect(rows).toContainEqual(
      expect.objectContaining({
        expires: "2027-07-31",
        note: "Cộng thâm niên đầu năm 2026",
      }),
    );
    expect(rows).toContainEqual(expect.objectContaining({ kind: "manual" }));
  });
  it.each([0, 0.25, 0.75])("AT-34/35 resolves manual annual expiry by grant date, keeping %s unrounded", amount => {
    const config = {
      policies: [{ ...defaultLeavePolicy("qa", "2023-12"), cycleMonth: 7,
        cycleEndMonth: 6, cycleEndYear: "next", carryExpiry: "cycle:1" }],
      monthlyStartDay: 1,
    } as LeavePolicyConfiguration;
    const entry = {date:"2026-12-17", amount, category:"annual", field:"adjusted", kind:"manual", note:"QA", expires:null};
    const person = {id:"qa", departmentIds:[]} as unknown as PolicyPerson;
    const history = personalLeaveHistory([entry, {...entry, date:"2027-01-01"}], [], "2026-12-17", config, person);
    expect(history).toEqual([{...entry, expires:"2027-07-31"}]);
    expect(entry.expires).toBeNull();
  });

  it("AT-35 sets the policy expiry on grants only (Trial 13165)", () => {
    const config = {
      policies: [{ ...defaultLeavePolicy("qa", "2023-12"), cycleMonth: 7,
        cycleEndMonth: 6, cycleEndYear: "next", carryExpiry: "cycle:1" }],
      monthlyStartDay: 1,
    } as LeavePolicyConfiguration;
    const rows = ["seniority", "carryover", "used", "advance"].map(category => ({
      date: "2026-12-17", amount: 0.25, category, field: "adjusted",
      kind: "manual", note: "QA", expires: null,
    }));
    const person = {id:"qa", departmentIds:[]} as unknown as PolicyPerson;
    expect(personalLeaveHistory(rows, [], "2026-12-17", config, person).map(r => r.expires))
      .toEqual(["2027-07-31", "2027-07-31", null, null]);
  });

  it("checks the employee scope before reading any employee or ledger", async () => {
    const findUnique = jest.fn();
    const service = new LeaveReportService(
      { employee: { findUnique } } as never,
      {
        resolve: async () => ({}),
        assertEmployeeInScope: async () => {
          throw Error("outside");
        },
      } as never,
      {} as never,
      {} as never,
    );
    await expect(service.detail({} as never, "person")).rejects.toThrow(
      "outside",
    );
    expect(findUnique).not.toHaveBeenCalled();
  });
});
