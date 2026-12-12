import type {PrismaService} from "../../common/prisma/prisma.service";

// Trial exposes only a future first day away, not a past/current departure.
// Helios stores the final working day: its lifecycle starts departure at the
// following company midnight. Date-only UTC arithmetic avoids a DST/timezone
// shift; the caller supplies the same company day used by the other filters.
export async function employeePlannedDepartureDates(prisma:PrismaService,employeeIds:string[],today:string){
 if(!employeeIds.length)return [];
 const day=new Date(today+"T00:00:00.000Z");
 const [rows,events]=await Promise.all([prisma.employeeTermination.findMany({
  where:{employeeId:{in:employeeIds},cancelledAt:null,completedAt:null,lastWorkingDate:{gte:day}},
  select:{employeeId:true,lastWorkingDate:true},
  orderBy:[{lastWorkingDate:"asc"},{createdAt:"desc"},{id:"desc"}]
 }),prisma.employeeEmploymentEvent.findMany({where:{employeeId:{in:employeeIds},cancelledAt:null,status:"STOP_WORKING",startsOn:{gt:day}},select:{employeeId:true,startsOn:true},orderBy:[{startsOn:"asc"},{createdAt:"desc"},{id:"desc"}]})]);
 const result=new Map<string,Date>();
 for(const row of rows){
  const date=new Date(row.lastWorkingDate);date.setUTCDate(date.getUTCDate()+1);
  const previous=result.get(row.employeeId);if(!previous||date<previous)result.set(row.employeeId,date);
 }
 for(const row of events){const previous=result.get(row.employeeId);if(!previous||row.startsOn<previous)result.set(row.employeeId,row.startsOn);}
 return [...result].map(([employeeId,date])=>({employeeId,date}));
}
