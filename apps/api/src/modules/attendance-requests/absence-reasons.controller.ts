import {Type} from "class-transformer";
import {BadRequestException,Body,ConflictException,Controller,Delete,Get,NotFoundException,Param,Patch,Post,Query,UseGuards} from "@nestjs/common";
import {ArrayMaxSize,ArrayUnique,IsArray,IsBoolean,IsIn,IsInt,IsOptional,IsString,Max,MaxLength,Min} from "class-validator";
import {AuditService} from "../../common/audit/audit.service";
import {PrismaService} from "../../common/prisma/prisma.service";
import {CurrentUser} from "../auth/current-user.decorator";
import type {AuthenticatedUser} from "../auth/auth.types";
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {PermissionGuard} from "../auth/permission.guard";
import {RequirePermissions} from "../auth/permissions.decorator";
import {ATTENDANCE_SETUP_PERMISSION} from "../shifts/shifts.controller";
import {cleanTemplateNote} from "../attendance/attendance-template-note";
import {employmentReasonHistoryWhere,REASON_HISTORY_ACTIONS,type ReasonHistoryQuery} from "../employees/employment-reason-history";
import {ABSENCE_KIND_LABEL} from "./absence-kinds";

class ReasonInput {
  @IsString() @MaxLength(200) name!:string;
  @IsBoolean() active!:boolean;
  @IsBoolean() requiredPunches!:boolean;
  @IsBoolean() paid!:boolean;
  @IsOptional() @IsInt() @Min(1) @Max(999999) maximum?:number;
  @IsIn(["week","month","year"]) period!:string;
  @IsString() @MaxLength(20000) description!:string;
  @IsArray() @ArrayUnique() @ArrayMaxSize(200) @IsString({each:true}) departmentIds!:string[];
  @IsArray() @ArrayUnique() @ArrayMaxSize(200) @IsString({each:true}) positionIds!:string[];
  @IsArray() @ArrayUnique() @ArrayMaxSize(200) @IsString({each:true}) accountIds!:string[];
}
class ReasonUpdate extends ReasonInput { @IsInt() @Min(1) version!:number; }
class ReasonDelete { @IsInt() @Min(1) version!:number; }
class ReasonHistory {
  @IsOptional() @IsString() from?:string;
  @IsOptional() @IsString() to?:string;
  @IsOptional() @IsIn(REASON_HISTORY_ACTIONS) action?:ReasonHistoryQuery["action"];
  @IsOptional() @Type(()=>Number) @IsInt() @Min(1) @Max(10000) page?:number;
}
const labels={name:"Lý do",active:"Trạng thái",description:"Mô tả",requiredPunches:"Yêu cầu chốt",paid:"Tính công",
  maximum:"Tối đa",period:"Đơn vị",departmentIds:"Phòng ban áp dụng",positionIds:"Vị trí áp dụng",accountIds:"Người áp dụng"};
