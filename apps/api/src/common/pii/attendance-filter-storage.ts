import {Prisma,type PrismaClient} from "@prisma/client";
import {isDeepStrictEqual} from "node:util";
import type {PiiCipherService} from "./pii-cipher.service";
import {readEmployeeFilterCriteria,sealEmployeeFilterCriteria,redactEmployeeFilterCriteria} from "../../modules/employee-fields/employee-filter-criteria";
import {usesEmployeeFieldFilters} from "../../modules/employee-fields/employee-field-filters";

// An idempotent data protection migration. CAS preserves concurrent business
// writes and updatedAt; frozen calculation results are never recalculated.
export async function protectAttendanceFilterStorage(prisma:Pick<PrismaClient,"$queryRaw"|"$executeRaw">,pii:PiiCipherService,apply:boolean){
 const report={checked:0,changed:0,concurrent:0};
 for(const target of ["templates","audits"] as const){
  let cursor:string|null=null;
  for(;;){
   const after=cursor===null?Prisma.empty:Prisma.sql`AND "id" > ${cursor}`;
   // A period has a composite key, so page it by templateId/month below.
   const entries:{id:string;value:Prisma.JsonValue}[]=target==="templates"?await prisma.$queryRaw(Prisma.sql`SELECT "id", "criteriaGroups" AS "value" FROM "AttendanceTemplate" WHERE "criteriaGroups" IS NOT NULL ${after} ORDER BY "id" LIMIT 250`):await prisma.$queryRaw(Prisma.sql`SELECT "id", jsonb_build_object('beforeValue',"beforeValue",'afterValue',"afterValue") AS "value" FROM "AuditLog" WHERE "entityType" = 'AttendanceTemplate' ${after} ORDER BY "id" LIMIT 250`);
   if(!entries.length)break;
   for(const {id,value} of entries){
    report.checked++;
    let next:Prisma.JsonValue=value;
    if(target==="templates"){
     // Authenticate existing envelopes even when they need no migration.
     readEmployeeFilterCriteria(value,pii);
     if(Array.isArray(value)&&usesEmployeeFieldFilters(value))next=sealEmployeeFilterCriteria(value,pii) as Prisma.JsonValue;
    }else if(value&&typeof value==="object"&&!Array.isArray(value)){
     next={beforeValue:redactEmployeeFilterCriteria(value.beforeValue),afterValue:redactEmployeeFilterCriteria(value.afterValue)} as Prisma.JsonValue;
    }
    // JSONB omits undefined properties and canonicalises object key order.
    next=JSON.parse(JSON.stringify(next)) as Prisma.JsonValue;
    if(isDeepStrictEqual(next,value))continue;
    if(!apply){report.changed++;continue;}
    const count=target==="templates"?await prisma.$executeRaw(Prisma.sql`UPDATE "AttendanceTemplate" SET "criteriaGroups" = ${JSON.stringify(next)}::jsonb WHERE "id" = ${id} AND "criteriaGroups" = ${JSON.stringify(value)}::jsonb`):await prisma.$executeRaw(Prisma.sql`UPDATE "AuditLog" SET "beforeValue" = ${JSON.stringify((next as Record<string,Prisma.JsonValue>).beforeValue)}::jsonb, "afterValue" = ${JSON.stringify((next as Record<string,Prisma.JsonValue>).afterValue)}::jsonb WHERE "id" = ${id} AND jsonb_build_object('beforeValue',"beforeValue",'afterValue',"afterValue") = ${JSON.stringify(value)}::jsonb`);
    report.changed+=count;report.concurrent+=Number(count===0);
   }
   cursor=entries[entries.length-1].id;
  }
 }
 let cursor:{templateId:string;month:string}|null=null;
 for(;;){
  const after=cursor?Prisma.sql`AND ("templateId", "month") > (${cursor.templateId}, ${cursor.month})`:Prisma.empty;
  const rows:{templateId:string;month:string;value:Prisma.JsonValue}[]=await prisma.$queryRaw(Prisma.sql`SELECT "templateId", "month", "snapshot" AS "value" FROM "AttendanceTemplatePeriod" WHERE "snapshot" IS NOT NULL ${after} ORDER BY "templateId", "month" LIMIT 250`);
  if(!rows.length)break;
  for(const row of rows){
   report.checked++;const snapshot=row.value;
   if(!snapshot||typeof snapshot!=="object"||Array.isArray(snapshot))continue;
   const template=snapshot.template;
   if(!template||typeof template!=="object"||Array.isArray(template)||!usesEmployeeFieldFilters(template.criteriaGroups))continue;
   const next={...snapshot,template:{...template,criteriaGroups:[]}};
   if(!apply){report.changed++;continue;}
   const count=await prisma.$executeRaw(Prisma.sql`UPDATE "AttendanceTemplatePeriod" SET "snapshot" = ${JSON.stringify(next)}::jsonb WHERE "templateId" = ${row.templateId} AND "month" = ${row.month} AND "snapshot" = ${JSON.stringify(snapshot)}::jsonb`);
   report.changed+=count;report.concurrent+=Number(count===0);
  }
  const last=rows[rows.length-1];cursor={templateId:last.templateId,month:last.month};
 }
 return report;
}
