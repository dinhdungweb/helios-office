import { payrollAttendanceValues } from "./payroll-attendance-values";

it("splits approved OT minutes by the recorded day category without rounding hours early", () => {
  const keys = new Set(["WORKDAY_ON", "CAL_HOUR_OVERTIME_SHIFTDAY", "CAL_HOUR_OVERTIME_LEAVEDAY", "CAL_HOUR_OVERTIME_HOLIDAY"]);
  expect(payrollAttendanceValues([
    { status: "on_time", workedMinutes: 480, overtimeMinutes: 45 },
    { status: "day_off", workedMinutes: 60, overtimeMinutes: 90 },
    { status: "holiday", workedMinutes: 0, overtimeMinutes: 30 },
    { status: "on_time", holidayType: "compensatory_workday", workedMinutes: 480, overtimeMinutes: 15 }
  ], keys)).toEqual({ WORKDAY_ON: "3", CAL_HOUR_OVERTIME_SHIFTDAY: "1", CAL_HOUR_OVERTIME_LEAVEDAY: "1.5", CAL_HOUR_OVERTIME_HOLIDAY: "0.5" });
});

it("does not supply an invented value for a company-specific source", () => {
  expect(payrollAttendanceValues([], new Set(["CONG_PCXANG", "SALARY_TYPE_HQ"]))).toEqual({});
});
