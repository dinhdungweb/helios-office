import { BadRequestException } from "@nestjs/common";
import type { AbsenceReason } from "@prisma/client";
import { addDays, isoWeekday } from "../attendance/engine/zoned-time";
import { dbDate, type Tx } from "./request-day";

type Target = {departmentId:string; positionId:string|null; userAccountId:string|null};
type Rule = Pick<AbsenceReason,"accountIds"|"positionIds"|"departmentIds">;
export function appliesToAbsence(person:Target, rule:Rule) {
  if(person.userAccountId && rule.accountIds.includes(person.userAccountId)) return true;
  if(!rule.departmentIds.length && !rule.positionIds.length) return !rule.accountIds.length;
  return (!rule.departmentIds.length || rule.departmentIds.includes(person.departmentId)) &&
    (!rule.positionIds.length || !!person.positionId && rule.positionIds.includes(person.positionId));
}

export async function absenceChoices(tx:Pick<Tx,"employee"|"absenceReason">,employeeId:string){
  const person=await tx.employee.findUnique({where:{id:employeeId},select:{departmentId:true,positionId:true,userAccountId:true}});
  if(!person)return [];
  const reasons=await tx.absenceReason.findMany({where:{active:true,archived:false},orderBy:{createdAt:"asc"}});
  return reasons.filter(reason=>appliesToAbsence(person,reason)).map(({id,name,paid,requiredPunches,maximum,period,version})=>
    ({id,name,paid,requiredPunches,maximum,period,version}));
}

export function absencePeriod(date:string, period:string) {
  if(period==="week"){
    const from=addDays(date,1-isoWeekday(date));
    return [from,addDays(from,7)];
  }
  const from=period==="year"?date.slice(0,4)+"-01-01":date.slice(0,7)+"-01";
  const end=dbDate(from);
  end.setUTCMonth(end.getUTCMonth()+(period==="year"?12:1));
  return [from,end.toISOString().slice(0,10)];
}

type Row={date:string;reasonId?:string;reasonVersion?:number};
export async function validateAbsenceReasons(tx:Tx,employeeId:string,rows:Row[],ignore?:string){
  if(!rows.some(row=>row.reasonId))return [];
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"absence-limit:"+employeeId},0))`;
  const choices=await absenceChoices(tx,employeeId);
  const checked=new Set<string>();
  for(const row of rows){
    if(!row.reasonId)continue;
    const choice=choices.find(item=>item.id===row.reasonId);
    if(!choice||row.reasonVersion!==undefined&&row.reasonVersion!==choice.version)
      throw new BadRequestException("Lý do vắng mặt đã thay đổi hoặc không còn áp dụng. Hãy chọn lại.");
    if(!choice.maximum)continue;
    const [from,until]=absencePeriod(row.date,choice.period);
    const key=choice.id+":"+from;
    if(checked.has(key))continue;
    checked.add(key);
    const existing=await tx.request.findMany({where:{
      requesterId:employeeId,type:"absence",status:{in:["pending","approved"]},
      ...(ignore?{id:{not:ignore}}:{}),fromDate:{lt:dbDate(until)},toDate:{gte:dbDate(from)}
    },select:{payload:true}});
    // Trial labels this limit "Số lượng đơn tối đa". One request counts once per period.
    const count=existing.filter(item=>(item.payload as {ranges?:Row[]})?.ranges?.some(
      range=>range.reasonId===choice.id&&range.date>=from&&range.date<until)).length;
    if(count>=choice.maximum)throw new BadRequestException("Đã vượt số lượng đơn tối đa cho lý do “"+choice.name+"”.");
  }
  return choices;
}
