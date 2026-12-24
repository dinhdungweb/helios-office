import type {EmployeeStatus} from "@prisma/client";
export const EMPLOYMENT_STATUS_LABELS={
 WAITTING:"Chờ nhận việc",WORKING:"Đang làm việc",LEAVING:"Nghỉ thai sản",LEAVE_UNPAID:"Nghỉ không lương dài hạn",LEAVE_ARMY:"Nghỉ đi nghĩa vụ quân sự",LEAVE_STUDY:"Nghỉ đi học",LEAVE_SICK:"Nghỉ ốm đau",STOP_WORKING:"Nghỉ việc"
} as const;
export type EmployeeEmploymentStatus=keyof typeof EMPLOYMENT_STATUS_LABELS;
export function employmentStatusFromDb(status:string):EmployeeEmploymentStatus{
 if(!Object.hasOwn(EMPLOYMENT_STATUS_LABELS,status))throw new Error("Invalid employment status");
 return status as EmployeeEmploymentStatus;
}
export const TEMPORARY_EMPLOYMENT_STATUSES=new Set<EmployeeEmploymentStatus>(["LEAVING","LEAVE_UNPAID","LEAVE_ARMY","LEAVE_STUDY","LEAVE_SICK"]);
export type EmploymentTimelineEvent={id:string;status:EmployeeEmploymentStatus;startsOn:Date|string;endsOn?:Date|string|null;reasonId?:string|null;createdAt:Date|string;cancelledAt?:Date|string|null;virtual?:boolean};
export type EmploymentTimelinePerson={startDate:Date|string;status:EmployeeStatus;baseStatus?:EmployeeStatus;events:(Omit<EmploymentTimelineEvent,"status">&{status:string})[];terminations?:{id:string;lastWorkingDate:Date|string;createdAt:Date|string;cancelledAt?:Date|string|null}[]};
export const employmentDate=(value:Date|string)=>value instanceof Date?value.toISOString().slice(0,10):value.slice(0,10);
const nextDay=(date:string)=>new Date(Date.parse(date+"T00:00:00Z")+86400000).toISOString().slice(0,10);
// The lifecycle and employment timelines share one stable identity per departure.
export const terminationEventId = (id: string) => "termination:" + id;
export function legacyEmploymentStatus(status:EmployeeEmploymentStatus):EmployeeStatus{return status==="STOP_WORKING"?"resigned":status==="WAITTING"?"onboarding":"active";}

// Civil dates; temporary leave's final day is inclusive. Returning tomorrow
// does not count as a past return, and a later explicit change supersedes a
// previously scheduled automatic return. Account reopening is never inferred.
export function resolveEmploymentTimeline(person:EmploymentTimelinePerson,today:string){
 const events:EmploymentTimelineEvent[]=person.events.filter(row=>!row.cancelledAt).map(row=>({...row,status:employmentStatusFromDb(row.status),startsOn:employmentDate(row.startsOn),endsOn:row.endsOn?employmentDate(row.endsOn):null,virtual:false}));
 for(const row of person.terminations??[])if(!row.cancelledAt && !events.some(event=>event.id===terminationEventId(row.id)))events.push({id:terminationEventId(row.id),status:"STOP_WORKING",startsOn:nextDay(employmentDate(row.lastWorkingDate)),createdAt:row.createdAt,virtual:false});
 const explicit=[...events];
 for(const row of explicit){
  if(!TEMPORARY_EMPLOYMENT_STATUSES.has(row.status)||!row.endsOn)continue;
  const returns=nextDay(employmentDate(row.endsOn)),starts=employmentDate(row.startsOn);
  if(explicit.some(other=>other.id!==row.id&&employmentDate(other.startsOn)>starts&&employmentDate(other.startsOn)<=returns))continue;
  events.push({id:"return:"+row.id,status:"WORKING",startsOn:returns,createdAt:row.createdAt,virtual:true});
 }
 events.sort((a,b)=>employmentDate(a.startsOn).localeCompare(employmentDate(b.startsOn))||Number(Boolean(b.virtual))-Number(Boolean(a.virtual))||new Date(a.createdAt).getTime()-new Date(b.createdAt).getTime()||a.id.localeCompare(b.id));
 const base=person.baseStatus??person.status;
 const baseline:EmployeeEmploymentStatus=base==="resigned"?"STOP_WORKING":base==="onboarding"||employmentDate(person.startDate)>today?"WAITTING":"WORKING";
 let current:EmploymentTimelineEvent|null=null,returnedOn:string|null=null;
 let previous:EmployeeEmploymentStatus=baseline;
 for(const row of events){
  const day=employmentDate(row.startsOn);if(day>today)break;
  if(row.status==="WORKING"&&(previous==="STOP_WORKING"||TEMPORARY_EMPLOYMENT_STATUSES.has(previous)))returnedOn=day;
  current=row;previous=row.status;
 }
 const status=current?.status??baseline,temporary=TEMPORARY_EMPLOYMENT_STATUSES.has(status);
 // Trial stores the most recently declared reason even for a backdated or
 // future departure. A subsequent non-departure declaration clears it.
 const latestDeclaration=[...explicit].sort((a,b)=>new Date(b.createdAt).getTime()-new Date(a.createdAt).getTime()||b.id.localeCompare(a.id))[0];
 const latestReason=latestDeclaration?.status==="STOP_WORKING"?latestDeclaration.reasonId??null:null;
 const planned=events.find(row=>row.status==="STOP_WORKING"&&employmentDate(row.startsOn)>today);
 return {status,label:EMPLOYMENT_STATUS_LABELS[status],eventId:current?.id??null,startsOn:current?employmentDate(current.startsOn):null,leaveFrom:temporary&&current?employmentDate(current.startsOn):null,leaveTo:temporary&&current?.endsOn?employmentDate(current.endsOn):null,returnedOn,reasonId:latestReason,plannedDepartureOn:planned?employmentDate(planned.startsOn):null};
}
