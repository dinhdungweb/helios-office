import { scheduledPayrollMonths } from "./payroll-template-schedule";

it("uses the Vietnam date across UTC midnight and clamps days 29–31 to the last day", () => {
  const schedule = { mode: "day" as const, day: 31, month: "previous" as const };
  expect(scheduledPayrollMonths(schedule, new Date("2027-02-27T17:00:00Z"), new Date("2027-02-01T00:00:00Z"))).toEqual(["2027-01"]);
  expect(scheduledPayrollMonths({ ...schedule, month: "current" }, new Date("2028-02-28T17:00:00Z"), new Date("2028-02-01T00:00:00Z"))).toEqual(["2028-02"]);
});
it("catches up a missed window but never backfills before its activation date", () => {
  const schedule = { mode: "day" as const, day: 5, month: "previous" as const };
  expect(scheduledPayrollMonths(schedule, new Date("2027-01-10T00:00:00Z"), new Date("2027-01-01T00:00:00Z"))).toEqual(["2026-12"]);
  expect(scheduledPayrollMonths(schedule, new Date("2027-01-10T00:00:00Z"), new Date("2027-01-06T00:00:00Z"))).toEqual([]);
});
it("handles last-day schedules and does nothing for legacy/disabled/invalid configurations", () => {
  expect(scheduledPayrollMonths({ mode: "last_day", month: "current" }, new Date("2026-12-31T00:00:00Z"), new Date("2026-12-01T00:00:00Z"))).toEqual(["2026-12"]);
  expect(scheduledPayrollMonths(undefined, new Date())).toEqual([]);
  expect(scheduledPayrollMonths({ mode: "none", month: "current" }, new Date())).toEqual([]);
  expect(scheduledPayrollMonths({ mode: "day", day: 0, month: "current" }, new Date())).toEqual([]);
});
