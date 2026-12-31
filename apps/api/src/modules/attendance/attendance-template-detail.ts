import {createHash} from "node:crypto";
import type {Prisma} from "@prisma/client";
import type {compileTemplateFormulas,TemplateValues} from "./attendance-template-formulas";
import {addDays,zonedInstant} from "./engine/zoned-time";
import type {TimesheetLeaveDay} from "./timesheet-leave";

type Rows=ReturnType<typeof compileTemplateFormulas>;
export function gpsKey(id:string){
  // UUIDs fit the 40-character formula grammar. Keep other identifiers case-sensitive.
  return "GPS_"+(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)
    ?id.replaceAll("-","_"):createHash("sha256").update(id).digest("hex").slice(0,32)).toUpperCase();
}
export const isGpsKey=(key:string)=>/^GPS_[A-Z0-9_]{1,36}$/.test(key);
// Names made from an id can never be a column of the user's own.
export const isGpsIdKey=(key:string)=>/^GPS_[0-9A-F_]{32,36}$/.test(key);

export function detailSources(rows:Rows){
  const refs=new Set(rows.flatMap(row=>[...row.ranges.map(r=>r.scope+"!"+r.key),
    ...Array.from(row.compiled.references,key=>row.scope+"!"+key)]));
  const own=new Set(rows.filter(row=>row.scope==="DATES").map(row=>row.key));
  const gps=[...refs].filter(key=>key.startsWith("DATES!")).map(key=>key.slice(6)).filter(key=>isGpsKey(key)&&!own.has(key));
  const outside=refs.has("OVERTIMES!OUTSIDE_MINUTE");
  const punches=gps.length>0||[...refs].some(key=>key.startsWith("CHECKINOUTS!")||
    ["DATES!CHECK_FIRST","DATES!CHECK_END","SHIFTS!CHECKINOUT_REASON","DATES!CHECKINOUT_REASON"].includes(key));
  return {gps,punches,outside,refs,
    carry:refs.has("DATES!HOUR_OVERTIME_NIGHT")||refs.has("DATES!HOUR_OVERTIME_LIGHT"),
    overtime:["REASON","NOTE","GPS_LOCATION"].some(key=>refs.has("OVERTIMES!"+key)),
    dependents:refs.has("MONTH!NUMBER_DEPENDENT"),
    leave:[...refs].some(key=>/^(DATES!(CHECK_LEAVE_|LEAVE_TIME)|SHIFTS!LEAVE_(DATA|WORKHOUR_NIGHT))/.test(key))
  };
}
type Sources=ReturnType<typeof detailSources>;
export function beforeHire(dates:string[],start:Date){
  const joined=start.toISOString().slice(0,10);
  return dates.filter(date=>date<joined&&new Date(date).getUTCDay()!==0).length;
}

const instant=(value:unknown,zone:string)=>{
  if(typeof value!=="string"||!/^\d{4}-\d\d-\d\d \d\d:\d\d(:\d\d)?$/.test(value))return NaN;
  return zonedInstant(value.slice(0,10),Number(value.slice(11,13))*60+Number(value.slice(14,16)),zone)+Number(value.slice(17)||0)*1000;
};
const overlap=(a:number,b:number,c:number,d:number)=>Math.max(0,Math.min(b,d)-Math.max(a,c));

export function carriedOvertime(parts:TemplateValues[],date:string,zone:string){
  let light=0,night=0;
  if(parts.length){
    const start=zonedInstant(date,0,zone),end=zonedInstant(addDays(date,1),0,zone);
    for(const part of parts){
      const a=instant(part.TIME_START,zone),b=instant(part.TIME_END,zone);
      if(!Number.isFinite(a+b)||part.NIGHT==null)return {HOUR_OVERTIME_LIGHT:null,HOUR_OVERTIME_NIGHT:null};
      const hours=overlap(a,b,start,end)/3600000;
      if(part.NIGHT)night+=hours;else light+=hours;
    }
  }
  return {HOUR_OVERTIME_LIGHT:light,HOUR_OVERTIME_NIGHT:night};
}

export function clockDetails(logs:TemplateValues[],date:string,keys:string[]){
  const clocks=logs.flatMap(log=>typeof log.TIME==="string"?[date+" "+(log.TIME.length===5?log.TIME+":00":log.TIME)]:[]).sort();
  const counts:TemplateValues=Object.fromEntries(keys.map(key=>[key,0]));
  for(const {LOCATION_KEY:names} of logs)if(typeof names==="string")
    for(const key of new Set(names.split(" ")))if(Object.hasOwn(counts,key))counts[key]=Number(counts[key])+1;
  return {...counts,CHECK_FIRST:clocks[0]??"",CHECK_END:clocks.at(-1)??"",
    CHECKINOUT_REASON:[...new Set(logs.filter(row=>!row.WORK_DATE||row.WORK_DATE===date).map(row=>row.REASON).filter(Boolean))].join(",")};
}

