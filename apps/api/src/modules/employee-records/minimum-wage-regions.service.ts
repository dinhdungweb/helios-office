import {BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException} from "@nestjs/common";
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
