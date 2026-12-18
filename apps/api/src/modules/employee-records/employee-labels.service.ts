import {BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {PrismaService} from "../../common/prisma/prisma.service";
import {DataScopeService} from "../../common/data-scope/data-scope.service";
import {AuditService} from "../../common/audit/audit.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {EMPLOYEE_DIRECTORY_KEYS,EMPLOYEE_MANAGE_KEYS} from "../employees/employee-permissions";
import {employmentReasonHistoryWhere,type ReasonHistoryQuery} from "../employees/employment-reason-history";

export function normalizeEmployeeLabel(name:string,color:string){
 const title=name.trim();
 if(!title||title.length>200)throw new BadRequestException("Nhập tên nhãn từ 1 đến 200 ký tự.");
 if(!/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(color))throw new BadRequestException("Màu nhãn không hợp lệ.");
 const hex=color.slice(1).toLowerCase();
 return {name:title,color:"#"+(hex.length===3?hex.split("").map(c=>c+c).join(""):hex)};
}
const labelSelect={id:true,name:true,color:true,active:true,version:true,sortOrder:true} satisfies Prisma.EmployeeLabelSelect;
@Injectable()
export class EmployeeLabelsService{
 constructor(private readonly prisma:PrismaService,private readonly scopes:DataScopeService,private readonly audit:AuditService){}
 private async canManage(user:AuthenticatedUser){return user.account?.adminRole==="system_admin"||Boolean(user.account?.id&&(await this.scopes.grantsFor(user.account.id,EMPLOYEE_MANAGE_KEYS)).some(grant=>grant.scope==="company"));}
 private async catalogWriter(user:AuthenticatedUser){if(!user.account||!await this.canManage(user))throw new ForbiddenException("Cần quyền quản lý hồ sơ toàn công ty để cấu hình nhãn.");}
 // HR-38: Trial "Cài đặt nhãn" → Lịch sử hoạt động, the catalog changes only (not assignments to profiles).
 async history(user:AuthenticatedUser,query:ReasonHistoryQuery){
  await this.catalogWriter(user);
  const {createdAt}=employmentReasonHistoryWhere("labels",query),page=query.page??1;
  const actions=query.action==="update"?["update","order"]:query.action?[query.action]:["create","update","order","delete"];
  const rows=await this.prisma.auditLog.findMany({where:{entityType:"EmployeeLabel",action:{in:actions.map(action=>"employee_label."+action)},...(createdAt?{createdAt}:{})},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*50,take:51,
   select:{id:true,action:true,createdAt:true,beforeValue:true,afterValue:true,actorAccount:{select:{displayName:true}},employee:{select:{fullName:true}}}});
  const field=(value:Prisma.JsonValue|null,key:string)=>value&&typeof value==="object"&&!Array.isArray(value)?value[key]:undefined;
  const changed=(before:Prisma.JsonValue|null,after:Prisma.JsonValue|null)=>([["name","Tên nhãn"],["color","Màu"],["active","Trạng thái"]] as const).filter(([key])=>field(before,key)!==field(after,key)).map(([,label])=>label);
  return {entries:rows.slice(0,50).map(row=>{const action=row.action.slice("employee_label.".length),name=field(row.afterValue,"name")??field(row.beforeValue,"name");
   return {id:row.id,action:action==="order"?"update":action,createdAt:row.createdAt,actor:row.actorAccount?.displayName??row.employee?.fullName??null,
    subject:action==="order"?"thứ tự nhãn":typeof name==="string"?"nhãn "+name:undefined,changedFields:action==="update"?changed(row.beforeValue,row.afterValue):[]};}),nextPage:rows.length>50?page+1:null};
 }
 async list(user:AuthenticatedUser){return {items:await this.prisma.employeeLabel.findMany({where:{deletedAt:null},select:labelSelect,orderBy:[{sortOrder:"asc"},{createdAt:"asc"},{id:"asc"}]}),canManage:await this.canManage(user)};}
 async create(user:AuthenticatedUser,dto:{name:string;color:string}){
  await this.catalogWriter(user);const data=normalizeEmployeeLabel(dto.name,dto.color);
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(38382026)::text`;
   if(await tx.employeeLabel.findUnique({where:{name:data.name}}))throw new ConflictException("Tên nhãn đã có.");
   const last=await tx.employeeLabel.aggregate({_max:{sortOrder:true}});
   const row=await tx.employeeLabel.create({data:{...data,sortOrder:(last._max.sortOrder??-1)+1,createdById:user.account!.id},select:labelSelect});
   await this.log(tx,user,"create",row.id,null,row);return row;
  });
 }
 async update(user:AuthenticatedUser,id:string,dto:{version:number;name?:string;color?:string;active?:boolean}){
  await this.catalogWriter(user);
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(38382026)::text`;
   const before=await tx.employeeLabel.findUnique({where:{id},select:{...labelSelect,deletedAt:true}});if(!before||before.deletedAt)throw new NotFoundException("Không tìm thấy nhãn.");
   if(before.version!==dto.version)throw new ConflictException("Nhãn đã thay đổi. Tải lại trước khi sửa.");
   const data=normalizeEmployeeLabel(dto.name??before.name,dto.color??before.color);
   if(await tx.employeeLabel.findFirst({where:{name:data.name,id:{not:id}}}))throw new ConflictException("Tên nhãn đã có.");
   const row=await tx.employeeLabel.update({where:{id,version:dto.version},data:{...data,active:dto.active,version:{increment:1}},select:labelSelect});
   await this.log(tx,user,"update",id,before,row);return row;
  });
 }
 async order(user:AuthenticatedUser,items:{id:string;version:number}[]){
  await this.catalogWriter(user);
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(38382026)::text`;
   const rows=await tx.employeeLabel.findMany({where:{deletedAt:null},select:{id:true,version:true}}),versions=new Map(rows.map(r=>[r.id,r.version]));
   if(items.length!==rows.length||new Set(items.map(i=>i.id)).size!==items.length||items.some(i=>versions.get(i.id)!==i.version))throw new ConflictException("Danh mục đã thay đổi. Tải lại trước khi sắp xếp.");
   for(const [index,item] of items.entries())await tx.employeeLabel.update({where:{id:item.id,version:item.version},data:{sortOrder:index,version:{increment:1}}});
   await this.log(tx,user,"order","catalog",null,{ids:items.map(i=>i.id)});return {updated:true};
  });
 }
 async remove(user:AuthenticatedUser,id:string,version:number){
  await this.catalogWriter(user);
  return this.prisma.$transaction(async tx=>{
   // Same lock order as assign: catalog first, then employees. Deletion must
   // invalidate editors that loaded the old selection, including empty sets.
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(38382026)::text`;
   const before=await tx.employeeLabel.findFirst({where:{id,deletedAt:null},select:labelSelect});
   if(!before)throw new NotFoundException("Không tìm thấy nhãn.");
   if(before.version!==version)throw new ConflictException("Nhãn đã thay đổi. Tải lại trước khi xóa.");
   const links=await tx.employeeLabelAssignment.findMany({where:{labelId:id},select:{employeeId:true},orderBy:{employeeId:"asc"}});
   const employees=[...new Set(links.map(link=>link.employeeId))];
   if(employees.length)await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Employee" WHERE "id" IN (${Prisma.join(employees)}) ORDER BY "id" FOR UPDATE`);
   await tx.employeeLabelAssignment.deleteMany({where:{labelId:id}});
   for(const employeeId of employees)await tx.employeeLabelSelection.upsert({where:{employeeId},create:{employeeId,version:1},update:{version:{increment:1}}});
   await tx.employeeLabel.update({where:{id,version},data:{active:false,deletedAt:new Date(),version:{increment:1}}});
   await this.log(tx,user,"delete",id,before,{deleted:true,affectedEmployees:employees.length});
   return {id,deleted:true,affectedEmployees:employees.length};
  });
 }
 private async access(user:AuthenticatedUser,id:string,write=false){
  const employee=await this.prisma.employee.findUnique({where:{id},select:{id:true,departmentId:true}});if(!employee)throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
  if(!write&&user.account?.employeeId===id)return;
  const keys=write?EMPLOYEE_MANAGE_KEYS:EMPLOYEE_DIRECTORY_KEYS;
  if(!user.account||user.account.adminRole!=="system_admin"&&!(await this.scopes.grantsFor(user.account.id,keys)).length)throw new ForbiddenException("Cần quyền hồ sơ nhân sự trong phạm vi.");
  const scope=await this.scopes.resolve(user,keys);
  if(scope.level!=="company"&&!scope.employeeIds.includes(id)&&!scope.departmentIds.includes(employee.departmentId))throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
 }
 async selection(user:AuthenticatedUser,id:string){
  await this.access(user,id);
  const [state,rows]=await Promise.all([this.prisma.employeeLabelSelection.findUnique({where:{employeeId:id}}),this.prisma.employeeLabelAssignment.findMany({where:{employeeId:id},select:{label:{select:labelSelect}},orderBy:{label:{sortOrder:"asc"}}})]);
  return {version:state?.version??0,items:rows.map(row=>row.label)};
 }
 async assign(user:AuthenticatedUser,id:string,dto:{version:number;labelIds:string[]}){
  await this.access(user,id,true);
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(38382026)::text`;
   await tx.$queryRaw`SELECT "id" FROM "Employee" WHERE "id"=${id} FOR UPDATE`;
   const state=await tx.employeeLabelSelection.findUnique({where:{employeeId:id}});
   if((state?.version??0)!==dto.version)throw new ConflictException("Nhãn nhân sự đã thay đổi. Tải lại trước khi lưu.");
   const before=await tx.employeeLabelAssignment.findMany({where:{employeeId:id},select:{labelId:true}}),old=new Set(before.map(r=>r.labelId));
   const ids=[...new Set(dto.labelIds)],labels=await tx.employeeLabel.findMany({where:{id:{in:ids},deletedAt:null},select:{id:true,active:true}});
   if(labels.length!==ids.length||labels.some(row=>!row.active&&!old.has(row.id)))throw new BadRequestException("Nhãn không tồn tại hoặc đã ngừng sử dụng.");
   await tx.employeeLabelAssignment.deleteMany({where:{employeeId:id,labelId:{notIn:ids}}});
   await tx.employeeLabelAssignment.createMany({data:ids.filter(labelId=>!old.has(labelId)).map(labelId=>({employeeId:id,labelId,createdById:user.account!.id})),skipDuplicates:true});
   const after=await tx.employeeLabelSelection.upsert({where:{employeeId:id},create:{employeeId:id},update:{version:{increment:1}}});
   await this.log(tx,user,"assign",id,{labelIds:[...old]},{labelIds:ids,version:after.version});return {version:after.version,labelIds:ids};
  });
 }
 private async log(tx:Prisma.TransactionClient,user:AuthenticatedUser,action:string,id:string,before:unknown,after:unknown){
  await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account?.employeeId??null,action:"employee_label."+action,entityType:action==="assign"?"Employee":"EmployeeLabel",entityId:id,beforeValue:before===null?Prisma.JsonNull:before as Prisma.InputJsonValue,afterValue:after as Prisma.InputJsonValue}});
 }
}
