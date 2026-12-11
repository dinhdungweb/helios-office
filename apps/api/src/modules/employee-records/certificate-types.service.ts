import {BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {PrismaService} from "../../common/prisma/prisma.service";
import {DataScopeService} from "../../common/data-scope/data-scope.service";
import {AuditService} from "../../common/audit/audit.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {EMPLOYEE_MANAGE_KEYS} from "../employees/employee-permissions";

@Injectable()
export class CertificateTypesService{
 constructor(private readonly prisma:PrismaService,private readonly scopes:DataScopeService,private readonly audit:AuditService){}
 private async canManage(user:AuthenticatedUser){return user.account?.adminRole==="system_admin"||Boolean(user.account?.id&&(await this.scopes.grantsFor(user.account.id,EMPLOYEE_MANAGE_KEYS)).some(grant=>grant.scope==="company"));}
 async list(user:AuthenticatedUser,includeInactive=false){
  return {items:await this.prisma.employeeCertificateType.findMany({where:includeInactive?{}:{active:true},select:{id:true,name:true,active:true,version:true},orderBy:[{name:"asc"},{id:"asc"}]}),canManage:await this.canManage(user)};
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
   await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account?.employeeId??null,action:"employee_certificate_type.update",entityType:"EmployeeCertificateType",entityId:id,beforeValue:safe(before),afterValue:safe(row)}});return row;
  },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
 }
}
