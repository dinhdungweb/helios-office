import type {Prisma,EmployeeStatus} from "@prisma/client";
import type {PrismaService} from "../../common/prisma/prisma.service";
import {resolveEmploymentTimeline,type EmploymentTimelineEvent,type EmploymentTimelinePerson} from "./employee-employment-timeline";
export const EMPLOYMENT_FACT_RELATIONS={
 employmentState:{select:{baseStatus:true}},
 employmentEvents:{where:{cancelledAt:null},select:{id:true,status:true,startsOn:true,endsOn:true,reasonId:true,createdAt:true}},
 terminations:{where:{cancelledAt:null},select:{id:true,lastWorkingDate:true,createdAt:true}}
} satisfies Prisma.EmployeeSelect;
type EmploymentFactSource={startDate:Date;status:EmployeeStatus;employmentState?:{baseStatus:EmployeeStatus}|null;employmentEvents?:EmploymentTimelineEvent[];terminations?:EmploymentTimelinePerson["terminations"]};
export function employmentSnapshot(person:EmploymentFactSource,today:string){return resolveEmploymentTimeline({...person,events:person.employmentEvents??[],baseStatus:person.employmentState?.baseStatus},today);}
export function employmentFilterValues(person:EmploymentFactSource,today:string){
 const status=employmentSnapshot(person,today).status,legacy=status==="WORKING"?"active":status==="WAITTING"?"onboarding":status==="STOP_WORKING"?"resigned":null;
 return [...new Set([status,...(legacy?[legacy]:[]),...(person.status==="offboarding"?["offboarding"]:[])])];
}
// Internal reader: callers enforce HR/sensitive/template visibility; bounded
// candidate IDs prevent a personal calendar from reading another employee.
export async function employeeEmploymentFacts(prisma:PrismaService,ids:string[],today:string){
 if(!ids.length)return new Map<string,ReturnType<typeof employmentSnapshot>>();
 const rows=await prisma.employee.findMany({where:{id:{in:ids}},select:{id:true,status:true,startDate:true,...EMPLOYMENT_FACT_RELATIONS}});
 return new Map(rows.map(row=>[row.id,employmentSnapshot(row,today)]));
}