export function leaveDetails(leave:TimesheetLeaveDay[],start:string,end:string,hoursPerUnit:number|null,zone:string){
  const clocks=leave.flatMap(day=>day.windows??[]);
  const first=clocks.map(w=>w.start).sort()[0],last=clocks.map(w=>w.end).sort().at(-1);
  const hours=(paid:boolean)=>{
    const units=leave.filter(row=>row.paid===paid).reduce((sum,row)=>sum+row.units,0);
    if(!units)return 0;
    if(hoursPerUnit!=null)return units*hoursPerUnit;
    const spans=leave.filter(row=>row.paid===paid).flatMap(row=>row.windows??[]);
    return spans.length?spans.reduce((sum,w)=>sum+Date.parse(w.end)-Date.parse(w.start),0)/3600000:null;
  };
  const paid=hours(true),unpaid=hours(false);
  const stamp=(s:string|undefined,fallback:string)=>{
    if(!s)return leave.length?fallback:"";
    const d=new Date(s);
    const time=new Intl.DateTimeFormat("en-GB",{timeZone:zone,hourCycle:"h23",hour:"2-digit",minute:"2-digit",second:"2-digit"}).format(d);
    const date=new Intl.DateTimeFormat("sv-SE",{timeZone:zone}).format(d);
    return date+" "+time;
  };
  return {CHECK_LEAVE_START:stamp(first,start),CHECK_LEAVE_END:stamp(last,end),LEAVE_TIME_ATT:paid,
    LEAVE_TIME_NOATT:unpaid,LEAVE_TIME:paid==null||unpaid==null?null:paid+unpaid};
}

type Range={start:number;end:number;reason:string;note:string;gps:string};
type Gap={start:number;end:number};
export function netPunchGaps(gaps:Gap[],exclusions:Gap[],endOfShift?:number,after=30){
  return gaps.flatMap(gap=>{
    const start=endOfShift!=null&&gap.start>=endOfShift&&gap.start-endOfShift<=Math.min(30,after)*60000?endOfShift:gap.start;
    let remaining=[{start,end:gap.end}];
    for(const cut of exclusions){
      remaining=remaining.flatMap(span=>cut.end<=span.start||cut.start>=span.end?[span]:[
        ...(cut.start>span.start?[{start:span.start,end:cut.start}]:[]),
        ...(cut.end<span.end?[{start:cut.end,end:span.end}]:[])
      ]);
    }
    return remaining;
  });
}
export function overtimeDetails(parts:TemplateValues[],date:string,zone:string,ranges:Range[],gaps:Gap[]|null){
  // A pair must belong to the same continuous stint, even when a 22:00
  // boundary splits that stint into two formula rows. Do not charge a normal
  // evening checkout paired with next morning's arrival as a night out.
  const periods=gaps?.length?parts.map(part=>({start:instant(part.TIME_START,zone),end:instant(part.TIME_END,zone)}))
    .filter(span=>span.end>span.start).sort((a,b)=>a.start-b.start):[];
  const runs:Gap[]=[];
  for(const period of periods){
    const previous=runs.at(-1);
    if(previous&&previous.end>=period.start)previous.end=Math.max(previous.end,period.end);
    else runs.push(period);
  }
  const valid=gaps?.filter(g=>runs.some(run=>g.start>=run.start&&g.end<=run.end));
  return parts.map((part,i)=>{
    const start=instant(part.TIME_START,zone),end=instant(part.TIME_END,zone);
    const matching=ranges.filter(r=>overlap(start,end,r.start,r.end)>0);
    const unique=(field:"note"|"reason"|"gps")=>[...new Set(matching.map(r=>r[field]).filter(Boolean))].join(", ");
    // A numeric identity per employee and paid interval, independent of pagination and salary cuts.
    const id=Number(date.replaceAll("-",""))*10000+i+1;
    const minutes=!valid?0:!Number.isFinite(start+end)?null:
      Math.round(valid.reduce((n,g)=>n+overlap(start,end,g.start,g.end),0)/60000);
    return {...part,OVERTIME_DETAIL_ID:id,OUTSIDE_MINUTE:minutes,REASON:unique("reason"),NOTE:unique("note"),GPS_LOCATION:unique("gps")};
  });
}

