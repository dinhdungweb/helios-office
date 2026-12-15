import type {compileTemplateFormulas,TemplateValues} from "./attendance-template-formulas";
import {dailyOvertimeLimit} from "./attendance-template-report-settings";
import {templateOvertimeSpans,type TemplateOvertimeSpans} from "./attendance-template-overtime-spans";
import {limitKeywords,overtimeBands,overtimeKinds} from "./attendance-template-limit-keywords";
import {addDays} from "./engine/zoned-time";

const tracked = new Set(limitKeywords.filter(k=>k.key!=="SHIFT_CODE").map(k=>k.key));
export function readsOvertimeLimits(rows:ReturnType<typeof compileTemplateFormulas>){
  return rows.some(row=>row.ranges.some(ref=>tracked.has(ref.key))||
    Array.from(row.compiled.references).some(key=>tracked.has(key)));
}

export function overtimeHistoryFrom(from:string,template:{effectiveFrom:Date;calculationFrom?:string|null}){
  const january=from.slice(0,4)+"-01-01";
  const first=from===january?addDays(from,-1):january;
  return [first,template.effectiveFrom.toISOString().slice(0,10),template.calculationFrom?template.calculationFrom+"-01":""].sort().at(-1)!;
}

const buckets=["otNormalDayMinutes","otNormalNightMinutes","otRestDayMinutes","otRestNightMinutes","otHolidayDayMinutes","otHolidayNightMinutes"] as const;
type PaidDay = {overtimeMinutes:number;policySnapshot:unknown} & Partial<Record<typeof buckets[number],number>>;

// The running totals and OVERTIMES formula rows must use the same interval order.
export function paidParts(day:PaidDay,hoursPerUnit:number|null,calendar:TemplateValues,timezone:string):TemplateValues[]{
  const spans=(day.policySnapshot as {overtimeSpans?:TemplateOvertimeSpans}|null)?.overtimeSpans;
  const rows=templateOvertimeSpans(spans,day,hoursPerUnit,calendar,timezone);
  if(rows)return rows;
  const split=buckets.reduce((sum,key)=>sum+(day[key]??0),0)===day.overtimeMinutes;
  const minutes=split?buckets.map(key=>day[key]??0):[day.overtimeMinutes];
  return minutes.flatMap((value,index)=>value>0?[{
    ...calendar,WORKMINUTE:value,WORKHOUR:value/60,WORKDAY:hoursPerUnit?value/60/hoursPerUnit:null,
    OVERTIME_MINUTES:value,...(split?{NIGHT:index%2,HOLIDAY:Number(index>=4),LEAVEDAY:Number(index===2||index===3)}:{NIGHT:null})
  }]:[]);
}

