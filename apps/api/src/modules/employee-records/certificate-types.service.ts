import {BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {PrismaService} from "../../common/prisma/prisma.service";
import {DataScopeService} from "../../common/data-scope/data-scope.service";
import {AuditService} from "../../common/audit/audit.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {EMPLOYEE_MANAGE_KEYS} from "../employees/employee-permissions";
import {randomUUID} from "node:crypto";
import {catalogHistoryWhere,catalogImportStatus,checkCatalogImport,readCatalogHistory,readCatalogImportHistory,type CatalogHistoryQuery,type CatalogImportBody} from "./personnel-catalog";

// HR-24: Trial Loại chứng chỉ → Import offers these fields; Tên loại chứng chỉ is required.
export const CERTIFICATE_IMPORT_FIELDS=["Tên loại chứng chỉ","Trạng thái"] as const;
const PREFIX="employee_certificate_type.",LABELS=[["name","Tên loại chứng chỉ"],["active","Trạng thái"]] as const;

@Injectable()
export class CertificateTypesService{
 constructor(private readonly prisma:PrismaService,private readonly scopes:DataScopeService,private readonly audit:AuditService){}
 private async canManage(user:AuthenticatedUser){return user.account?.adminRole==="system_admin"||Boolean(user.account?.id&&(await this.scopes.grantsFor(user.account.id,EMPLOYEE_MANAGE_KEYS)).some(grant=>grant.scope==="company"));}
 async list(user:AuthenticatedUser,includeInactive=false){
  const items=await this.prisma.employeeCertificateType.findMany({where:includeInactive?{}:{active:true},select:{id:true,name:true,active:true,version:true,createdById:true,createdAt:true},orderBy:includeInactive?[{createdAt:"asc"},{id:"asc"}]:[{name:"asc"},{id:"asc"}]});
  const creators=includeInactive?await this.prisma.userAccount.findMany({where:{id:{in:[...new Set(items.map(item=>item.createdById))]}},select:{id:true,displayName:true}}):[];
  return {items:items.map(({createdById,...item})=>({...item,creatorName:creators.find(creator=>creator.id===createdById)?.displayName??null})),canManage:await this.canManage(user)};
 }
 private name(raw:string){const value=raw.trim();if(!value||value.length>200)throw new BadRequestException("Nhập tên loại chứng chỉ từ 1 đến 200 ký tự.");return value;}
 async create(user:AuthenticatedUser,raw:string){
  if(!await this.canManage(user)||!user.account)throw new ForbiddenException("Cần quyền quản lý hồ sơ toàn công ty để thêm loại chứng chỉ.");
  const name=this.name(raw);
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(24242026)::text`;
   if(await tx.employeeCertificateType.findFirst({where:{name}}))throw new ConflictException("Tên loại chứng chỉ đã có.");
   const row=await tx.employeeCertificateType.create({data:{name,createdById:user.account!.id}});
   await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account!.employeeId??null,action:"employee_certificate_type.create",entityType:"EmployeeCertificateType",entityId:row.id,afterValue:{name:row.name,active:row.active}}});return row;
  });
 }
 async update(user:AuthenticatedUser,id:string,dto:{version:number;name?:string;active?:boolean}){
  if(!await this.canManage(user))throw new ForbiddenException("Cần quyền quản lý hồ sơ toàn công ty để sửa loại chứng chỉ.");
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(24242026)::text`;
   const before=await tx.employeeCertificateType.findUnique({where:{id}});if(!before)throw new NotFoundException("Không tìm thấy loại chứng chỉ.");
   if(before.version!==dto.version)throw new ConflictException("Danh mục đã thay đổi. Tải lại trước khi sửa.");
   const name=dto.name===undefined?before.name:this.name(dto.name);
   if(await tx.employeeCertificateType.findFirst({where:{name,id:{not:id}}}))throw new ConflictException("Tên loại chứng chỉ đã có.");
   const row=await tx.employeeCertificateType.update({where:{id,version:dto.version},data:{name,active:dto.active,version:{increment:1}}});
   const safe=(v:{name:string;active:boolean;version:number})=>({name:v.name,active:v.active,version:v.version});
   const action=before.active!==row.active&&before.name===row.name?"status":"update";
   await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account?.employeeId??null,action:PREFIX+action,entityType:"EmployeeCertificateType",entityId:id,beforeValue:safe(before),afterValue:safe(row)}});return row;
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 }

 private async writer(user:AuthenticatedUser){if(!user.account||!await this.canManage(user))throw new ForbiddenException("Cần quyền quản lý hồ sơ toàn công ty để cấu hình loại chứng chỉ.");}
 async createMany(user:AuthenticatedUser,raw:string[]){
  await this.writer(user);const names=raw.map(name=>this.name(name));
  if(!names.length||names.length>100||new Set(names).size!==names.length)throw new BadRequestException("Nhập từ 1 đến 100 loại chứng chỉ, không trùng tên.");
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(24242026)::text`;
   if(await tx.employeeCertificateType.findFirst({where:{name:{in:names}}}))throw new ConflictException("Tên loại chứng chỉ đã có.");
   const items=[];
   for(const name of names){
    const row=await tx.employeeCertificateType.create({data:{name,createdById:user.account!.id}});
    await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account!.employeeId??null,action:PREFIX+"create",entityType:"EmployeeCertificateType",entityId:row.id,afterValue:{name:row.name,active:row.active}}});items.push(row);
   }
   return {items};
  });
 }
 async remove(user:AuthenticatedUser,id:string,version:number){
  await this.writer(user);
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(24242026)::text`;
   await tx.$queryRaw`SELECT "id" FROM "EmployeeCertificateType" WHERE "id"=${id} FOR UPDATE`;
   const before=await tx.employeeCertificateType.findUnique({where:{id}});
   if(!before)throw new NotFoundException("Không tìm thấy loại chứng chỉ.");
   if(before.version!==version)throw new ConflictException("Danh mục đã thay đổi. Tải lại trước khi xóa.");
   if(await tx.employeeQualificationCertificateType.count({where:{typeId:id}}))throw new ConflictException("Loại chứng chỉ đang gắn với hồ sơ nhân sự. Đổi loại trong các hồ sơ trước khi xóa.");
   await tx.employeeCertificateType.delete({where:{id,version}});
   await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account!.employeeId??null,action:PREFIX+"delete",entityType:"EmployeeCertificateType",entityId:id,beforeValue:{name:before.name,active:before.active,version:before.version}}});
   return {id};
  });
 }
 async history(user:AuthenticatedUser,id:string,query:CatalogHistoryQuery){
  await this.writer(user);
  if(!await this.prisma.employeeCertificateType.findUnique({where:{id},select:{id:true}}))throw new NotFoundException("Không tìm thấy loại chứng chỉ.");
  return readCatalogHistory(this.prisma,catalogHistoryWhere("EmployeeCertificateType",PREFIX,id,query),PREFIX,LABELS,query.page);
 }
 async importTypes(user:AuthenticatedUser,body:CatalogImportBody){
  await this.writer(user);
  const cell=checkCatalogImport(body,CERTIFICATE_IMPORT_FIELDS,[0]),job=randomUUID(),started=new Date().toISOString();
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(24242026)::text`;
   const taken=new Set((await tx.employeeCertificateType.findMany({select:{name:true}})).map(row=>row.name));
   const results:{cells:string[];error?:string}[]=[];
   for(const row of body.rows){
    try{
     const name=this.name(cell(row,0)),active=catalogImportStatus(cell(row,1));
     if(taken.has(name))throw new ConflictException("Tên loại chứng chỉ đã có.");
     const created=await tx.employeeCertificateType.create({data:{name,active,createdById:user.account!.id}});taken.add(name);
     await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account!.employeeId??null,action:PREFIX+"create",entityType:"EmployeeCertificateType",entityId:created.id,afterValue:{name:created.name,active:created.active,importJob:job}}});
     results.push({cells:row.cells});
    }catch(error){results.push({cells:row.cells,error:error instanceof Error?error.message:"Dữ liệu không hợp lệ."});}
   }
   await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account!.employeeId??null,actorAccountId:user.account!.id,action:PREFIX+"import",entityType:"EmployeeCertificateTypeImport",entityId:job,afterValue:{started,fields:body.fields,columns:body.columns,rows:results}}});
   return {job,total:results.length,success:results.filter(row=>!row.error).length};
  });
 }
 async importHistory(user:AuthenticatedUser,job?:string){
  await this.writer(user);
  return readCatalogImportHistory(this.prisma,PREFIX+"import","EmployeeCertificateTypeImport",CERTIFICATE_IMPORT_FIELDS,job);
 }
}
