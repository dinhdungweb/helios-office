import {templateCalendarTotals} from "./attendance-template-calendar";
import {datesBetween} from "../shifts/shift-resolver";
describe("Trial complete calendar weeks",()=>{
 it("excludes incomplete weeks at month edges",()=>{
  expect(templateCalendarTotals(datesBetween("2026-12-01","2026-12-31"))).toMatchObject({TOTAL_DAY:31,TOTAL_SUNDAY:4,TOTAL_SATURDAY:4,TOTAL_FULL_WEEK:3});
  expect(templateCalendarTotals(datesBetween("2026-11-01","2026-11-30"))).toMatchObject({TOTAL_FULL_WEEK:4});
 });
 it("uses all dates in a cross-month cycle and never counts a gap as a full week",()=>{
  const dates=datesBetween("2026-11-26","2026-12-25");
  expect(templateCalendarTotals(dates).TOTAL_FULL_WEEK).toBe(3);
  expect(templateCalendarTotals(dates.filter(date=>date!=="2026-12-08")).TOTAL_FULL_WEEK).toBe(2);
 });
 it.each([['2026-10-01','2026-10-31'],['2027-07-01','2027-07-31']])("matches Trial QA551 for %s",(from,to)=>{
  expect(templateCalendarTotals(datesBetween(from,to))).toMatchObject({TOTAL_SATURDAY_ODD:2,TOTAL_SATURDAY_EVEN:3,TOTAL_FULL_WEEK:3});
 });
 it("uses ISO week-year parity across December/January without restarting the selected cycle",()=>{
  expect(templateCalendarTotals(['2027-01-02','2027-01-09'])).toMatchObject({TOTAL_SATURDAY_ODD:2,TOTAL_SATURDAY_EVEN:0});
  expect(templateCalendarTotals(['2028-01-01'])).toMatchObject({TOTAL_SATURDAY_ODD:0,TOTAL_SATURDAY_EVEN:1});
  expect(templateCalendarTotals(datesBetween('2026-10-12','2026-10-31'))).toMatchObject({TOTAL_SATURDAY_ODD:1,TOTAL_SATURDAY_EVEN:2,TOTAL_FULL_WEEK:2});
 });
});
