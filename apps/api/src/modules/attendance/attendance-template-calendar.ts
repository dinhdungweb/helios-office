import {addDays} from "./engine/zoned-time";

// Trial: a full week contains every weekday. Calendar weeks run Monday–Sunday;
// a partial leading/trailing week in the selected attendance cycle is excluded.
export function templateCalendarTotals(dates: string[]) {
  const unique = new Set(dates);
  const weekdays = ["SUNDAY","MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY"];
  const fullWeeks = [...unique].filter(date => new Date(date).getUTCDay() === 1 && Array.from({length:7},(_,index)=>addDays(date,index)).every(day=>unique.has(day))).length;
  return {TOTAL_DAY:unique.size,...Object.fromEntries(weekdays.map((name,index)=>["TOTAL_"+name,[...unique].filter(date=>new Date(date).getUTCDay()===index).length])),TOTAL_FULL_WEEK:fullWeeks};
}
