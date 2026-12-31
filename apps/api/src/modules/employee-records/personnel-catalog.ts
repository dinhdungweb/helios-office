import {BadRequestException,NotFoundException} from "@nestjs/common";
import type {Prisma} from "@prisma/client";
import {COMPANY_TIME_ZONE} from "../approvals/engine/company-day";
import {zonedInstant} from "../attendance/engine/zoned-time";

// Shared by the personnel profile catalogs on Trial's Cài đặt hồ sơ (HR-24, HR-40): row history,
// Excel import status cells and the import history kept in AuditLog.
export const CATALOG_HISTORY_ACTIONS=["create","update","delete","status"] as const;
export type CatalogHistoryQuery={from?:string;to?:string;action?:typeof CATALOG_HISTORY_ACTIONS[number];page?:number};

export function catalogHistoryWhere(entityType:string,prefix:string,id:string,query:CatalogHistoryQuery):Prisma.AuditLogWhereInput{
 for(const day of [query.from,query.to])if(day!==undefined&&(!/^\d{4}-\d{2}-\d{2}$/.test(day)||day<"1900-01-01"||day>"2199-12-31"||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day))throw new BadRequestException("Ngày lọc lịch sử không hợp lệ.");
 if(query.from&&query.to&&query.from>query.to)throw new BadRequestException("Từ ngày phải trước hoặc bằng Đến ngày.");
 if(query.action&&!CATALOG_HISTORY_ACTIONS.includes(query.action))throw new BadRequestException("Tác vụ không hợp lệ.");
 return {entityType,entityId:id,action:{in:(query.action?[query.action]:CATALOG_HISTORY_ACTIONS).map(action=>prefix+action)},...(query.from||query.to?{createdAt:{...(query.from?{gte:new Date(zonedInstant(query.from,0,COMPANY_TIME_ZONE))}:{}),...(query.to?{lt:new Date(zonedInstant(query.to,1440,COMPANY_TIME_ZONE))}:{})}}:{})};
}

// Field labels only, never raw audit payloads or request/security metadata.
export function catalogChangedFields(before:Prisma.JsonValue|null,after:Prisma.JsonValue|null,labels:readonly (readonly [string,string])[]){
 if(!before||typeof before!=="object"||Array.isArray(before)||!after||typeof after!=="object"||Array.isArray(after))return [];
 return labels.filter(([key])=>before[key]!==after[key]).map(([,label])=>label);
}

type HistoryRow={id:string;action:string;createdAt:Date;beforeValue:Prisma.JsonValue|null;afterValue:Prisma.JsonValue|null;actorAccount:{displayName:string}|null;employee:{fullName:string}|null};
export async function readCatalogHistory(prisma:{auditLog:{findMany:(args:Prisma.AuditLogFindManyArgs)=>Promise<unknown>}},where:Prisma.AuditLogWhereInput,prefix:string,labels:readonly (readonly [string,string])[],page=1,differences?:(before:Prisma.JsonValue|null,after:Prisma.JsonValue|null)=>{label:string;before:string;after:string;changed:boolean}[]){
 if(!Number.isInteger(page)||page<1||page>10000)throw new BadRequestException("Trang lịch sử không hợp lệ.");
 const rows=await prisma.auditLog.findMany({where,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*50,take:51,select:{id:true,action:true,createdAt:true,beforeValue:true,afterValue:true,actorAccount:{select:{displayName:true}},employee:{select:{fullName:true}}}}) as HistoryRow[];
 return {entries:rows.slice(0,50).map(row=>({id:row.id,action:row.action.slice(prefix.length),createdAt:row.createdAt,actor:row.actorAccount?.displayName??row.employee?.fullName??null,changedFields:catalogChangedFields(row.beforeValue,row.afterValue,labels),...(differences&&row.action===prefix+"update"?{details:differences(row.beforeValue,row.afterValue)}:{})})),nextPage:rows.length>50?page+1:null};
}

export function catalogImportStatus(text:string){
 const value=text.trim().toLowerCase();
 if(!value||value==="hoạt động"||value==="1")return true;
 if(value==="không hoạt động"||value==="ngừng hoạt động"||value==="0")return false;
 throw new BadRequestException("Trạng thái chỉ nhận Hoạt động hoặc Không hoạt động.");
}

export type CatalogImportBody={fields:number[];columns:string[];rows:{cells:string[]}[]};
// Same checks as Trial's Import: required fields mapped once each, 1–100 rows, one cell per field.
export function checkCatalogImport(body:CatalogImportBody,labels:readonly string[],required:readonly number[]){
 const {fields,columns,rows}=body;
 if(!required.every(field=>fields.includes(field))||new Set(fields).size!==fields.length||fields.some(field=>!labels[field]))throw new BadRequestException(`Chọn ${required.map(field=>labels[field]).join(" và ")}, không chọn trùng trường.`);
 if(columns.length!==fields.length||!rows.length||rows.length>100||rows.some(row=>row.cells.length!==fields.length))throw new BadRequestException("Mỗi lần nhập từ 1 đến 100 dòng, đủ cột cho từng trường.");
 return (row:{cells:string[]},field:number)=>{const index=fields.indexOf(field);return index<0?"":row.cells[index]?.trim()??"";};
}

type ImportEntry={entityId:string;createdAt:Date;afterValue:Prisma.JsonValue|null;actorAccount:{displayName:string}|null};
export async function readCatalogImportHistory(prisma:{auditLog:{findMany:(args:Prisma.AuditLogFindManyArgs)=>Promise<unknown>}},action:string,entityType:string,labels:readonly string[],job?:string){
 const entries=await prisma.auditLog.findMany({where:{action,entityType,...(job?{entityId:job}:{})},orderBy:{createdAt:"desc"},take:job?1:100,select:{entityId:true,createdAt:true,afterValue:true,actorAccount:{select:{displayName:true}}}}) as ImportEntry[];
 if(job&&!entries.length)throw new NotFoundException("Không tìm thấy lần import.");
 return {labels,batches:entries.map(entry=>{
  const data=entry.afterValue as {started:string;fields:number[];columns:string[];rows:{cells:string[];error?:string}[]};
  return {job:entry.entityId,actor:entry.actorAccount?.displayName??null,started:data.started,finished:entry.createdAt,total:data.rows.length,success:data.rows.filter(row=>!row.error).length,fields:data.fields,columns:data.columns,...(job?{rows:data.rows}:{})};
 })};
}
