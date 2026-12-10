import type {PrismaService} from "../../common/prisma/prisma.service";
import {addDays,localDate,zonedInstant} from "./engine/zoned-time";
import type {ExtraTemplateScope,TemplateExtraRows} from "./attendance-template-formulas";

type Values=Record<string,number|string|null>;
const object=(value:unknown):Record<string,unknown>=>value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
const str=(value:unknown)=>typeof value==="string"?value:null;
const num=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)?value:null;

// Only scoped, approved record dates or actual punch times. No free-text reason, money, GPS, IP,
// photo or biometric data is returned. One row per approved absence range/trip working day/punch.
export async function loadTemplateExtraSources(prisma:PrismaService,ids:string[],from:string,to:string,today:string,timezone:string,scopes:Set<string>){
  const end=to<today?to:today;
  const result=new Map<string,Map<string,TemplateExtraRows>>();
  if(!ids.length||from>end||!scopes.size)return result;
  const add=(employeeId:string,date:string,scope:ExtraTemplateScope,values:Values)=>{
    if(date<from||date>end)return;
    const byDate=result.get(employeeId)??new Map<string,TemplateExtraRows>();
    const existing=byDate.get(date)??{};
    (existing[scope]??=[]).push({DATE:date,ROW_COUNT:1,...values});
    byDate.set(date,existing);result.set(employeeId,byDate);
  };
  const requestsTypes=[...(scopes.has("MEETINGS")?["absence"]:[]),...(scopes.has("MISSIONS")?["business_trip"]:[]),...(scopes.has("CHECKINOUTS")?["checkin_out"]:[])];
  const [requests,logs]=await Promise.all([
    requestsTypes.length?prisma.request.findMany({where:{requesterId:{in:ids},type:{in:requestsTypes},status:"approved",fromDate:{lte:new Date(end)},toDate:{gte:new Date(scopes.has("CHECKINOUTS")?addDays(from,-1):from)}},select:{requesterId:true,type:true,code:true,payload:true}}):[],
    scopes.has("CHECKINOUTS")?prisma.attendanceRawLog.findMany({where:{employeeId:{in:ids},punchTime:{gte:new Date(zonedInstant(from,0,timezone)),lt:new Date(zonedInstant(addDays(end,1),0,timezone))}},select:{employeeId:true,punchTime:true,deviceId:true,source:true,direction:true},orderBy:{punchTime:"asc"}}):[]
  ]);
  for(const request of requests){
    const p=object(request.payload);
    if(request.type==="absence"&&Array.isArray(p.ranges))for(const raw of p.ranges){
      const r=object(raw),date=str(r.date),minutes=num(r.minutes);
      if(date)add(request.requesterId,date,"MEETINGS",{START:str(r.fromTime),END:str(r.toTime),APPROVED_MINUTE:minutes,APPROVED_HOUR:minutes===null?null:minutes/60,HAS_SALARY:p.kind==="company"?1:p.kind==="personal"?0:null});
    }
    if(request.type==="business_trip"&&Array.isArray(p.days))for(const raw of p.days){
      const day=object(raw),date=str(day.date);
      if(!date)continue;
      const range=Array.isArray(p.ranges)?p.ranges.map(object).find(r=>typeof r.fromDate==="string"&&typeof r.toDate==="string"&&r.fromDate<=date&&r.toDate>=date):undefined;
      add(request.requesterId,date,"MISSIONS",{MISSION_ID:request.code,TIME_START:str(day.fromTime),TIME_END:str(day.toTime),DATE_START:str(range?.fromDate),DATE_END:str(range?.toDate)});
    }
    if(request.type==="checkin_out"){
      const date=str(p.date);if(!date)continue;
      for(const [key,direction] of [["checkIn","in"],["checkOut","out"]] as const){
        const time=str(p[key]);if(time)add(request.requesterId,key==="checkOut"&&p.checkOutNextDay===true?addDays(date,1):date,"CHECKINOUTS",{TIME:time,TYPE:"explanation",DIRECTION:direction,MACHINE_CODE:null});
      }
    }
  }
  const formatter=new Intl.DateTimeFormat("en-GB",{timeZone:timezone,hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  for(const log of logs)add(log.employeeId,localDate(log.punchTime.getTime(),timezone),"CHECKINOUTS",{TIME:formatter.format(log.punchTime),TYPE:log.source,DIRECTION:log.direction,MACHINE_CODE:log.deviceId});
  return result;
}