type LimitInput={date:string;planned:number;parts:TemplateValues[]};
type Span={within:number;beyond:number;kind:string;band:string;start:string;end:string};
const monthCap=40*60;
export function overtimeLedger(inputs:LimitInput[],mode:string,annualHours:number|null,from:string,opening?:{cutoff:string;hours:number[]}){
  const initial=opening&&opening.cutoff<from&&opening.cutoff.slice(0,4)===from.slice(0,4)?opening:undefined;
  const balance=initial?.hours.map(hours=>hours*60)??[];
  const exempt=balance.slice(0,6).reduce((a,b)=>a+b,0);
  const excess=balance.slice(6).reduce((a,b)=>a+b,0);
  const yearCap=(annualHours??200)*60;
  const days=new Map<string,{parts:Span[];overDay:boolean;overMonth:boolean;overYear:boolean}>();
  let year="",month="",usedYear=0,usedMonth=0;
  for(const {date,planned,parts} of [...inputs].sort((a,b)=>a.date.localeCompare(b.date))){
    // Keep yesterday's actual shift metadata, but replace its year-to-date contribution.
    if(initial&&date<=initial.cutoff&&date<addDays(from,-1))continue;
    if(year!==date.slice(0,4)){year=date.slice(0,4);usedYear=initial&&year===from.slice(0,4)?exempt:0;}
    if(month!==date.slice(0,7)){month=date.slice(0,7);usedMonth=0;}
    const limit=dailyOvertimeLimit(mode==="default"?"standard":mode,planned||480)??240;
    let usedDay=0;
    const spans=parts.map(part=>{
      const minutes=Number(part.WORKMINUTE);
      // Trial 561: the fifth hour is in the total but leaves 196 of 200.
      const within=Math.max(0,Math.min(minutes,limit-usedDay,monthCap-usedMonth,yearCap-usedYear));
      usedDay+=minutes;
      if(!initial||date>initial.cutoff){usedMonth+=within;usedYear+=within;}
      const kind=part.NIGHT==null?"":part.HOLIDAY===1?"HOLIDAY":part.LEAVEDAY===1?"DAYOFF":"NORMAL";
      return {within,beyond:minutes-within,kind,band:part.NIGHT===1?"NIGHT":"LIGHT",
        start:String(part.START??"").slice(0,5),end:String(part.END??"").slice(0,5)};
    });
    days.set(date,{parts:spans,overDay:usedDay>limit,overMonth:spans.some(p=>p.beyond>0)&&usedMonth>=monthCap,
      overYear:spans.some(p=>p.beyond>0)&&usedYear>=yearCap});
  }
  function yesterday(date:string){
    const parts=days.get(addDays(date,-1))?.parts;
    return {OVERTIME_YESTERDAY:parts?.length?1:0,OVERTIME_YESTERDAY_TYPE:parts?.[0]?.kind??"",
      OVERTIME_YESTERDAY_TIME_START:parts?.[0]?.start??"",OVERTIME_YESTERDAY_TIME_END:parts?.at(-1)?.end??""};
  }
  function partValues(date:string,index:number){
    const span=days.get(date)?.parts[index];
    return {CAL_WORKHOUR_EXEMPT:(span?.within??0)/60,CAL_WORKHOUR_BEYOND:(span?.beyond??0)/60};
  }
  function period(start:string,end:string):TemplateValues{
    let within=0,beyond=0,before=0,overDay=false,overMonth=false,overYear=false;
    const totals:Record<string,number>={};
    for(const kind of overtimeKinds)for(const band of overtimeBands)for(const group of ["EXEMPT","BEYOND"])
      totals["OVERTIME_YEAR_"+group+"_"+kind+"_"+band]=0;
    if(initial&&end.slice(0,4)===initial.cutoff.slice(0,4)){
      within=exempt;beyond=excess;before=exempt+excess;
      balance.forEach((value,index)=>{
        const group=index<6?"EXEMPT":"BEYOND";
        totals["OVERTIME_YEAR_"+group+"_"+overtimeKinds[Math.floor(index%6/2)]+"_"+overtimeBands[index%2]]=value;
      });
    }
    let unknown=false;
    for(const [date,day] of days){
      if(date>end||initial&&date<=initial.cutoff)continue;
      if(date>=start){overDay||=day.overDay;overMonth||=day.overMonth;overYear||=day.overYear;}
      if(date.slice(0,4)!==end.slice(0,4))continue;
      for(const part of day.parts){
        within+=part.within;beyond+=part.beyond;
        if(date<from)before+=part.within+part.beyond;
        if(!part.kind){unknown=true;continue;}
        totals["OVERTIME_YEAR_EXEMPT_"+part.kind+"_"+part.band]+=part.within;
        totals["OVERTIME_YEAR_BEYOND_"+part.kind+"_"+part.band]+=part.beyond;
      }
    }
    const active=within+beyond>0;
    return {
      ...Object.fromEntries(Object.entries(totals).map(([key,value])=>[key,unknown?null:value/60])),
      OVERTIME_YEAR_HOUR_BEFORE:before/60,OVERTIME_YEAR_HOUR_TOTAL:(within+beyond)/60,
      OVERTIME_YEAR_HOUR_EXEMPT:within/60,OVERTIME_YEAR_HOUR_BEYOND:beyond/60,
      OVERTIME_YEAR_HOUR_REMAIN:active?(yearCap-within)/60:0,
      OVERTIME_OVER_DAY:Number(overDay),OVERTIME_OVER_MONTH:Number(overMonth),OVERTIME_OVER_YEAR:Number(overYear),
      OVERTIME_MAX_MONTH:active?monthCap/60:0,OVERTIME_MAX_YEAR:active?yearCap/60:0
    };
  }
  return {yesterday,partValues,period};
}
