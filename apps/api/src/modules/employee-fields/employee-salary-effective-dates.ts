import {rosterSalaryWhere} from "./position-salary";
import type {PrismaService} from "../../common/prisma/prisma.service";

// Trial's salary-change predicate uses the effective date of the current
// profile, not the last edit timestamp or a future salary already entered.
export async function employeeSalaryEffectiveDates(prisma:PrismaService,employeeIds:string[],today:string,withSalary=false){
 if(!employeeIds.length)return [];
 const day=new Date(today+"T00:00:00.000Z");
 const query={
  where:{employeeId:{in:employeeIds},effectiveFrom:{lte:day},OR:[{effectiveTo:null},{effectiveTo:{gte:day}}]},
  orderBy:[{effectiveFrom:"desc" as const},{createdAt:"desc" as const},{id:"desc" as const}]
 };
 const dates={employeeId:true,effectiveFrom:true} as const;
 const rows:{employeeId:string;effectiveFrom:Date;lines?:{amount:string;component:{code:string}}[]}[]=withSalary
   ? await prisma.salaryProfile.findMany({...query,select:{...dates,
       lines:{where:{component:rosterSalaryWhere},select:{amount:true,component:{select:{code:true}}}}}})
   : await prisma.salaryProfile.findMany({...query,select:dates});
 const seen=new Set<string>();
 return rows.filter(row=>{if(seen.has(row.employeeId))return false;seen.add(row.employeeId);return true;});
}
