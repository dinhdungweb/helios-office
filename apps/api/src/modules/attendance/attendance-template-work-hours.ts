import {addDays,zonedInstant} from "./engine/zoned-time";

export type TemplateWorkSpan={start:string;end:string};
const keys=["WORKHOUR_DAY","WORKHOUR_TODAY_NIGHT","WORKHOUR_TODAY_LIGHT","WORKHOUR_NEXTDAY_NIGHT","WORKHOUR_NEXTDAY_LIGHT","WORKHOUR_OVER_NIGHT","WORKHOUR_OVER_LIGHT"] as const;

// Physical intervals captured by the engine, after breaks and attributed trips.
// Never reconstruct a night shift from its first/last punch: paired punches,
// unpaid absences and multiple work periods can leave gaps between those clocks.
export function templateWorkedCalendarHours(spans:unknown,date:string,timezone:string,mode:unknown){
 const unavailable=Object.fromEntries(keys.map(key=>[key,null])) as Record<typeof keys[number],number|null>;
 if(!Array.isArray(spans)||typeof mode!=="string"||!["none","split","split_full"].includes(mode))return unavailable;
 const parsed=spans.map(value=>{
  if(!value||typeof value!=="object"||typeof value.start!=="string"||typeof value.end!=="string")return null;
  const start=Date.parse(value.start),end=Date.parse(value.end);
  return Number.isFinite(start)&&Number.isFinite(end)&&end>start?{start,end}:null;
 });
 if(parsed.some(value=>value===null))return unavailable;
 const ordered=parsed.filter(value=>value!==null).sort((a,b)=>a.start-b.start);
 if(ordered.some((span,index)=>index>0&&span.start<ordered[index-1].end))return unavailable;
 const hours=(from:number,to:number)=>ordered.reduce((sum,span)=>sum+Math.max(0,Math.min(span.end,to)-Math.max(span.start,from)),0)/3_600_000;
 const dayHours=(day:string)=>{
  const start=zonedInstant(day,0,timezone),end=zonedInstant(addDays(day,1),0,timezone);
  const night=hours(start,zonedInstant(day,360,timezone))+hours(zonedInstant(day,1320,timezone),end);
  const total=hours(start,end);
  return {total,night,light:Math.max(0,total-night)};
 };
 const today=dayHours(date),next=dayHours(addDays(date,1));
 // Trial ends the current calendar day at 23:59:59 for WORKHOUR_DAY.
 // Its four explicit today/next-day sources are populated only by the
 // "tính đủ giờ ca" mode. They use the full midnight boundary instead.
 const sameDay=hours(zonedInstant(date,0,timezone),zonedInstant(addDays(date,1),0,timezone)-1000);
 const full=mode==="split_full";
 // Trial SHIFTS keeps OVER on the originating shift date; DATES receives
 // these hours on the next date. Both split modes populate OVER.
 return {WORKHOUR_DAY:sameDay+(full?next.total:0),WORKHOUR_TODAY_NIGHT:full?today.night:0,WORKHOUR_TODAY_LIGHT:full?today.light:0,WORKHOUR_NEXTDAY_NIGHT:full?next.night:0,WORKHOUR_NEXTDAY_LIGHT:full?next.light:0,WORKHOUR_OVER_NIGHT:mode==="none"?0:next.night,WORKHOUR_OVER_LIGHT:mode==="none"?0:next.light};
}