const prefix="attendance.absence_reason.";
@Controller("attendance-requests/absence-reasons")
@UseGuards(JwtAuthGuard,PermissionGuard)
@RequirePermissions(ATTENDANCE_SETUP_PERMISSION)
export class AbsenceReasonsController {
  constructor(private readonly prisma:PrismaService,private readonly audit:AuditService){}
  @Get()
  async catalog(){
    const [items,departments,positions,accounts]=await Promise.all([
      this.prisma.absenceReason.findMany({where:{archived:false},orderBy:[{createdAt:"desc"},{id:"asc"}]}),
      this.prisma.department.findMany({where:{status:"active"},select:{id:true,name:true},orderBy:{name:"asc"}}),
      this.prisma.jobPosition.findMany({where:{status:"active"},select:{id:true,name:true},orderBy:{name:"asc"}}),
      this.prisma.userAccount.findMany({select:{id:true,displayName:true,accountStatus:true},orderBy:{displayName:"asc"}})
    ]);
    const names=new Map(accounts.map(a=>[a.id,a.displayName]));
    return {items:items.map(row=>({...row,description:cleanTemplateNote(row.description),creatorName:names.get(row.createdById)??null,
      updaterName:row.updatedById?names.get(row.updatedById):null})),canManage:true,
      catalogs:{departments,positions,accounts:accounts.filter(a=>a.accountStatus==="active").map(a=>({id:a.id,name:a.displayName}))}};
  }
  @Get(":id/history")
  async history(@Param("id") id:string,@Query() query:ReasonHistory){
    const {createdAt}=employmentReasonHistoryWhere(id,query);
    const page=query.page??1;
    const rows=await this.prisma.auditLog.findMany({where:{entityId:id,entityType:"AbsenceReason",createdAt,
      action:{in:(query.action?[query.action]:REASON_HISTORY_ACTIONS).map(a=>prefix+a)}},
      orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*50,take:51,
      select:{id:true,action:true,createdAt:true,afterValue:true,actorAccount:{select:{displayName:true}}}});
    return {entries:rows.slice(0,50).map(row=>({id:row.id,action:row.action.slice(prefix.length),actor:row.actorAccount?.displayName??null,
      createdAt:row.createdAt,changedFields:(row.afterValue as {changedFields?:string[]})?.changedFields??[]})),nextPage:rows.length>50?page+1:null};
  }
  @Post() create(@CurrentUser() user:AuthenticatedUser,@Body() dto:ReasonInput){return this.save(user,dto);}
  @Patch(":id") update(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:ReasonUpdate){return this.save(user,dto,id,dto.version);}
  @Delete(":id") remove(@CurrentUser() user:AuthenticatedUser,@Param("id") id:string,@Body() dto:ReasonDelete){return this.save(user,null,id,dto.version);}
  private save(user:AuthenticatedUser,input:ReasonInput|null,id?:string,version?:number){
    return this.prisma.$transaction(async tx=>{
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('attendance.absence_reasons',0))`;
      const old=id?await tx.absenceReason.findFirst({where:{id,archived:false}}):null;
      if(id&&!old)throw new NotFoundException("Không tìm thấy lý do vắng mặt.");
      if(old&&old.version!==version)throw new ConflictException("Lý do đã thay đổi. Vui lòng tải lại.");
      const account=user.account!.id;
      const action=input?(old?"update":"create"):"delete";
      const data=input?{name:input.name.trim(),active:input.active,paid:input.paid,requiredPunches:input.requiredPunches,
        maximum:input.maximum??null,period:input.period,departmentIds:input.departmentIds,positionIds:input.positionIds,
        accountIds:input.accountIds,description:cleanTemplateNote(input.description)}:null;
      if(data){
        if(!data.name)throw new BadRequestException("Hãy nhập lý do vắng mặt.");
        if(Object.values(ABSENCE_KIND_LABEL).some(label=>label.toLowerCase()===data.name.toLowerCase())||
          await tx.absenceReason.findFirst({where:{name:{equals:data.name,mode:"insensitive"},...(id?{id:{not:id}}:{})}}))
          throw new ConflictException("Tên lý do đã được sử dụng.");
        const [d,p,a]=await Promise.all([
          tx.department.count({where:{id:{in:data.departmentIds},status:"active"}}),
          tx.jobPosition.count({where:{id:{in:data.positionIds},status:"active"}}),
          tx.userAccount.count({where:{id:{in:data.accountIds},accountStatus:"active"}})
        ]);
        if(d!==data.departmentIds.length||p!==data.positionIds.length||a!==data.accountIds.length)
          throw new BadRequestException("Đối tượng áp dụng không còn hoạt động.");
      }
      const saved=old?await tx.absenceReason.update({where:{id:old.id,version},data:{
        ...(data??{active:false,archived:true}),updatedById:account,version:{increment:1}}}):
        await tx.absenceReason.create({data:{...data!,createdById:account}});
      const changedFields=(Object.keys(labels) as (keyof typeof labels)[]).filter(key=>JSON.stringify(old?.[key])!==JSON.stringify(saved[key])).map(key=>labels[key]);
      await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account?.employeeId,actorAccountId:account,
        entityId:saved.id,entityType:"AbsenceReason",action:prefix+action,...(old?{beforeValue:JSON.parse(JSON.stringify(old))}:{}),
        afterValue:JSON.parse(JSON.stringify({...saved,changedFields}))}});
      return {id:saved.id,version:saved.version};
    });
  }
}
