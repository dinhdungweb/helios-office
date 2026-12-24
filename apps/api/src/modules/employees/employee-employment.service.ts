import {EmployeeLifecycleService} from "./employee-lifecycle.service";
import {terminationEventId} from "./employee-employment-timeline";
import {BadRequestException,ConflictException,ForbiddenException,Injectable,Logger,NotFoundException} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import {AuditService} from "../../common/audit/audit.service";
import {DataScopeService} from "../../common/data-scope/data-scope.service";
import {PrismaService} from "../../common/prisma/prisma.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {KeycloakAdminService} from "../auth/keycloak-admin.service";
import {companyDay} from "../approvals/engine/company-day";
import {EMPLOYEE_DIRECTORY_KEYS,EMPLOYEE_MANAGE_KEYS} from "./employee-permissions";
import {type EmployeeEmploymentStatus,employmentStatusFromDb,EMPLOYMENT_STATUS_LABELS,TEMPORARY_EMPLOYMENT_STATUSES,employmentDate,legacyEmploymentStatus,resolveEmploymentTimeline} from "./employee-employment-timeline";
import {employmentReasonHistoryWhere,employmentReasonChangedFields,type ReasonHistoryQuery} from "./employment-reason-history";
import {cleanTemplateNote} from "../attendance/attendance-template-note";
export type EmploymentWrite={version:number;status:EmployeeEmploymentStatus;startsOn:string;endsOn?:string|null;reasonId?:string|null;handoverStatus?:string|null;reasonText?:string|null;handoverNote?:string|null;blockAccount?:boolean};
export type EmploymentReasonWrite={id?:string;version?:number;name:string;active?:boolean;description?:string;departmentIds?:string[];positionIds?:string[];accountIds?:string[]};
const isoDay=(value:string)=>new Date(value+"T00:00:00.000Z");
const validDay=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&value>="1900-01-01"&&value<="2199-12-31"&&Number.isFinite(isoDay(value).getTime())&&employmentDate(isoDay(value))===value;
const timelineInclude={employmentEvents:{orderBy:[{startsOn:"desc"},{createdAt:"desc"},{id:"desc"}],include:{reason:{select:{id:true,name:true,active:true}}}},employmentState:true,terminations:{where:{cancelledAt:null},select:{id:true,lastWorkingDate:true,createdAt:true,cancelledAt:true,completedAt:true}},userAccount:{select:{id:true,keycloakUserId:true,adminRole:true,accountStatus:true,sessionsRevokedAt:true}}} satisfies Prisma.EmployeeInclude;
@Injectable()
export class EmployeeEmploymentService{
 private readonly logger=new Logger(EmployeeEmploymentService.name);
 constructor(private readonly prisma:PrismaService,private readonly scopes:DataScopeService,private readonly audit:AuditService,private readonly keycloak:KeycloakAdminService,private readonly lifecycle:EmployeeLifecycleService){}
 private async access(user:AuthenticatedUser,id:string,write=false){
  const person=await this.prisma.employee.findUnique({where:{id},select:{id:true,departmentId:true}});if(!person)throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
  if(!write&&user.account?.employeeId===id)return;
  const keys=write?EMPLOYEE_MANAGE_KEYS:EMPLOYEE_DIRECTORY_KEYS;
  if(!user.account||user.account.adminRole!=="system_admin"&&!(await this.scopes.grantsFor(user.account.id,keys)).length)throw new ForbiddenException("Cần quyền hồ sơ nhân sự trong phạm vi.");
  const scope=await this.scopes.resolve(user,keys);if(scope.level!=="company"&&!scope.employeeIds.includes(id)&&!scope.departmentIds.includes(person.departmentId))throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
 }
 private async manageable(user:AuthenticatedUser,id:string){try{await this.access(user,id,true);return true;}catch(error){if(error instanceof ForbiddenException||error instanceof NotFoundException)return false;throw error;}}
 async read(user:AuthenticatedUser,id:string){
  await this.access(user,id);const person=await this.prisma.employee.findUniqueOrThrow({where:{id},include:timelineInclude});
  const current=resolveEmploymentTimeline({...person,baseStatus:person.employmentState?.baseStatus,events:person.employmentEvents},employmentDate(companyDay()));
  return {version:person.employmentState?.version??0,current,canManage:await this.manageable(user,id),accountClosed:person.userAccount?.accountStatus==="closed",statuses:Object.entries(EMPLOYMENT_STATUS_LABELS).map(([value,label])=>({value,label,temporary:TEMPORARY_EMPLOYMENT_STATUSES.has(value as EmployeeEmploymentStatus)})),reasons:(await this.reasons(user)).items,events:person.employmentEvents.map(row=>({id:row.id,status:row.status,label:EMPLOYMENT_STATUS_LABELS[employmentStatusFromDb(row.status)],startsOn:employmentDate(row.startsOn),endsOn:row.endsOn?employmentDate(row.endsOn):null,reasonId:row.reasonId,reasonName:row.reason?.name??null,handoverStatus:row.handoverStatus,blockAccount:row.blockAccount,createdAt:row.createdAt,cancelledAt:row.cancelledAt}))};
 }
 async create(user:AuthenticatedUser,id:string,dto:EmploymentWrite){
  await this.access(user,id,true);
  if(!validDay(dto.startsOn)||dto.endsOn&&(!validDay(dto.endsOn)||dto.endsOn<dto.startsOn))throw new BadRequestException("Khoảng ngày trạng thái không hợp lệ.");
  if(dto.endsOn&&!TEMPORARY_EMPLOYMENT_STATUSES.has(dto.status))throw new BadRequestException("Chỉ nghỉ tạm thời có ngày kết thúc.");
  if(dto.status!=="STOP_WORKING"&&(dto.reasonId||dto.handoverStatus||dto.reasonText||dto.handoverNote))throw new BadRequestException("Chỉ trạng thái nghỉ việc có lý do và bàn giao.");
  if(dto.blockAccount&&(dto.status==="WORKING"||dto.status==="WAITTING"))throw new BadRequestException("Trạng thái này không đóng tài khoản.");
  const result=await this.prisma.$transaction(async tx=>{
   await this.lock(tx,id);const person=await tx.employee.findUniqueOrThrow({where:{id},include:{employmentState:true,userAccount:{select:{id:true,adminRole:true}}}});
   if(dto.startsOn<employmentDate(person.startDate))throw new BadRequestException("Ngày trạng thái không được trước ngày vào làm.");
   if((person.employmentState?.version??0)!==dto.version)throw new ConflictException("Trạng thái đã thay đổi. Tải lại trước khi cập nhật.");
   if((dto.blockAccount||dto.status==="STOP_WORKING")&&person.userAccount&&(person.userAccount.adminRole==="system_admin"||person.userAccount.id===user.account?.id))throw new ConflictException("Không thể đóng tài khoản quản trị hệ thống hoặc tài khoản của chính bạn.");
   if(dto.reasonId)await tx.$queryRaw`SELECT "id" FROM "EmployeeEmploymentReason" WHERE "id"=${dto.reasonId} FOR SHARE`;
   const reason = dto.reasonId ? await tx.employeeEmploymentReason.findFirst({where:{id:dto.reasonId,active:true}}) : null;
   if(dto.reasonId&&!reason)throw new BadRequestException("Lý do nghỉ không tồn tại hoặc đã ngừng sử dụng.");
   const stop = dto.status === "STOP_WORKING";
   const actor = {accountId:user.account!.id,employeeId:user.account!.employeeId};
   const now = new Date();
   let termination;
   if (stop) {
    const reasonName = reason?.name ?? dto.reasonText?.trim();
    if (!reasonName) throw new BadRequestException("Hãy chọn hoặc nhập lý do nghỉ việc.");
    if (!reason && await tx.employeeEmploymentReason.findFirst({where:{active:true}})) {
     throw new BadRequestException("Hãy chọn lý do nghỉ việc trong danh mục.");
    }
    if (await tx.employeeEmploymentEvent.findFirst({where:{employeeId:id,cancelledAt:null,startsOn:{gte:isoDay(dto.startsOn)}}})) {
     throw new ConflictException("Đã có lịch trạng thái từ ngày nghỉ này. Hãy kiểm tra lịch trước khi cho nghỉ việc.");
    }
    // startsOn is the first day out, not the final day on payroll.
    const lastWorkingDate = employmentDate(new Date(isoDay(dto.startsOn).getTime()-86400000));
    const label = dto.handoverStatus==="1"?"Đã bàn giao":dto.handoverStatus==="2"?"Đang bàn giao":dto.handoverStatus==="NO"?"Chưa bàn giao":null;
    termination = await this.lifecycle.scheduleIn(tx,id,{
     lastWorkingDate,reason:reasonName,handover:[label,dto.handoverNote?.trim()].filter(Boolean).join("\n")
    },actor);
   } else if (person.status==="offboarding") {
    throw new ConflictException("Hãy xử lý lịch nghỉ việc hiện tại trước khi đổi trạng thái.");
   }
   const row=await tx.employeeEmploymentEvent.create({data:{
    ...(termination?{id:terminationEventId(termination.id)}:{}),
    employeeId:id,status:dto.status,startsOn:isoDay(dto.startsOn),endsOn:dto.endsOn?isoDay(dto.endsOn):null,
    reasonId:dto.reasonId??null,handoverStatus:dto.handoverStatus??null,blockAccount:stop||Boolean(dto.blockAccount),createdById:user.account!.id
   }});
   const state=await tx.employeeEmploymentState.upsert({where:{employeeId:id},create:{employeeId:id,baseStatus:person.status},update:{version:{increment:1}}});
   if (!termination) {
    await tx.employeeWorkHistory.create({data:{employeeId:id,kind:"manual",effectiveDate:row.startsOn,title:EMPLOYMENT_STATUS_LABELS[employmentStatusFromDb(row.status)],sourceType:"profile",sourceId:row.id,createdById:user.account!.id,after:{employmentEventId:row.id,status:row.status,startsOn:dto.startsOn,endsOn:dto.endsOn??null,reasonId:row.reasonId,handoverStatus:row.handoverStatus}}});
   }
   await this.log(tx,user,"create",id,{eventId:row.id,status:row.status,startsOn:dto.startsOn,endsOn:dto.endsOn??null,reasonId:row.reasonId,blockAccount:row.blockAccount,terminationId:termination?.id??null,version:state.version});
   const completed = termination && termination.lastWorkingDate < companyDay(now)
    ? await this.lifecycle.completeIn(tx,termination,now) : null;
   if(!termination) await this.applyLocked(tx,id);
   return {id:row.id,version:state.version,completed};
  });
  if(result.completed) await this.lifecycle.syncKeycloak(result.completed);
  if(dto.status!=="STOP_WORKING") await this.syncLocks(id);
  return {id:result.id,version:result.version};
 }
 async cancel(user:AuthenticatedUser,id:string,eventId:string,dto:{version:number;reason:string}){
  await this.access(user,id,true);if(!dto.reason.trim())throw new BadRequestException("Nhập lý do hủy cập nhật trạng thái.");
  return this.prisma.$transaction(async tx=>{
   await this.lock(tx,id);const state=await tx.employeeEmploymentState.findUnique({where:{employeeId:id}}),row=await tx.employeeEmploymentEvent.findFirst({where:{id:eventId,employeeId:id,cancelledAt:null}});
   if(!row)throw new NotFoundException("Không tìm thấy cập nhật trạng thái.");
   if(state?.version!==dto.version)throw new ConflictException("Trạng thái đã thay đổi. Tải lại trước khi hủy.");
   if (eventId.startsWith("termination:")) {
    const cancelled = await this.lifecycle.cancelIn(tx,id,dto.reason.trim(),{
     accountId:user.account!.id,employeeId:user.account!.employeeId
    },undefined,eventId);
    if (!cancelled) throw new ConflictException("Lịch nghỉ việc không còn khớp hồ sơ.");
    await this.applyLocked(tx,id);
    await this.log(tx,user,"cancel",id,{eventId,version:state.version+1});
    return {version:state.version+1,cancelled:true};
   }
   await tx.employeeEmploymentEvent.update({where:{id:eventId},data:{cancelledAt:new Date(),cancelledById:user.account!.id,cancellationReason:dto.reason.trim()}});
   const after=await tx.employeeEmploymentState.update({where:{employeeId:id},data:{version:{increment:1}}});
   await this.applyLocked(tx,id);await this.log(tx,user,"cancel",id,{eventId,version:after.version});return {version:after.version,cancelled:true};
  });
 }
 private async lock(tx:Prisma.TransactionClient,id:string){const rows=await tx.$queryRaw<{id:string}[]>`SELECT "id" FROM "Employee" WHERE "id"=${id} FOR UPDATE`;if(!rows.length)throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");}
 private async applyLocked(tx:Prisma.TransactionClient,id:string,now=new Date()){
  const person=await tx.employee.findUniqueOrThrow({where:{id},include:timelineInclude}),today=employmentDate(companyDay(now));
  const current=resolveEmploymentTimeline({...person,baseStatus:person.employmentState?.baseStatus,events:person.employmentEvents},today);
  const pending=person.terminations.some(row=>!row.completedAt),legacy=pending?"offboarding":legacyEmploymentStatus(current.status);
  if(person.status!==legacy){await tx.employee.update({where:{id},data:{status:legacy}});await this.log(tx,undefined,"effective",id,{status:current.status,effectiveDate:today});}
  const event=person.employmentEvents.find(row=>row.id===current.eventId),account=person.userAccount;
  // Only the lifecycle worker may close an account for a linked departure.
  if(event?.id.startsWith("termination:")) return;
  if(event?.blockAccount&&!event.accountLockedAt&&account&&account.adminRole!=="system_admin"){
   if(account.accountStatus!=="closed"){
    const closed=await tx.userAccount.updateMany({where:{id:account.id,accountStatus:account.accountStatus,adminRole:{not:"system_admin"}},data:{accountStatus:"closed",closedAt:now,sessionsRevokedAt:now}});
    if(closed.count!==1)throw new ConflictException("Tài khoản vừa thay đổi. Tải lại trước khi cập nhật trạng thái.");
   }
   await tx.employeeEmploymentEvent.update({where:{id:event.id},data:{lockedAccountId:account.id,accountLockedAt:account.accountStatus==="closed"?account.sessionsRevokedAt??now:now}});
   await this.log(tx,undefined,"account_closed",id,{eventId:event.id,accountId:account.id});
  }
 }
 async processDue(now=new Date()){
  const people=await this.prisma.employeeEmploymentState.findMany({select:{employeeId:true}});let count=0;
  for(const person of people){try{await this.prisma.$transaction(async tx=>{await this.lock(tx,person.employeeId);await this.applyLocked(tx,person.employeeId,now);});count++;}catch(error){this.logger.warn(`Could not apply employment status for ${person.employeeId}: ${error instanceof Error?error.message:error}`);}}
  await this.syncLocks();return count;
 }
 private async syncLocks(employeeId?:string){
  const rows=await this.prisma.employeeEmploymentEvent.findMany({where:{...(employeeId?{employeeId}:{}),lockedAccountId:{not:null},keycloakSyncedAt:null}});
  for(const row of rows){try{
   const account=await this.prisma.userAccount.findUnique({where:{id:row.lockedAccountId!},select:{keycloakUserId:true,accountStatus:true,sessionsRevokedAt:true}});
   if(account?.accountStatus==="closed"&&account.sessionsRevokedAt?.getTime()===row.accountLockedAt?.getTime()&&!account.keycloakUserId.startsWith("local-")){await this.keycloak.setUserEnabled(account.keycloakUserId,false);await this.keycloak.logoutUser(account.keycloakUserId);}
   await this.prisma.employeeEmploymentEvent.update({where:{id:row.id},data:{keycloakSyncedAt:new Date()}});
  }catch(error){this.logger.warn(`Could not synchronize employment account lock ${row.id}: ${error instanceof Error?error.message:error}`);}}
 }
 private async catalogWriter(user:AuthenticatedUser){if(user.account?.adminRole!=="system_admin"&&(!user.account||!(await this.scopes.grantsFor(user.account.id,EMPLOYEE_MANAGE_KEYS)).some(g=>g.scope==="company")))throw new ForbiddenException("Cần quyền quản lý nhân sự toàn công ty để cấu hình lý do nghỉ.");}
 async reasons(user:AuthenticatedUser){return {items:await this.prisma.employeeEmploymentReason.findMany({orderBy:[{name:"asc"},{id:"asc"}],select:{id:true,name:true,active:true,version:true}}),canManage:user.account?.adminRole==="system_admin"||Boolean(user.account&&(await this.scopes.grantsFor(user.account.id,EMPLOYEE_MANAGE_KEYS)).some(g=>g.scope==="company"))};}
 async reasonCatalog(user:AuthenticatedUser){
  await this.catalogWriter(user);
  const [items,departments,positions,accounts]=await Promise.all([
   this.prisma.employeeEmploymentReason.findMany({orderBy:[{createdAt:"asc"},{id:"asc"}]}),
   this.prisma.department.findMany({select:{id:true,name:true},orderBy:[{name:"asc"},{id:"asc"}]}),
   this.prisma.jobPosition.findMany({select:{id:true,name:true},orderBy:[{name:"asc"},{id:"asc"}]}),
   this.prisma.userAccount.findMany({select:{id:true,displayName:true},orderBy:[{displayName:"asc"},{id:"asc"}]})
  ]);
  return {items:items.map(row=>({...row,description:cleanTemplateNote(row.description),creatorName:accounts.find(account=>account.id===row.createdById)?.displayName??null,updaterName:accounts.find(account=>account.id===row.updatedById)?.displayName??null})),catalogs:{departments,positions,accounts:accounts.map(account=>({id:account.id,name:account.displayName}))},canManage:true};
 }
 async reasonHistory(user:AuthenticatedUser,id:string,query:ReasonHistoryQuery){
  await this.catalogWriter(user);
  if(!await this.prisma.employeeEmploymentReason.findUnique({where:{id},select:{id:true}}))throw new NotFoundException("Không tìm thấy lý do nghỉ.");
  const where=employmentReasonHistoryWhere(id,query),page=query.page??1;
  const rows=await this.prisma.auditLog.findMany({where,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*50,take:51,select:{id:true,action:true,createdAt:true,afterValue:true,actorAccount:{select:{displayName:true}},employee:{select:{fullName:true}}}});
  return {entries:rows.slice(0,50).map(row=>({id:row.id,action:row.action.slice("employee_employment.reason_".length),createdAt:row.createdAt,actor:row.actorAccount?.displayName??row.employee?.fullName??null,changedFields:employmentReasonChangedFields(row.afterValue)})),nextPage:rows.length>50?page+1:null};
 }
 async removeReason(user:AuthenticatedUser,id:string,version:number){
  await this.catalogWriter(user);
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(39392026)::text`;
   await tx.$queryRaw`SELECT "id" FROM "EmployeeEmploymentReason" WHERE "id"=${id} FOR UPDATE`;
   const before=await tx.employeeEmploymentReason.findUnique({where:{id}});
   if(!before)throw new NotFoundException("Không tìm thấy lý do nghỉ.");
   if(before.version!==version)throw new ConflictException("Lý do nghỉ đã thay đổi. Tải lại trước khi xóa.");
   if(await tx.employeeEmploymentEvent.count({where:{reasonId:id}}))throw new ConflictException("Lý do đang có trong lịch trạng thái nhân sự, không thể xóa. Chuyển sang Không hoạt động để ngừng sử dụng.");
   await tx.employeeEmploymentReason.delete({where:{id,version}});
   await this.log(tx,user,"reason_delete",id,{name:before.name,active:before.active,version:before.version});return {id};
  });
 }
 async saveReason(user:AuthenticatedUser,dto:EmploymentReasonWrite){
  await this.catalogWriter(user);const name=dto.name.trim();if(!name||name.length>200)throw new BadRequestException("Nhập lý do nghỉ từ 1 đến 200 ký tự.");
  return this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(39392026)::text`;
   const before=dto.id?await tx.employeeEmploymentReason.findUnique({where:{id:dto.id}}):null;
   if(dto.id&&!before)throw new NotFoundException("Không tìm thấy lý do nghỉ.");
   if(before&&before.version!==dto.version)throw new ConflictException("Lý do nghỉ đã thay đổi. Tải lại trước khi sửa.");
   if(await tx.employeeEmploymentReason.findFirst({where:{name,...(dto.id?{id:{not:dto.id}}:{})}}))throw new ConflictException("Lý do nghỉ đã có.");
   const configuration={description:cleanTemplateNote(dto.description??before?.description),departmentIds:[...new Set(dto.departmentIds??before?.departmentIds??[])],positionIds:[...new Set(dto.positionIds??before?.positionIds??[])],accountIds:[...new Set(dto.accountIds??before?.accountIds??[])]};
   for(const [table,ids] of [["Department",configuration.departmentIds],["JobPosition",configuration.positionIds],["UserAccount",configuration.accountIds]] as const){
    if(!ids.length)continue;
    const references=await tx.$queryRaw<{id:string}[]>(Prisma.sql`SELECT "id" FROM ${Prisma.raw('"'+table+'"')} WHERE "id" IN (${Prisma.join([...ids].sort())}) ORDER BY "id" FOR SHARE`);
    if(references.length!==ids.length)throw new BadRequestException("Phòng ban, vị trí hoặc người áp dụng không còn tồn tại. Tải lại danh mục trước khi lưu.");
   }
   const row=before?await tx.employeeEmploymentReason.update({where:{id:before.id,version:dto.version},data:{name,...configuration,active:dto.active,updatedById:user.account!.id,version:{increment:1}}}):await tx.employeeEmploymentReason.create({data:{name,...configuration,active:dto.active??true,createdById:user.account!.id,updatedById:user.account!.id}});
   await this.log(tx,user,before?"reason_update":"reason_create",row.id,{name,active:row.active,version:row.version,departmentIds:row.departmentIds,positionIds:row.positionIds,accountIds:row.accountIds,changedFields:before?([["name","Lý do thôi việc"],["active","Trạng thái"],["description","Mô tả"],["departmentIds","Phòng ban áp dụng"],["positionIds","Vị trí áp dụng"],["accountIds","Người áp dụng"]] as const).filter(([key])=>JSON.stringify(before[key])!==JSON.stringify(row[key])).map(([,label])=>label):[],descriptionChanged:before?.description!==row.description});return {id:row.id,name:row.name,active:row.active,version:row.version,...configuration};
  });
 }
 private async log(tx:Prisma.TransactionClient,user:AuthenticatedUser|undefined,action:string,id:string,after:Prisma.InputJsonValue){await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user?.account?.employeeId??null,action:"employee_employment."+action,entityType:action.startsWith("reason_")?"EmployeeEmploymentReason":"Employee",entityId:id,afterValue:after}});}
}
