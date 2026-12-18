import {BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException} from "@nestjs/common";
import {randomUUID} from "node:crypto";
import {Prisma} from "@prisma/client";
import {PrismaService} from "../../common/prisma/prisma.service";
import {DataScopeService} from "../../common/data-scope/data-scope.service";
import {AuditService} from "../../common/audit/audit.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {EMPLOYEE_MANAGE_KEYS} from "../employees/employee-permissions";
import {catalogHistoryWhere,catalogImportStatus,checkCatalogImport,readCatalogHistory,readCatalogImportHistory,type CatalogHistoryQuery,type CatalogImportBody} from "./personnel-catalog";

// HR-24: Trial Trình độ học vấn → Import offers these fields; Tên and Thứ tự are required.
export const EDUCATION_IMPORT_FIELDS=["Tên trình độ học vấn","Trạng thái","Thứ tự"] as const;
const PREFIX="employee_education_level.",ENTITY="EmployeeEducationLevel";
const LABELS=[["name","Tên trình độ học vấn"],["sortOrder","Thứ tự"],["active","Trạng thái"]] as const;
type Level={name:string;sortOrder:number;active:boolean;version:number};
const safe=(row:Level)=>({name:row.name,sortOrder:row.sortOrder,active:row.active,version:row.version});

export function educationLevelInput(name:string,sortOrder:unknown){
 const value=name.trim();
 if(!value||value.length>200)throw new BadRequestException("Nhập tên trình độ học vấn từ 1 đến 200 ký tự.");
 const order=typeof sortOrder==="string"?(/^\d{1,9}$/.test(sortOrder.trim())?Number(sortOrder.trim()):NaN):sortOrder;
 if(typeof order!=="number"||!Number.isInteger(order)||order<0||order>999999999)throw new BadRequestException("Thứ tự phải là số nguyên không âm.");
 return {name:value,sortOrder:order};
}

