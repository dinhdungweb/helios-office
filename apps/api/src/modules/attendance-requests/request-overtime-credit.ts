import type { Prisma, Request } from "@prisma/client";
import { zonedInstant } from "../attendance/engine/zoned-time";
import type { CompensatoryCredit } from "./overtime-compensation.service";

type CreditRange = {workWindows?:{start:number;end:number}[];date:string;fromTime:string;toTime:string;compensationMode?:"work"|"leave";attendanceCloseRequested?:boolean};
type CreditPayload = Partial<CreditRange> & {ranges?:CreditRange[];windows?:Array<{date:string;start:number;end:number}>;compensatory?:CompensatoryCredit};

export function hasRequiredOvertimePunches(payload: unknown): boolean {
  const value=payload as CreditPayload|null;
  return value?.attendanceCloseRequested === true || Boolean(value?.ranges?.some(range=>range.attendanceCloseRequested === true));
}

// Trial 549: the actual report retains 75 minutes, while the leave movement
// credits 1.3 hours. One tenth of an hour is six minutes. The attendance
// snapshot remains the unrounded input, including on subsequent recalculations.
export function overtimeLeaveMinutes(request: Pick<Request, "type" | "payload">, date: string, actual: number) {
  if (request.type !== "overtime") return actual;
  const payload = request.payload as CreditPayload;
  const rows = (payload.ranges ?? [payload]).filter(row =>
    row.date === date && (row.compensationMode ?? payload.compensationMode) !== "work");
  // Only apply the observed rule to an overnight, punch-required leave credit.
  // A shared daily total cannot safely isolate a mixed set of leave ranges.
  const overnight = rows.length > 0 && rows.every(row =>
    (row.attendanceCloseRequested ?? payload.attendanceCloseRequested) === true &&
    row.fromTime && row.toTime && row.toTime < row.fromTime);
  return overnight ? Math.round(actual / 6) * 6 : actual;
}

// Preserve the request's saved leave/work choice and break-free extension windows.
export function overtimeCreditWindows(request: Pick<Request,"id"|"type"|"payload">,timeZone:string) {
  const payload=request.payload as CreditPayload;
  const windows= request.type === "shift_extension" && payload.windows
    ? payload.windows.map(window=>({...window,required:payload.attendanceCloseRequested === true}))
    : (payload.ranges??(payload.date?[payload as CreditRange]:[])).filter(range=>(range.compensationMode??"leave") === "leave").flatMap(range=>{
      const minute=(time:string)=>{const [hour,minute]=time.split(":").map(Number);return hour*60+minute;};
      const start=minute(range.fromTime),end=minute(range.toTime);
      return (range.workWindows ?? [{ start, end: end <= start ? end + 1440 : end }]).map(part => ({
        date: range.date, ...part, required: range.attendanceCloseRequested ?? payload.attendanceCloseRequested ?? false
      }));
    });
  return windows.map(window=>({type:"overtime",paid:false,sourceRequestId:request.id,workDate:new Date(window.date),checkIn:new Date(zonedInstant(window.date,window.start,timeZone)),checkOut:new Date(zonedInstant(window.date,window.end,timeZone)),before:{attendanceCloseRequested:window.required}}));
}

