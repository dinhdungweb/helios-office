import { dayPenalties } from "./attendance-day-penalties";

it("only returns configured day/shift penalties, keeping errors distinct from zero", () => {
  expect(dayPenalties({ "MONTH!CAL_FINE_LATE": 123, "SHIFTS!CAL_FINE_SOON": "" })).toEqual([]);
  expect(dayPenalties({
    "SHIFTS!CAL_FINE_LATE": "9000 | 3000",
    "DATES!CAL_FINE_SOON": 0, "SHIFTS!CAL_FINE_SOON": 100,
    "DATES!CAL_FINE_LEAVE_NOREASON": null, "SHIFTS!CAL_FINE_LEAVE_NOREASON": 300,
    "SHIFTS!CAL_FINE_NO_CHECKINOUT": 50000,
    "SHIFTS!CAL_WORKDAY_LATE": 0.25, "DATES!CAL_WORKDAY_NO_CHECKINOUT": 0.125
  })?.map(row => row.amount)).toEqual([12000, 0, null, 50000, 0.25, 0.125]);
});