@Injectable()
export class EducationLevelsService{
 constructor(private readonly prisma:PrismaService,private readonly scopes:DataScopeService,private readonly audit:AuditService){}
 private async canManage(user:AuthenticatedUser){return user.account?.adminRole==="system_admin"||Boolean(user.account?.id&&(await this.scopes.grantsFor(user.account.id,EMPLOYEE_MANAGE_KEYS)).some(grant=>grant.scope==="company"));}
 private async writer(user:AuthenticatedUser){if(!user.account||!await this.canManage(user))throw new ForbiddenException("Cần quyền quản lý hồ sơ toàn công ty để cấu hình trình độ học vấn.");}
 private log(tx:Prisma.TransactionClient,user:AuthenticatedUser,action:string,id:string,before?:Level,after?:Level&{importJob?:string}){
  return tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account!.employeeId??null,action:PREFIX+action,entityType:ENTITY,entityId:id,...(before?{beforeValue:safe(before)}:{}),...(after?{afterValue:{...safe(after),...(after.importJob?{importJob:after.importJob}:{})}}:{})}});
 }
 // Everyone signed in reads active levels for the profile form; managers see all with audit columns.
 async list(user:AuthenticatedUser,includeInactive=false){
  const manage=await this.canManage(user);
  const rows=await this.prisma.employeeEducationLevel.findMany({where:includeInactive&&manage?{}:{active:true},orderBy:includeInactive&&manage?[{createdAt:"asc"},{id:"asc"}]:[{sortOrder:"asc"},{name:"asc"}]});
  const ids=[...new Set(rows.flatMap(row=>[row.createdById,row.updatedById]).filter((id):id is string=>Boolean(id)))];
  const accounts=manage&&ids.length?await this.prisma.userAccount.findMany({where:{id:{in:ids}},select:{id:true,displayName:true}}):[];
  const nameOf=(id:string|null)=>accounts.find(account=>account.id===id)?.displayName??null;
  return {items:rows.map(row=>manage?{id:row.id,name:row.name,active:row.active,sortOrder:row.sortOrder,system:row.system,version:row.version,creatorName:nameOf(row.createdById),createdAt:row.createdAt,updaterName:nameOf(row.updatedById),updatedAt:row.updatedById?row.updatedAt:null}:{id:row.id,name:row.name,sortOrder:row.sortOrder}),canManage:manage};
 }
 async create(user:AuthenticatedUser,items:{name:string;sortOrder:number}[]){
  await this.writer(user);const values=items.map(item=>educationLevelInput(item.name,item.sortOrder));
  if(!values.length||values.length>100||new Set(values.map(value=>value.name)).size!==values.length)throw new BadRequestException("Nhập từ 1 đến 100 trình độ, không trùng tên.");
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(24242027)::text`;
   if(await tx.employeeEducationLevel.findFirst({where:{name:{in:values.map(value=>value.name)}}}))throw new ConflictException("Tên trình độ học vấn đã có.");
   const result=[];
   for(const value of values){const row=await tx.employeeEducationLevel.create({data:{...value,createdById:user.account!.id}});await this.log(tx,user,"create",row.id,undefined,row);result.push(row);}
   return {items:result};
  });
 }
 async update(user:AuthenticatedUser,id:string,dto:{version:number;name?:string;sortOrder?:number;active?:boolean}){
  await this.writer(user);
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(24242027)::text`;
   const before=await tx.employeeEducationLevel.findUnique({where:{id}});if(!before)throw new NotFoundException("Không tìm thấy trình độ học vấn.");
   if(before.version!==dto.version)throw new ConflictException("Danh mục đã thay đổi. Tải lại trước khi sửa.");
   const value=educationLevelInput(dto.name??before.name,dto.sortOrder??before.sortOrder);
   if(await tx.employeeEducationLevel.findFirst({where:{name:value.name,id:{not:id}}}))throw new ConflictException("Tên trình độ học vấn đã có.");
   const row=await tx.employeeEducationLevel.update({where:{id,version:dto.version},data:{...value,active:dto.active,updatedById:user.account!.id,version:{increment:1}}});
   await this.log(tx,user,before.active!==row.active&&before.name===row.name&&before.sortOrder===row.sortOrder?"status":"update",id,before,row);
   return row;
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 }
 async remove(user:AuthenticatedUser,id:string,version:number){
  await this.writer(user);
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(24242027)::text`;
   const before=await tx.employeeEducationLevel.findUnique({where:{id}});
   if(!before)throw new NotFoundException("Không tìm thấy trình độ học vấn.");
   if(before.version!==version)throw new ConflictException("Danh mục đã thay đổi. Tải lại trước khi xóa.");
   // Profiles keep the level as text, so deleting the item leaves their records as written.
   await tx.employeeEducationLevel.delete({where:{id,version}});
   await this.log(tx,user,"delete",id,before);
   return {id};
  });
 }
 async history(user:AuthenticatedUser,id:string,query:CatalogHistoryQuery){
  await this.writer(user);
  if(!await this.prisma.employeeEducationLevel.findUnique({where:{id},select:{id:true}}))throw new NotFoundException("Không tìm thấy trình độ học vấn.");
  return readCatalogHistory(this.prisma,catalogHistoryWhere(ENTITY,PREFIX,id,query),PREFIX,LABELS,query.page);
 }
 async importLevels(user:AuthenticatedUser,body:CatalogImportBody){
  await this.writer(user);
  const cell=checkCatalogImport(body,EDUCATION_IMPORT_FIELDS,[0,2]),job=randomUUID(),started=new Date().toISOString();
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(24242027)::text`;
   const taken=new Set((await tx.employeeEducationLevel.findMany({select:{name:true}})).map(row=>row.name));
   const results:{cells:string[];error?:string}[]=[];
   for(const row of body.rows){
    try{
     const value=educationLevelInput(cell(row,0),cell(row,2)),active=catalogImportStatus(cell(row,1));
     if(taken.has(value.name))throw new ConflictException("Tên trình độ học vấn đã có.");
     const created=await tx.employeeEducationLevel.create({data:{...value,active,createdById:user.account!.id}});taken.add(created.name);
     await this.log(tx,user,"create",created.id,undefined,{...created,importJob:job});
     results.push({cells:row.cells});
    }catch(error){results.push({cells:row.cells,error:error instanceof Error?error.message:"Dữ liệu không hợp lệ."});}
   }
   await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account!.employeeId??null,actorAccountId:user.account!.id,action:PREFIX+"import",entityType:ENTITY+"Import",entityId:job,afterValue:{started,fields:body.fields,columns:body.columns,rows:results}}});
   return {job,total:results.length,success:results.filter(row=>!row.error).length};
  });
 }
 async importHistory(user:AuthenticatedUser,job?:string){
  await this.writer(user);
  return readCatalogImportHistory(this.prisma,PREFIX+"import",ENTITY+"Import",EDUCATION_IMPORT_FIELDS,job);
 }
}