// Shared by approval, cancellation and punch-driven recalculation. A cancelled request must
// never receive a fresh credit from a calculation that started before its cancellation.
export async function lockOvertimeCredit(tx: Prisma.TransactionClient,requestId:string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`overtime-credit:${requestId}`},0))`;
}

// The ledger stores hundredths of a day. Keep the exact minutes in the same
// transaction, even if a correction changes only their distribution across months.
export async function saveOvertimeMinutes(tx: Prisma.TransactionClient, requestId: string, minutesByDate: Record<string, number>) {
  const previous = await tx.requestOvertimeCreditSource.findUnique({ where: { requestId } });
  const before = previous?.minutesByDate as Record<string, number> | undefined;
  if (before && Object.keys(before).length === Object.keys(minutesByDate).length &&
      Object.entries(minutesByDate).every(([date, minutes]) => before[date] === minutes)) return;

  await tx.requestOvertimeCreditSource.upsert({
    where: { requestId }, create: { requestId, minutesByDate }, update: { minutesByDate }
  });
  await tx.auditLog.create({ data: {
    action: "request.overtime_credit.minutes", entityType: "Request", entityId: requestId,
    ...(before ? { beforeValue: before } : {}), afterValue: minutesByDate
  } });
}

export async function syncRequestOvertimeCredits(tx:Prisma.TransactionClient,requestId:string) {
  await lockOvertimeCredit(tx,requestId);
  const request=await tx.request.findUnique({where:{id:requestId}});
  if (!request || request.status !== "approved" || !hasRequiredOvertimePunches(request.payload)) return;
  const credit=(request.payload as CreditPayload).compensatory;
  if (!credit || !(credit.minutesPerDay>0)) return;
  const dates=[...new Set(overtimeCreditWindows(request,"UTC").map(window=>window.workDate.toISOString().slice(0,10)))];
  if (!dates.length) return;
  const days=await tx.attendanceDay.findMany({where:{employeeId:request.requesterId,workDate:{in:dates.map(date=>new Date(date))}},select:{workDate:true,policySnapshot:true}});
  const targets=new Map<number,number>();
  const minutesByDate: Record<string, number> = {};
  for (const date of dates) {
    const snapshot=days.find(day=>day.workDate.toISOString().slice(0,10) === date)?.policySnapshot as {requestCompensatoryCredits?:Array<{requestId:string;minutes:number}>}|undefined;
    const source=snapshot?.requestCompensatoryCredits?.find(source=>source.requestId === requestId);
    // A missing/locked historical source cannot be reconstructed from today's raw punches.
    if (!source || !Number.isFinite(source.minutes) || source.minutes<0) return;
    minutesByDate[date] = overtimeLeaveMinutes(request, date, source.minutes);
    const year=Number(date.slice(0,4));
    targets.set(year,(targets.get(year)??0)+minutesByDate[date]);
  }
  await saveOvertimeMinutes(tx, requestId, minutesByDate);
  const entries=await tx.leaveBalanceTransaction.findMany({where:{requestId,field:"adjusted",balance:{employeeId:request.requesterId,leaveTypeId:credit.leaveTypeId}},select:{amount:true,balance:{select:{year:true}}}});
  for (const year of new Set([...targets.keys(),...entries.map(entry=>entry.balance.year)])) {
    const own=entries.filter(entry=>entry.balance.year === year);
    const held=Math.round(own.reduce((sum,entry)=>sum+Number(entry.amount),0)*100)/100;
    const target=Math.floor((targets.get(year)??0)*(credit.ratio??1)*100/credit.minutesPerDay)/100;
    const amount=Math.round((target-held)*100)/100;
    if (!amount) continue;
    const balance=await tx.leaveBalance.upsert({where:{employeeId_leaveTypeId_year:{employeeId:request.requesterId,leaveTypeId:credit.leaveTypeId,year}},create:{employeeId:request.requesterId,leaveTypeId:credit.leaveTypeId,year},update:{}});
    await tx.leaveBalanceTransaction.create({data:{balanceId:balance.id,field:"adjusted",kind:"adjust",amount,requestId,sourceKey:`overtime-credit:${requestId}:sync:${year}:${own.length+1}`,reason:`Điều chỉnh nghỉ bù từ chốt thực tế · ${request.code}`}});
    await tx.leaveBalance.update({where:{id:balance.id},data:{adjusted:{increment:amount}}});
    await tx.auditLog.create({data:{action:"request.overtime_credit.recalculate",entityType:"Request",entityId:requestId,beforeValue:{year,units:held},afterValue:{year,units:target,minutes:targets.get(year)??0,minutesPerDay:credit.minutesPerDay}}});
  }
}
