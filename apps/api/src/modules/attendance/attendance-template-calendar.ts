import {addDays} from "./engine/zoned-time";

function isoWeek(date:string){
  const thursday=new Date(date);
  thursday.setUTCDate(thursday.getUTCDate()+4-(thursday.getUTCDay()||7));
  return Math.ceil(((thursday.getTime()-Date.UTC(thursday.getUTCFullYear(),0,1))/86400000+1)/7);
}

// Trial: a full week contains every weekday. Calendar weeks run Monday–Sunday;
// a partial leading/trailing week in the selected attendance cycle is excluded.
export function templateCalendarTotals(dates: string[]) {
  const unique = new Set(dates);
  const weekdays = ["SUNDAY","MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY"];
  const fullWeeks = [...unique].filter(date => new Date(date).getUTCDay() === 1 && Array.from({length:7},(_,index)=>addDays(date,index)).every(day=>unique.has(day))).length;
  const saturdays=[...unique].filter(date=>new Date(date).getUTCDay()===6);
  // Trial QA551: October 2026 and July 2027 both return odd=2/even=3.
  // Parity belongs to the ISO week-year, never to a Saturday's ordinal in a month.
  const odd=saturdays.filter(date=>isoWeek(date)%2===1).length;
  return {TOTAL_DAY:unique.size,...Object.fromEntries(weekdays.map((name,index)=>["TOTAL_"+name,[...unique].filter(date=>new Date(date).getUTCDay()===index).length])),TOTAL_SATURDAY_ODD:odd,TOTAL_SATURDAY_EVEN:saturdays.length-odd,TOTAL_FULL_WEEK:fullWeeks};
}
