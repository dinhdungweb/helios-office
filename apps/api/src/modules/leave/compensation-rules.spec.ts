import {
  applyExpiry,
  canCloseCompensation,
  checkPlan,
  dueMonth,
  expiration,
  matchedRule,
  expiryOptions,
  type CompensationRule,
} from "./compensation-rules";
import { compensationTotals } from "./compensation-reports";
import { expandCalendar, dayMap, partialWindows } from "../shifts/holiday-calendar";
import type { Holiday } from "@prisma/client";
const rule: CompensationRule = {
  departmentIds: [],
  positionIds: [],
  levelIds: [],
  jobTitleIds: [],
  ratio: 1.5,
  expiry: "month",
  advance: true,
  maxHours: 2,
};
describe("LV-41 · quy đổi và chốt nghỉ bù", () => {
  it("prioritizes the most specific matching rule and checks every dimension", () => {
    const scoped = { ...rule, departmentIds: ["d"], positionIds: ["p"], jobTitleIds: ["j"], levelIds: ["l"] };
    const p = { id: "a", departmentId: "d", positionId: "p", jobTitleId: "j", jobTitle: { levelId: "l" } };
    expect(matchedRule([rule, scoped], p)).toBe(scoped);
    expect(matchedRule([scoped], { ...p, jobTitle: null })).toBeUndefined();
    expect(() =>
      checkPlan({
        rules: [rule, rule],
        enabled: true,
        minimum: "all",
        automatic: true,
        delay: 1,
        leaveTypeId: "b",
        minutesPerDay: 480,
      }),
    ).toThrow(/cùng đối tượng/);
  });
  it("clamps month anniversaries and expires after the last usable day", () => {
    expect(expiryOptions).toHaveLength(20);
    expect(expiration("2027-01-31", "after-1")).toBe("2027-02-28");
    expect(expiration("2027-01-31", "next-2")).toBe("2028-02-29");
    expect(expiration("2027-01-31", "year")).toBe("2027-12-31");
    expect(expiration("2027-01-31", "never")).toBeNull();
  });
  it("spends the earliest expiring lot and carries only the balance into January", () => {
    const rows = applyExpiry(
      [
        { date: "2026-12-02", field: "adjusted", minutes: 120, expiry: "never" },
        { date: "2026-12-05", field: "adjusted", minutes: 90 },
        { date: "2026-12-31", field: "used", minutes: 60 },
      ],
      rule,
      "2027-01-01",
      "2027-02-01",
    );
    expect(compensationTotals(rows, 2027, 1, "2027-02-01", rule)).toMatchObject({
      opening: 2.5,
      expired: 0.5,
      actual: 2,
      total: 4,
      advance: 2,
    });
  });
  it("reimburses an advance before expiring the remaining credit", () => {
    const rows = applyExpiry(
      [
        { date: "2026-03-01", field: "used", minutes: 90 },
        { date: "2026-03-02", field: "adjusted", minutes: 120 },
      ],
      rule,
      "2026-01-01",
      "2026-04-01",
    );
    expect(compensationTotals(rows, 2026, 4, "2026-04-01", rule)).toMatchObject({
      expired: 0.5,
      actual: 0,
      total: 2,
    });
  });
  it("checks close permissions and calendar deadlines", () => {
    expect(dueMonth("2026-12-31", 0)).toBe("2026-11");
    expect(dueMonth("2027-01-01", 0)).toBe("2026-12");
    expect(dueMonth("2027-01-04", 5)).toBe("2026-11");
    expect(dueMonth("2027-01-05", 5)).toBe("2026-12");
    expect(canCloseCompensation("company", "all")).toBe(true);
    expect(canCloseCompensation("department", "branch")).toBe(false);
    expect(canCloseCompensation("department_tree", "department")).toBe(true);
    expect(canCloseCompensation("self", "department")).toBe(false);
  });
  it("keeps leap dates, scoped overrides and timed days separate", () => {
    const date = new Date("2024-02-29");
    const row = {
      date,
      annual: true,
      id: "1",
      departmentIds: [],
      jobTitleIds: [],
      positionIds: [],
    } as unknown as Holiday;
    const rows = expandCalendar(
      [
        row,
        { ...row, id: "2", departmentIds: ["d"] },
        { ...row, id: "3", paid: true, startMinute: 480, endMinute: 540 },
      ],
      "2025-01-01",
      "2028-12-31",
    );
    expect(rows).toHaveLength(3);
    expect(dayMap(rows, { departmentId: "d" }).get("2028-02-29")?.id).toBe("2");
    expect(dayMap(rows, {}).get("2028-02-29")?.id).toBe("1");
    expect(partialWindows(rows, {}, "Asia/Ho_Chi_Minh")).toMatchObject([
      { start: new Date("2028-02-29T01:00:00Z"), end: new Date("2028-02-29T02:00:00Z"), counted: true },
    ]);
  });
});
