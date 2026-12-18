import {BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException} from "@nestjs/common";
import {randomUUID} from "node:crypto";
import {Prisma} from "@prisma/client";
import {PrismaService} from "../../common/prisma/prisma.service";
import {DataScopeService} from "../../common/data-scope/data-scope.service";
import {AuditService} from "../../common/audit/audit.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {EMPLOYEE_MANAGE_KEYS} from "../employees/employee-permissions";
import {minimumWageRegionChangedFields,minimumWageRegionHistoryWhere,type RegionHistoryQuery} from "./minimum-wage-region-history";

export function minimumWageRegionInput(name:string,amount:string){
 const title=name.trim();
 if(!title||title.length>200)throw new BadRequestException("Nhập tiêu đề vùng lương từ 1 đến 200 ký tự.");
 if(!/^\d{1,18}(?:\.\d{1,2})?$/.test(amount))throw new BadRequestException("Số tiền vùng lương phải không âm, tối đa 18 chữ số và 2 số thập phân.");
 return {name:title,amount:new Prisma.Decimal(amount)};
}
// HR-40: Trial Lương tối thiểu vùng → Import offers these fields; Tiêu đề and Số tiền are required.
export const REGION_IMPORT_FIELDS=["Tiêu đề","Số tiền","Trạng thái"] as const;
export function regionImportAmount(text:string){
 const value=text.replace(/[\s₫đ]|VND/gi,"");
 // 5,310,000 or 5.310.000 are thousands separators; 5310000.5 or 5310000,5 a decimal part.
 const plain=/^\d{1,3}([.,])\d{3}(\1\d{3})*$/.test(value)?value.replace(/[.,]/g,""):value.replace(",",".");
 if(!/^\d{1,18}(?:\.\d{1,2})?$/.test(plain))throw new BadRequestException("Số tiền không hợp lệ.");
 return plain;
}
export function regionImportStatus(text:string){
 const value=text.trim().toLowerCase();
 if(!value||value==="hoạt động"||value==="1")return true;
 if(value==="không hoạt động"||value==="ngừng hoạt động"||value==="0")return false;
 throw new BadRequestException("Trạng thái chỉ nhận Hoạt động hoặc Không hoạt động.");
}
@Injectable()
export class MinimumWageRegionsService{
 constructor(private readonly prisma:PrismaService,private readonly scopes:DataScopeService,private readonly audit:AuditService){}
 private async canManage(user:AuthenticatedUser){return user.account?.adminRole==="system_admin"||Boolean(user.account?.id&&(await this.scopes.grantsFor(user.account.id,EMPLOYEE_MANAGE_KEYS)).some(grant=>grant.scope==="company"));}
 private async writer(user:AuthenticatedUser){if(!user.account||!await this.canManage(user))throw new ForbiddenException("Cần quyền quản lý hồ sơ toàn công ty để cấu hình vùng lương.");}
 async list(user:AuthenticatedUser){
  const rows=await this.prisma.employeeMinimumWageRegion.findMany({orderBy:[{createdAt:"asc"},{id:"asc"}]});
  const creators=await this.prisma.userAccount.findMany({where:{id:{in:[...new Set(rows.map(row=>row.createdById))]}},select:{id:true,displayName:true}});
  return {items:rows.map(row=>({...row,amount:row.amount.toString(),creatorName:creators.find(creator=>creator.id===row.createdById)?.displayName??null})),canManage:await this.canManage(user)};
 }
 async history(user:AuthenticatedUser,id:string,query:RegionHistoryQuery){
  await this.writer(user);
  if(!await this.prisma.employeeMinimumWageRegion.findUnique({where:{id},select:{id:true}}))throw new NotFoundException("Không tìm thấy vùng lương.");
  const page=query.page??1;
  if(!Number.isInteger(page)||page<1||page>10000)throw new BadRequestException("Trang lịch sử không hợp lệ.");
  const rows=await this.prisma.auditLog.findMany({where:minimumWageRegionHistoryWhere(id,query),orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*50,take:51,select:{id:true,action:true,createdAt:true,beforeValue:true,afterValue:true,actorAccount:{select:{displayName:true}},employee:{select:{fullName:true}}}});
  return {entries:rows.slice(0,50).map(row=>({id:row.id,action:row.action.slice("minimum_wage_region.".length),createdAt:row.createdAt,actor:row.actorAccount?.displayName??row.employee?.fullName??null,changedFields:minimumWageRegionChangedFields(row.beforeValue,row.afterValue)})),nextPage:rows.length>50?page+1:null};
 }
 async create(user:AuthenticatedUser,items:{name:string;amount:string}[]){
  await this.writer(user);const values=items.map(item=>minimumWageRegionInput(item.name,item.amount));
  if(!values.length||values.length>100||new Set(values.map(value=>value.name)).size!==values.length)throw new BadRequestException("Nhập từ 1 đến 100 vùng lương, không trùng tiêu đề.");
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(40402026)::text`;
   if(await tx.employeeMinimumWageRegion.findFirst({where:{name:{in:values.map(value=>value.name)}}}))throw new ConflictException("Tiêu đề vùng lương đã có.");
   const result=[];
   for(const value of values){
    const row=await tx.employeeMinimumWageRegion.create({data:{...value,createdById:user.account!.id}});
    const safe={id:row.id,name:row.name,amount:row.amount.toString(),active:row.active,version:row.version};
    await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account!.employeeId??null,action:"minimum_wage_region.create",entityType:"EmployeeMinimumWageRegion",entityId:row.id,afterValue:safe}});result.push(safe);
   }
   return {items:result};
  });
 }
 async importRegions(user:AuthenticatedUser,body:{fields:number[];columns:string[];rows:{cells:string[]}[]}){
  await this.writer(user);
  const {fields,columns,rows}=body;
  if(!fields.includes(0)||!fields.includes(1)||new Set(fields).size!==fields.length||fields.some(field=>!REGION_IMPORT_FIELDS[field]))throw new BadRequestException("Chọn Tiêu đề và Số tiền, không chọn trùng trường.");
  if(columns.length!==fields.length||!rows.length||rows.length>100||rows.some(row=>row.cells.length!==fields.length))throw new BadRequestException("Mỗi lần nhập từ 1 đến 100 dòng, đủ cột cho từng trường.");
  const job=randomUUID(),started=new Date().toISOString(),cell=(row:{cells:string[]},field:number)=>{const index=fields.indexOf(field);return index<0?"":row.cells[index]?.trim()??"";};
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(40402026)::text`;
   const taken=new Set((await tx.employeeMinimumWageRegion.findMany({select:{name:true}})).map(row=>row.name));
   const results:{cells:string[];error?:string}[]=[];
   for(const row of rows){
    try{
     const value=minimumWageRegionInput(cell(row,0),regionImportAmount(cell(row,1))),active=regionImportStatus(cell(row,2));
     if(taken.has(value.name))throw new ConflictException("Tiêu đề vùng lương đã có.");
     const created=await tx.employeeMinimumWageRegion.create({data:{...value,active,createdById:user.account!.id}});taken.add(created.name);
     await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account!.employeeId??null,action:"minimum_wage_region.create",entityType:"EmployeeMinimumWageRegion",entityId:created.id,afterValue:{id:created.id,name:created.name,amount:created.amount.toString(),active:created.active,version:created.version,importJob:job}}});
     results.push({cells:row.cells});
    }catch(error){results.push({cells:row.cells,error:error instanceof Error?error.message:"Dữ liệu không hợp lệ."});}
   }
   await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account!.employeeId??null,actorAccountId:user.account!.id,action:"minimum_wage_region.import",entityType:"EmployeeMinimumWageRegionImport",entityId:job,afterValue:{started,fields,columns,rows:results}}});
   return {job,total:results.length,success:results.filter(row=>!row.error).length};
  });
 }
 async importHistory(user:AuthenticatedUser,job?:string){
  await this.writer(user);
  const entries=await this.prisma.auditLog.findMany({where:{action:"minimum_wage_region.import",entityType:"EmployeeMinimumWageRegionImport",...(job?{entityId:job}:{})},orderBy:{createdAt:"desc"},take:job?1:100,
   select:{entityId:true,createdAt:true,afterValue:true,actorAccount:{select:{displayName:true}}}});
  if(job&&!entries.length)throw new NotFoundException("Không tìm thấy lần import.");
  return {labels:REGION_IMPORT_FIELDS,batches:entries.map(entry=>{
   const data=entry.afterValue as {started:string;fields:number[];columns:string[];rows:{cells:string[];error?:string}[]};
   return {job:entry.entityId,actor:entry.actorAccount?.displayName??null,started:data.started,finished:entry.createdAt,total:data.rows.length,success:data.rows.filter(row=>!row.error).length,fields:data.fields,columns:data.columns,...(job?{rows:data.rows}:{})};
  })};
 }
 async update(user:AuthenticatedUser,id:string,dto:{version:number;name?:string;amount?:string;active?:boolean}){
  await this.writer(user);
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(40402026)::text`;
   const before=await tx.employeeMinimumWageRegion.findUnique({where:{id}});if(!before)throw new NotFoundException("Không tìm thấy vùng lương.");
   if(before.version!==dto.version)throw new ConflictException("Vùng lương đã thay đổi. Tải lại trước khi sửa.");
   const value=minimumWageRegionInput(dto.name??before.name,dto.amount??before.amount.toString());
   if(await tx.employeeMinimumWageRegion.findFirst({where:{name:value.name,id:{not:id}}}))throw new ConflictException("Tiêu đề vùng lương đã có.");
   const row=await tx.employeeMinimumWageRegion.update({where:{id,version:dto.version},data:{...value,active:dto.active,version:{increment:1}}});
   const safe=(value:{name:string;amount:Prisma.Decimal;active:boolean;version:number})=>({name:value.name,amount:value.amount.toString(),active:value.active,version:value.version});
   const action=before.active!==row.active&&before.name===row.name&&before.amount.eq(row.amount)?"status":"update";
   await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account!.employeeId??null,action:"minimum_wage_region."+action,entityType:"EmployeeMinimumWageRegion",entityId:id,beforeValue:safe(before),afterValue:safe(row)}});return {...row,amount:row.amount.toString()};
  });
 }
 async remove(user:AuthenticatedUser,id:string,version:number){
  await this.writer(user);
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(40402026)::text`;
   // Assignment takes FOR SHARE on this row before validating its existence.
   // Hold the exclusive lock until deletion/audit commit, including the usage check.
   await tx.$queryRaw`SELECT "id" FROM "EmployeeMinimumWageRegion" WHERE "id"=${id} FOR UPDATE`;
   const before=await tx.employeeMinimumWageRegion.findUnique({where:{id}});
   if(!before)throw new NotFoundException("Không tìm thấy vùng lương.");
   if(before.version!==version)throw new ConflictException("Vùng lương đã thay đổi. Tải lại trước khi xóa.");
   if(await tx.employee.count({where:{wageAssignment:{regionId:id}}}))throw new ConflictException("Vùng lương đang gắn với hồ sơ nhân sự. Bỏ chọn vùng trong các hồ sơ trước khi xóa.");
   await tx.employeeMinimumWageRegion.delete({where:{id,version}});
   await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account!.employeeId??null,action:"minimum_wage_region.delete",entityType:"EmployeeMinimumWageRegion",entityId:id,beforeValue:{name:before.name,amount:before.amount.toString(),active:before.active,version:before.version}}});
   return {id};
  });
 }
}
