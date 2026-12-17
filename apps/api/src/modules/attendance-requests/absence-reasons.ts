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
  const month=Number(date.slice(5,7));
  const [first,length]=period==="year"?[1,12]:period==="quarter"?[month-(month-1)%3,3]:[month,1];
  const from=`${date.slice(0,4)}-${String(first).padStart(2,"0")}-01`;
  const end=dbDate(from);
  end.setUTCMonth(end.getUTCMonth()+length);
  return [from,end.toISOString().slice(0,10)];
}

type Row={date:string;reasonId?:string;reasonVersion?:number};
export async function validateAbsenceReasons(tx:Tx,employeeId:string,rows:Row[],ignore?:string){
  if(!rows.some(row=>row.reasonId))return [];
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"absence-limit:"+employeeId},0))`;
  const choices=await absenceChoices(tx,employeeId);
  const usage = new Map<string, number>();
  for(const row of rows){
    if(!row.reasonId)continue;
    const choice=choices.find(item=>item.id===row.reasonId);
    if(!choice||row.reasonVersion!==undefined&&row.reasonVersion!==choice.version)
      throw new BadRequestException("Lý do vắng mặt đã thay đổi hoặc không còn áp dụng. Hãy chọn lại.");
    if(!choice.maximum)continue;
    const [from,until]=absencePeriod(row.date,choice.period);
    const key=choice.id+":"+from;
    // Trial 339 counts each interval, even on the same day in a single request.
    let count = usage.get(key);
    if (count === undefined) {
      const existing = await tx.request.findMany({
        where: {
          requesterId: employeeId, type: "absence", status: { in: ["pending", "approved"] },
          ...(ignore ? { id: { not: ignore } } : {}),
          fromDate: { lt: dbDate(until) }, toDate: { gte: dbDate(from) }
        },
        select: { payload: true }
      });
      count = 0;
      for (const item of existing) {
        const ranges = (item.payload as { ranges?: Row[] })?.ranges ?? [];
        for (const range of ranges) {
          if (range.reasonId === choice.id && range.date >= from && range.date < until) count++;
        }
      }
    }
    if (count >= choice.maximum) {
      const unit = choice.period === "week" ? "tuần" : choice.period === "year" ? "năm" : "tháng";
      throw new BadRequestException(`Vượt quá số lần vắng mặt (${choice.maximum} lần/${unit}) — ${choice.name}`);
    }
    usage.set(key, count + 1);
  }
  return choices;
}
