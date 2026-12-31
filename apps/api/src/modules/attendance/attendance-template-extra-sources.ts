import {gpsKey} from "./attendance-template-detail";
import {locationKeys} from "./attendance-location-code";
import {ABSENCE_KIND_LABEL} from "../attendance-requests/absence-kinds";
import type {PrismaService} from "../../common/prisma/prisma.service";
import {addDays,localDate,zonedInstant} from "./engine/zoned-time";
import type {ExtraTemplateScope,TemplateExtraRows} from "./attendance-template-formulas";
import {templateAbsenceHours, templateAbsenceStart, type TemplateRequestWindows} from "./attendance-template-request-hours";
import {overnightMissionPart, templateMissionBookedHours, unscheduledTripHours, type TemplateMissionCredits} from "./attendance-template-mission-hours";

type Values=Record<string,number|string|null>;
const object=(value:unknown):Record<string,unknown>=>value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
const str=(value:unknown)=>typeof value==="string"?value:null;
const num=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)?value:null;

// Both built-in approved reasons on Trial have a counted zero, independently
// of payment. A recorded penalty flag takes precedence, never the reason text.
function templateAbsencePenalty(payload:Record<string,unknown>,range:Record<string,unknown>){
 const value=range.hasPenalty===undefined?payload.hasPenalty:range.hasPenalty;
 const kind=range.kind??payload.kind;
 if(value===true||value===1)return 1;
 if(value===false||value===0)return 0;
 return value===undefined&&(kind==="personal"||kind==="company")?0:null;
}

