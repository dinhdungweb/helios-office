import type {TemplateValues} from "./attendance-template-formulas";
import {addDays, localDate, zonedInstant} from "./engine/zoned-time";
import type { DayResult } from "./engine/attendance-engine";

export type TemplateOvertimeSpans = NonNullable<DayResult["overtimeSpans"]>;

export function hasTemplateOvertime(day: { overtimeMinutes: number; policySnapshot: unknown } | undefined) {
  if (!day) return false;
  if (day.overtimeMinutes > 0) return true;
  const spans = (day.policySnapshot as { overtimeSpans?: TemplateOvertimeSpans } | null)?.overtimeSpans;
  return Array.isArray(spans) && spans.some(span => span?.subminuteKind != null);
}
type Buckets = {overtimeMinutes:number;otNormalDayMinutes?:number;otNormalNightMinutes?:number;otRestDayMinutes?:number;otRestNightMinutes?:number;otHolidayDayMinutes?:number;otHolidayNightMinutes?:number};

// Preserve each disjoint clock window. Only publish timestamps if their sum
// and day/night shape agree with the stored calculation, including HR changes.
export function templateOvertimeSpans(spans:TemplateOvertimeSpans|null|undefined,day:Buckets,hoursPerUnit:number|null,calendar:TemplateValues,timezone:string,compensatory=false):TemplateValues[]|null {
  if(!spans)return null;
  const keys=["otNormalDayMinutes","otNormalNightMinutes","otRestDayMinutes","otRestNightMinutes","otHolidayDayMinutes","otHolidayNightMinutes"] as const;
  const kinds=compensatory?[calendar.HOLIDAY===1?2:calendar.LEAVEDAY===1?1:0]:[0,1,2].filter(kind=>(day[keys[kind*2]]??0)+(day[keys[kind*2+1]]??0)>0);
  // Zero minutes may mean HR cleared the day. Only new, explicitly
  // attributed request windows can supply fractional hours in that case.
  if (!compensatory && day.overtimeMinutes === 0) {
    const tag = spans[0]?.subminuteKind;
    const kind = tag === "normal" ? 0 : tag === "rest" ? 1 : tag === "holiday" ? 2 : -1;
    if (kind < 0 || kinds.length || spans.some(span => span.subminuteKind !== tag ||
        Date.parse(span.end) - Date.parse(span.start) >= 30_000)) return [];
    kinds.push(kind);
  }
  if(kinds.length!==1)return day.overtimeMinutes===0?[]:null;
  const kind=kinds[0],windows=spans.map(span=>({start:Date.parse(span.start),end:Date.parse(span.end)})).sort((a,b)=>a.start-b.start);
  if(windows.some((span,index)=>!Number.isFinite(span.start)||!Number.isFinite(span.end)||span.end<=span.start||span.end-span.start>48*3600000||index>0&&span.start<windows[index-1].end))return null;
  const clock=new Intl.DateTimeFormat("en-GB",{timeZone:timezone,hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  const timestamp=(instant:number)=>localDate(instant,timezone)+" "+clock.format(new Date(instant));
  const rows:TemplateValues[]=[];const totals=[0,0];
  for(const window of windows){
    const cuts=[window.start,window.end];
    const date=localDate(window.start,timezone);
    for(let offset=-1;offset<=3;offset++)for(const minute of [360,1320]){
      const instant=zonedInstant(addDays(date,offset),minute,timezone);
      if(instant>window.start&&instant<window.end)cuts.push(instant);
    }
    cuts.sort((a,b)=>a-b);
    for(let index=0;index+1<cuts.length;index++){
      const start=cuts[index],end=cuts[index+1],minutes=Math.round((end-start)/60000);
      if (!minutes && compensatory) continue;
      const hour=Number(clock.format(new Date(start)).slice(0,2)),night=Number(hour>=22||hour<6);
      // Reconcile integer buckets, but retain seconds for the template's own hour rounding.
      const hours = (end - start) / 3_600_000;
      totals[night]+=minutes;
      rows.push({...calendar,START:clock.format(new Date(start)),END:clock.format(new Date(end)),TIME_START:timestamp(start),TIME_END:timestamp(end),WORKMINUTE:compensatory?0:minutes,WORKHOUR:compensatory?0:hours,WORKDAY:compensatory?0:hoursPerUnit?hours/hoursPerUnit:null,WORKHOUR_NB:compensatory?minutes/60:0,OVERTIME_MINUTES:compensatory?0:minutes,NIGHT:night,HOLIDAY:Number(kind===2),LEAVEDAY:Number(kind===1)});
    }
  }
  if (totals[0] + totals[1] !== day.overtimeMinutes) return null;
  if (!compensatory && day.overtimeMinutes > 0 &&
      (totals[0] !== day[keys[kind*2]] || totals[1] !== day[keys[kind*2+1]])) return null;
  return rows;
}
