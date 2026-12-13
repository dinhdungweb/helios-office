import type { Prisma } from "@prisma/client";
import { cycleStart, policyFor, policyMonth } from "../leave/leave-policy-engine";
import type { LeavePolicyConfiguration } from "../leave/leave-policy.types";
import { parseLeavePolicyConfiguration } from "../leave/leave-policy-validation";
import type { loadTimesheetLeave } from "./timesheet-leave";

export const furloughKeys = [
  "FURLOUGH_OPEN", "FURLOUGH_USED", "FURLOUGH_CLOSED",
  "FURLOUGH_YEAR_OPEN", "FURLOUGH_YEAR_USED", "FURLOUGH_YEAR_CLOSED"
];
export async function furloughSettings(client: Prisma.TransactionClient) {
  const settings = await client.leavePolicySettings.findUnique({
    where: {id:"default"}, select:{monthlyStartDay:true, policies:true}
  });
  return settings ? parseLeavePolicyConfiguration(settings) : { monthlyStartDay:1, policies:[] };
}

type Ledger = Awaited<ReturnType<typeof loadTimesheetLeave>>;
export function furloughValues(ledger: Ledger, settings: LeavePolicyConfiguration,
  person: Parameters<typeof policyFor>[1], start:string, end:string):Record<string,number|null> {
  if (!ledger.hasPeriodBalance(person.id,end)) return Object.fromEntries(furloughKeys.map(key=>[key,null]));
  const rule=policyFor(settings,person,policyMonth(settings,end));
  const first=rule ? cycleStart(rule,end,settings) : end.slice(0,4)+"-01-01";
  const period=ledger.periodFor(person.id,start,end);
  const year=ledger.periodFor(person.id,first,end);
  return {
    FURLOUGH_OPEN:period.opening, FURLOUGH_USED:period.used, FURLOUGH_CLOSED:period.closing,
    FURLOUGH_YEAR_OPEN:Math.round((year.used+year.closing)*100)/100,
    FURLOUGH_YEAR_USED:year.used, FURLOUGH_YEAR_CLOSED:year.closing
  };
}

// Include manual adjustments and the dated allocation of request-backed usage.
// Neither the amounts nor policy data leave the revision check.
export async function furloughRevision(client:Prisma.TransactionClient, ids:string[], from:string, to:string) {
  const [settings,balances]=await Promise.all([
    client.leavePolicySettings.findUnique({where:{id:"default"},select:{revision:true,updatedAt:true}}),
    client.leaveBalance.findMany({
      where:{employeeId:{in:ids},year:{gte:Number(from.slice(0,4))-1,lte:Number(to.slice(0,4))},leaveType:{code:"annual",deductsBalance:true}},
      orderBy:{id:"asc"},select:{id:true,employeeId:true,year:true,updatedAt:true,transactions:{
        orderBy:{id:"asc"},select:{id:true,amount:true,field:true,kind:true,category:true,sourceKey:true,requestId:true,effectiveDate:true,createdAt:true}
      }}
    })
  ]);
  const requests=balances.flatMap(b=>b.transactions.flatMap(t=>t.requestId?[t.requestId]:[]));
  const revisions=requests.length?await client.request.findMany({
    where:{id:{in:requests},requesterId:{in:ids}},select:{id:true,updatedAt:true},orderBy:{id:"asc"}
  }):[];
  return {settings,balances,revisions};
}
