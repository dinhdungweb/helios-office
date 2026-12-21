import { monthlyWorkUnits, templateSummary } from "./attendance-template-summary";

const days = [null, {
  lateMinutes: 5, earlyMinutes: 1, nightMinutes: 120,
  otNormalDayMinutes: 45, otNormalNightMinutes: 15, otRestDayMinutes: 30,
  otRestNightMinutes: 0, otHolidayDayMinutes: 0, otHolidayNightMinutes: 30
}];
const totals = { missingDays: 1, workUnits: 1, totalUnits: 1.25, workedHours: 10, overtimeUnits: 0.25, overtimeHours: 2 };
const amounts = (cells: { value: number | null }[]) => cells.map(cell => cell.value);
describe("AT-26 and AT-27 company and shared board groups", () => {
  it("respects column settings, computed fines, explicit zero and blank errors", () => {
    const result = templateSummary(["lateDays", "earlyDays", "missingDays", "absentDays"], days, totals,
      { CAL_FINE_LATE: 0, CAL_WORKDAY_LATE: null },
      { "SHIFTS!CAL_FINE_LATE": 500, "DATES!CAL_FINE_SOON": 250, "SHIFTS!CAL_WORKDAY_NO_CHECKINOUT": 0.5 },
      null, undefined, []);
    expect(amounts(result.lateDays)).toEqual([5, 0, null]);
    expect(amounts(result.earlyDays)).toEqual([1, 250, 0]);
    expect(amounts(result.missingDays)).toEqual([1, 0, 0.5]);
    expect(amounts(result.absentDays)).toEqual([0, 0]);
    expect(result.totalUnits).toBeUndefined();
  });
  it("distinguishes approved leave by symbol, annual days and signed compensatory hours", () => {
    const result = templateSummary(["daysOff", "annualLeaveUnits", "compensatoryUnits"], days, totals, {}, {},
      { COMPENSATORY_BEGIN: 2.5, COMPENSATORY_USE: -0.75, COMPENSATORY_ADD: 1.25, COMPENSATORY_REST: 3 },
      { opening: 12, used: 0.5, granted: 0, expired: 0, closing: 11.5 }, [{ label: "P", value: 0.5 }]);
    expect(result.daysOff).toEqual([{ label: "P", value: 0.5 }]);
    expect(amounts(result.annualLeaveUnits)).toEqual([12, 0.5, 11.5]);
    expect(amounts(result.compensatoryUnits)).toEqual([2.5, -0.75, 1.25, 3]);
  });
  it("keeps six day/night buckets in Trial order and honors monthly overrides", () => {
    const result = templateSummary(["workUnits","overtimeHours","overtimeUnits","totalUnits"], days, totals,
      { CAL_WORKDAY_HOLIDAY: 0.5, CAL_WORKDAY_MISSION: 0.25, CAL_WORKHOUR_NIGHT: 1.75 }, {}, null, undefined, []);
    expect(amounts(result.workUnits)).toEqual([1, 0.5, 0.25]);
    expect(amounts(result.overtimeHours)).toEqual([0.75, 0.5, 0.5, 1, 2, 0.25, 0.75, 0.25, 0.5, 0, 0, 0.5]);
    expect(amounts(result.overtimeUnits)).toEqual([2, 0.25]);
    expect(amounts(result.totalUnits)).toEqual([1.75, 10, 1.25]);
  });
  it("AT-70 shows the monthly lines Trial offers, and the daily totals when a template has none", () => {
    const month = { WORKDAY_SHIFT: 8, WORKDAY_HOLIDAY: 7, CAL_WORKDAY_SHIFT: 1, CAL_WORKDAY_HOLIDAY: 0, CAL_WORKDAY_MISSION: 0.5 };
    expect(monthlyWorkUnits(month, "SHIFT")).toBe(8);
    const result = templateSummary(["workUnits"], days, { ...totals, workUnits: monthlyWorkUnits(month, "SHIFT") }, month, {}, null, undefined, []);
    expect(amounts(result.workUnits)).toEqual([8, 7, 0.5]);
    expect(monthlyWorkUnits({ CAL_WORKDAY_HOLIDAY: 2 }, "HOLIDAY")).toBe(2);
    expect(monthlyWorkUnits({ WORKDAY_HOLIDAY: null, CAL_WORKDAY_HOLIDAY: 2 }, "HOLIDAY")).toBeNull();
  });
});
