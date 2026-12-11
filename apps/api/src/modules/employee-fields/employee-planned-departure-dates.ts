import type {PrismaService} from "../../common/prisma/prisma.service";

// Trial exposes only a future first day away, not a past/current departure.
// Helios stores the final working day: its lifecycle starts departure at the
// following company midnight. Date-only UTC arithmetic avoids a DST/timezone
// shift; the caller supplies the same company day used by the other filters.
export async function employeePlannedDepartureDates(prisma:PrismaService,employeeIds:string[],today:string){
 if(!employeeIds.length)return [];
 const day=new Date(today+"T00:00:00.000Z");
 const rows=await prisma.employeeTermination.findMany({
  where:{employeeId:{in:employeeIds},cancelledAt:null,completedAt:null,lastWorkingDate:{gte:day}},
  select:{employeeId:true,lastWorkingDate:true},
  orderBy:[{lastWorkingDate:"asc"},{createdAt:"desc"},{id:"desc"}]
 });
 const seen=new Set<string>();
 return rows.filter(row=>{if(seen.has(row.employeeId))return false;seen.add(row.employeeId);return true;}).map(row=>{
  const date=new Date(row.lastWorkingDate);date.setUTCDate(date.getUTCDate()+1);
  return {employeeId:row.employeeId,date};
 });
}