export async function loadDetails(db:Prisma.TransactionClient,ids:string[],from:string,to:string,zone:string,s:Sources,enableGaps:boolean){
  const ranges=new Map<string,Range[]>(),gaps=new Map<string,Gap[]>(),last=new Map<string,number>();
  const excluded=new Map<string,Gap[]>();
  const [requests,logs,relatives,adjustments]=await Promise.all([
    s.overtime&&ids.length&&from<=to?db.request.findMany({where:{requesterId:{in:ids},type:"overtime",status:"approved",fromDate:{lte:new Date(to)},toDate:{gte:new Date(from)}},select:{requesterId:true,payload:true},orderBy:{id:"asc"}}):[],
    s.outside&&enableGaps&&ids.length&&from<=to?db.attendanceRawLog.findMany({where:{employeeId:{in:ids},direction:{in:["in","out"]},
      punchTime:{gte:new Date(zonedInstant(from,0,zone)),lt:new Date(zonedInstant(addDays(to,2),0,zone))}},
      select:{employeeId:true,punchTime:true,direction:true},orderBy:[{punchTime:"asc"},{id:"asc"}]}):[],
    s.dependents&&ids.length?db.employeeRelative.findMany({where:{employeeId:{in:ids},isDependent:true},
      select:{employeeId:true,dependentFrom:true,dependentTo:true}}):[],
    s.outside&&enableGaps&&ids.length&&from<=to?db.attendanceAdjustment.findMany({
      where:{employeeId:{in:ids},type:{in:["absence","business_trip","leave"]},revokedAt:null,
        workDate:{gte:new Date(from),lte:new Date(addDays(to,1))}},
      select:{employeeId:true,workDate:true,checkIn:true,checkOut:true}
    }):[]
  ]);
  for(const adj of adjustments){
    const date=adj.workDate.toISOString().slice(0,10);
    const start=adj.checkIn?.getTime()??zonedInstant(date,0,zone);
    const end=adj.checkOut?.getTime()??zonedInstant(addDays(date,1),0,zone);
    if(end<=start)continue;
    const list=excluded.get(adj.employeeId)??[];
    list.push({start,end});excluded.set(adj.employeeId,list);
  }
  for(const req of requests){
    const payload=req.payload as {ranges?:Record<string,unknown>[]} | null;
    if(!Array.isArray(payload?.ranges))continue;
    for(const row of payload.ranges){
      if(!row||typeof row.date!=="string"||row.date<from||row.date>to)continue;
      const start=instant(row.date+" "+row.fromTime,zone),end=instant((row.overnight?addDays(row.date,1):row.date)+" "+row.toTime,zone);
      if(!Number.isFinite(start+end)||end<=start)continue;
      const field=(key:string,code:string)=>s.refs.has("OVERTIMES!"+code)&&typeof row[key]==="string"?row[key]:"";
      const key=req.requesterId+":"+row.date;
      const list=ranges.get(key)??[];
      list.push({start,end,reason:field("rowReason","REASON"),note:field("note","NOTE"),gps:field("attendanceLocation","GPS_LOCATION")});
      ranges.set(key,list);
    }
  }
  for(const log of logs){
    const id=log.employeeId,time=log.punchTime.getTime(),start=last.get(id);
    if(log.direction==="out")last.set(id,time);
    else if(log.direction==="in"&&start!==undefined){
      last.delete(id);
      // A normal checkout followed by next day's check-in isn't a gap in overtime.
      if(time<=start||time-start>16*3600000)continue;
      const list=gaps.get(id)??[];
      list.push({start,end:time});gaps.set(id,list);
    }
  }
  return {ranges,gaps,excluded,dependents:(id:string,at:string)=>relatives.filter(r=>r.employeeId===id&&
    (!r.dependentFrom||r.dependentFrom<=new Date(at))&&(!r.dependentTo||r.dependentTo>=new Date(at))).length||null};
}

// A partially paid day without a leave window has no reliable morning/night
// allocation. The enclosing shift and an explicit paid window are authoritative.
export function paidLeaveNight(leave:TimesheetLeaveDay[],date:string,zone:string,
  start:Date|null,end:Date|null,breakStart:number|null,breakEnd:number|null,units:number|null){
  const paid=leave.filter(row=>row.paid);
  if(!paid.length)return 0;
  if(!start||!end||end<=start)return null;
  const a=start.getTime(),b=end.getTime();
  const windows=paid.flatMap(row=>row.windows??[]).map(w=>({start:Date.parse(w.start),end:Date.parse(w.end)}));
  const full=units!=null&&units>0&&paid.reduce((n,r)=>n+r.units,0)>=units;
  const nights=[-1,0,1].map(offset=>({
    start:zonedInstant(addDays(date,offset),1320,zone),end:zonedInstant(addDays(date,offset+1),360,zone)
  })).filter(n=>overlap(a,b,n.start,n.end)>0);
  if(!nights.length)return 0;
  if(!windows.length&&!full)return null;
  const spans=windows.length?windows:[{start:a,end:b}];
  let ms=0;
  for(const night of nights){
    let cursor=Math.max(night.start,a);
    for(const span of spans.sort((x,y)=>x.start-y.start)){
      const lo=Math.max(cursor,span.start),hi=Math.min(night.end,b,span.end);
      if(hi<=lo)continue;
      ms+=hi-lo-(breakStart!=null&&breakEnd!=null?overlap(lo,hi,breakStart,breakEnd):0);
      cursor=hi;
    }
  }
  return ms/3600000;
}