// Location names are opt-in. Never select coordinates, raw payloads, IP or photos.
export type MissionOptions = {
  gps?: readonly string[];
  fields: ReadonlySet<string>;
  employment: ReadonlyMap<string,{start:string;end:string|null}>;
  markers: Set<string>;
};
export async function loadTemplateExtraSources(prisma:PrismaService,ids:string[],from:string,to:string,today:string,timezone:string,scopes:Set<string>,windows?:TemplateRequestWindows,missionCredits?:TemplateMissionCredits,missions?:MissionOptions){
  const end=to<today?to:today;
  const result=new Map<string,Map<string,TemplateExtraRows>>();
  if(!ids.length||from>end||!scopes.size)return result;
  const recordsFor=(employeeId:string,date:string):TemplateExtraRows=>{
    const byDate=result.get(employeeId)??new Map<string,TemplateExtraRows>();
    const existing=byDate.get(date)??{};
    byDate.set(date,existing);result.set(employeeId,byDate);
    return existing;
  };
  const add=(employeeId:string,date:string,scope:ExtraTemplateScope,values:Values)=>{
    if(date<from||date>end)return;
    const existing=recordsFor(employeeId,date);
    (existing[scope]??=[]).push({DATE:date,ROW_COUNT:1,...values});
  };
  const corrections=scopes.has("CORRECTIONS")||scopes.has("CHECKINOUTS");
  const requestsTypes=[...(scopes.has("MEETINGS")?["absence"]:[]),...(scopes.has("MISSIONS")?["business_trip"]:[]),...(corrections?["checkin_out"]:[])];
  // Group carry dates once per report. Scanning every employee-day for each
  // approved trip is expensive when only the built-in total needs the data.
  const datesByTrip = new Map<string,string[]>();
  if (scopes.has("MISSIONS")) for (const [key,credits] of missionCredits??[]) {
    if (!credits) continue;
    for (const id of credits.keys()) {
      const dates=datesByTrip.get(id)??[];
      dates.push(key);
      datesByTrip.set(id,dates);
    }
  }
  const missionIds=[...datesByTrip.keys()];
  const [requests,logs,places]=await Promise.all([
    requestsTypes.length?prisma.request.findMany({where:{requesterId:{in:ids},type:{in:requestsTypes},status:"approved",OR:[{fromDate:{lte:new Date(end)},toDate:{gte:new Date(scopes.has("CHECKINOUTS")?addDays(from,-1):from)}},...(missionIds.length?[{type:"business_trip",id:{in:missionIds}}]:[])]},select:{id:true,requesterId:true,type:true,code:true,payload:true}}):[],
    scopes.has("CHECKINOUTS")?prisma.attendanceRawLog.findMany({where:{employeeId:{in:ids},punchTime:{gte:new Date(zonedInstant(from,0,timezone)),lt:new Date(zonedInstant(addDays(end,1),0,timezone))}},select:{employeeId:true,punchTime:true,deviceId:true,source:true,direction:true,...(missions?.gps?.length?{locationId:true}:{}),...(missions?.fields.has("CHECKINOUTS!ADDRESS")?{locationName:true}:{})},orderBy:{punchTime:"asc"}}):[],
    scopes.has("CHECKINOUTS")&&missions?.gps?.length?prisma.attendanceLocation.findMany({select:{id:true,code:true,number:true}}):[]
  ]);
  const placeNames=new Map(places.map(place=>[place.id,locationKeys(place)]));
  // A removed place is still known by the id kept on the punch.
  const requestedPlace=(id:string)=>(placeNames.get(id)??[gpsKey(id)]).filter(key=>missions?.gps?.includes(key)).join(" ");
  for(const request of requests){
    const p=object(request.payload);
    if(request.type==="absence"&&Array.isArray(p.ranges))for(const raw of p.ranges){
      const r=object(raw),date=str(r.date),minutes=num(r.minutes);
      if(date){
        const registeredStart = str(r.fromTime), end = str(r.toTime);
        const hours = templateAbsenceHours(windows, request.requesterId, date, registeredStart, end, timezone);
        const start = registeredStart && hours != null && hours > 0
          ? templateAbsenceStart(windows, request.requesterId, date, registeredStart, timezone)
          : registeredStart;
        // REASON is the public catalog label. Ignore submitted kindLabel and private reason text.
        const kind=r.kind??p.kind;
        // The handler snapshots the validated public reason when saving, even if later archived.
        const reason = r.reasonId && typeof r.reasonName==="string" ? r.reasonName :
          kind === "company" || kind === "personal" ? ABSENCE_KIND_LABEL[kind] : null;
        add(request.requesterId,date,"MEETINGS",{REASON:reason,START:start,END:end,TIME_START:start?date+" "+start+":00":null,TIME_END:end?date+" "+end+":00":null,APPROVED_MINUTE:minutes,APPROVED_HOUR:minutes===null?null:minutes/60,OFF_HOUR:hours,HAS_PENALTY:templateAbsencePenalty(p,r),HAS_SALARY:kind==="company"?1:kind==="personal"?0:null});
      }
    }
    if(request.type==="business_trip"&&Array.isArray(p.days)){
     const bookedDays=new Map(p.days.map(object).flatMap(day=>typeof day.date==="string"?[[day.date,day] as const]:[]));
     const creditedDates=(datesByTrip.get(request.id)??[]).flatMap(key=>key.startsWith(request.requesterId+":")?[key.slice(request.requesterId.length+1)]:[]);
     const employment=missions?.employment.get(request.requesterId);
     const fields=missions?.fields;
     // One fee per request. Daily fees on verified overnight endpoints are separate.
     const firstDate=[...bookedDays.keys()].sort()[0];
     for(const date of new Set([...bookedDays.keys(),...creditedDates])){
      if(employment && (date<employment.start || (employment.end && date>employment.end)))continue;
      const day=bookedDays.get(date);
      const range=Array.isArray(p.ranges)?p.ranges.map(object).find(r=>typeof r.fromDate==="string"&&typeof r.toDate==="string"&&r.fromDate<=date&&r.toDate>=date):undefined;
      const credits=missionCredits?.get(request.requesterId+":"+date);
      const start=str(day?.fromTime), finish=str(day?.toTime);
      const schedule=windows?.get(request.requesterId+":"+date);
      const hours=!day ? 0 : schedule?.length===0
        ? unscheduledTripHours(start,finish)
        : templateMissionBookedHours(windows,request.requesterId,date,start,finish,timezone);
      const timed=day && schedule?.length===0 && start && finish && hours!=null && hours>0;
      if(day && date>=from && date<=end)missions?.markers.add(request.requesterId+":"+date);
      // LV-40 "Không tính công ngày không có phân ca".
      if(p.skipUnassigned===true && day?.templateOnly===true)continue;
      // Trial 565 shows 0CT but excludes this request from COUNT, HOURS,
      // the close flag and both fee sources. Never infer paid hours from it.
      // Trial 137: both template-only endpoints are markers, even though
      // each has just one clock value. Missing snapshots cannot prove a punch.
      if(p.attendanceCloseRequested===true && day?.templateOnly===true &&
         !credits?.get(request.id))continue;
      const overnight=day && p.attendanceCloseRequested===false && !credits?.has(request.id)
        ? overnightMissionPart(date,range,bookedDays,request.requesterId,windows) : null;
      add(request.requesterId,date,"MISSIONS",{
        ...(fields?.has("MISSIONS!ADDRESS")?{ADDRESS:str(p.destination)??""}:{}),
        ...(fields?.has("MISSIONS!MONEY")||fields?.has("DATES!MISSION_MONEY")
          ?{MONEY:date===firstDate?(num(p.estimatedCost)??0):0}:{}),
        // Trial 138 counts the full fee on each day but only once in
        // MISSIONS. Do not duplicate MONEY across salary or month cuts.
        ...(overnight && fields?.has("DATES!MISSION_MONEY")
          ?{TRIP_DAILY_FEE:num(p.estimatedCost)??0}:{}),
        ...(fields?.has("MISSIONS!REASONS_FOR_WORK")||fields?.has("DATES!MISSION_REASON")
          ?{REASONS_FOR_WORK:str(p.tripReason)??""}:{}),
        MISSION_ID:request.id,TIME_START:start,TIME_END:finish,
        DATE_START:str(range?.fromDate),DATE_END:str(range?.toDate),
        HOUR:hours,REAL_HOUR:credits?.get(request.id) ??
          (timed && p.attendanceCloseRequested===false ? hours : credits==null ? null : 0),
        IS_WORK_ABROAD:Number(p.travelType==="international"),
        TIMED_WITHOUT_SHIFT:Number(Boolean(timed)),
        ...overnight,
        BOOKED_TRIP:Number(Boolean(day)),MISSION_ATTENDANCE:Number(p.attendanceCloseRequested===true)
      });
     }
    }
    if(request.type==="checkin_out"){
      const date=str(p.date);if(!date)continue;
      const reason=["NO_FINGER","FAIL_MACHINE","MISSION"].find(code=>code===(p.reasonCode??p.reason))??"";
      for(const [key,direction] of [["checkIn","in"],["checkOut","out"]] as const){
        const time=str(p[key]);
        if(!time||!/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(time))continue;
        const punchDate=key==="checkOut"&&p.checkOutNextDay===true?addDays(date,1):date;
        if(date>=from&&date<=end&&reason){
          const [hour,minute,second=0]=time.split(":").map(Number);
          const day=recordsFor(request.requesterId,date);
          (day.corrections??=[]).push({edge:key,time:zonedInstant(punchDate,hour*60+minute,timezone)+second*1000,reason,shiftCode:str(p.shiftCode)});
        }
        if(scopes.has("CHECKINOUTS"))add(request.requesterId,punchDate,"CHECKINOUTS",{
          TIME:time,TYPE:"APP",DIRECTION:direction,MACHINE_CODE:null,REASON:reason,ADDRESS:"",
          ...(punchDate!==date?{WORK_DATE:date}:{})
        });
      }
    }
  }
  const formatter=new Intl.DateTimeFormat("en-GB",{timeZone:timezone,hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
  for(const log of logs)add(log.employeeId,localDate(log.punchTime.getTime(),timezone),"CHECKINOUTS",{TIME:formatter.format(log.punchTime),TYPE:log.source==="machine"?"MACHINE":log.source==="app"?"GPS":null,DIRECTION:log.direction,MACHINE_CODE:log.deviceId,REASON:"",
    ADDRESS:missions?.fields.has("CHECKINOUTS!ADDRESS")&&log.source==="app"?log.locationName??"":"",
    ...(log.source==="app"&&log.locationId&&requestedPlace(log.locationId)?{LOCATION_KEY:requestedPlace(log.locationId)}:{})});
  return result;
}
