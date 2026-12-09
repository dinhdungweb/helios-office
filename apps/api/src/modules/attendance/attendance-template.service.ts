import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { pageArgs, paginated } from "../../common/pagination/list-query";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ATTENDANCE_READ_PERMISSIONS, ATTENDANCE_SETUP_PERMISSION } from "./automatic-attendance.permissions";
import { parseAutomaticDate } from "./automatic-attendance.service";
import { compileMealFormula,mealForAttendanceDay } from "./attendance-meal-formula";
import { attendanceTemplateBounds, attendanceTemplateSubjects } from "./attendance-template-rules";
import type { AttendanceTemplateDto, AttendanceTemplateQueryDto, AttendanceTemplateReportDto } from "./attendance-template.dto";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import { localDate, zonedInstant, addDays } from "./engine/zoned-time";
import { datesBetween } from "../shifts/shift-resolver";
const person = { id:true, code:true, fullName:true, department:{select:{id:true,name:true}}, position:{select:{id:true,name:true}}, jobTitle:{select:{id:true,name:true}} } satisfies Prisma.EmployeeSelect;
@Injectable()
export class AttendanceTemplateService {
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService, private readonly audit: AuditService, private readonly calculation: AttendanceCalculationService) {}
  private visible(user: AuthenticatedUser): Prisma.AttendanceTemplateWhereInput {
    if (user.account?.adminRole === "system_admin") return {};
    return { OR: [{createdById:user.account?.id ?? ""},{viewerIds:{has:user.account?.employeeId ?? ""}}] };
  }
  async list(user: AuthenticatedUser, query: AttendanceTemplateQueryDto) {
    const base: Prisma.AttendanceTemplateWhereInput = { AND: [this.visible(user), query.q ? {name:{contains:query.q,mode:"insensitive"}} : {}] };
    const where: Prisma.AttendanceTemplateWhereInput = { AND:[base,query.status && query.status !== "all" ? {active:query.status==="active"} : {}] };
    const {skip,take}=pageArgs(query);
    const [items,total,active,inactive] = await Promise.all([
      this.prisma.attendanceTemplate.findMany({where,skip,take,orderBy:[{createdAt:"desc"},{id:"asc"}]}), this.prisma.attendanceTemplate.count({where}),
      this.prisma.attendanceTemplate.count({where:{AND:[base,{active:true}]}}),this.prisma.attendanceTemplate.count({where:{AND:[base,{active:false}]}})
    ]);
    const accounts = await this.prisma.userAccount.findMany({where:{id:{in:[...new Set(items.map(x=>x.createdById))]}},select:{id:true,employee:{select:{fullName:true}}}});
    return {...paginated(items.map(x=>({...x,creatorName:accounts.find(a=>a.id===x.createdById)?.employee?.fullName ?? "—"})),total,query),counts:{active,inactive,all:active+inactive}};
  }
  async options(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user,[ATTENDANCE_SETUP_PERMISSION]);
    return {scope:scope.level,people:await this.prisma.employee.findMany({where:this.scopes.employeeWhere(scope),select:person,orderBy:{code:"asc"}})};
  }
  private async existing(user: AuthenticatedUser,id:string,write=false) {
    const row=await this.prisma.attendanceTemplate.findFirst({where:{AND:[{id},this.visible(user)]}});
    if (!row) throw new NotFoundException("Không tìm thấy mẫu bảng công.");
    if (write && user.account?.adminRole!=="system_admin" && row.createdById!==user.account?.id) throw new ForbiddenException("Chỉ người tạo hoặc quản trị hệ thống được sửa mẫu.");
    return row;
  }
  private async validate(user:AuthenticatedUser,input:AttendanceTemplateDto) {
    const name=input.name.trim(),effectiveFrom=parseAutomaticDate(input.effectiveFrom),effectiveTo=parseAutomaticDate(input.effectiveTo);
    if (!name || !effectiveFrom || (effectiveTo&&effectiveTo<effectiveFrom) || (!input.endNextMonth&&input.toDay<input.fromDay)) throw new BadRequestException("Tên, chu kỳ hoặc thời gian hiệu lực không hợp lệ.");
    compileMealFormula(input.mealShiftFormula,"shift");
    compileMealFormula(input.mealOvertimeFormula,"overtime");
    const {scope,people}=await this.options(user);
    const ids=new Set(people.map(x=>x.id));
    if ([...input.employeeIds,...input.viewerIds].some(id=>!ids.has(id))) throw new ForbiddenException("Nhân sự không thuộc phạm vi được phép.");
    if (input.subjectMode==="list" && !input.employeeIds.length) throw new BadRequestException("Chọn ít nhất một nhân sự.");
    if (input.subjectMode==="criteria" && scope!=="company") throw new ForbiddenException("Cấu hình đối tượng động cần quyền quản lý toàn công ty.");
    const allowed=(key:"department"|"position"|"jobTitle",values:string[]) => values.every(id=>people.some(x=>x[key]?.id===id));
    if (!allowed("department",input.departmentIds)||!allowed("position",input.positionIds)||!allowed("jobTitle",input.jobTitleIds)) throw new BadRequestException("Điều kiện không hợp lệ.");
    return {...input,name,effectiveFrom,effectiveTo,employeeIds:input.subjectMode==="list"?[...new Set(input.employeeIds)]:[],departmentIds:input.subjectMode==="criteria"?[...new Set(input.departmentIds)]:[],positionIds:input.subjectMode==="criteria"?[...new Set(input.positionIds)]:[],jobTitleIds:input.subjectMode==="criteria"?[...new Set(input.jobTitleIds)]:[],viewerIds:[...new Set(input.viewerIds)]};
  }
  private auditData(user:AuthenticatedUser,action:string,id:string,before:unknown,after:unknown) {
    const json=(value:unknown)=>value==null?Prisma.DbNull:JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
    return {...this.audit.contextFields(),actorId:user.account?.employeeId??null,action,entityType:"AttendanceTemplate",entityId:id,beforeValue:json(before),afterValue:json(after)};
  }
  async create(user:AuthenticatedUser,input:AttendanceTemplateDto) {
    const data=await this.validate(user,input);
    if(!user.account)throw new ForbiddenException();
    return this.prisma.$transaction(async tx=>{
      const row=await tx.attendanceTemplate.create({data:{...data,createdById:user.account!.id}});
      await tx.auditLog.create({data:this.auditData(user,"attendance_template.create",row.id,null,row)});
      return row;
    });
  }
  async update(user:AuthenticatedUser,id:string,input:AttendanceTemplateDto) {
    const before=await this.existing(user,id,true),data=await this.validate(user,input);
    return this.prisma.$transaction(async tx=>{
      const row=await tx.attendanceTemplate.update({where:{id,updatedAt:before.updatedAt},data});
      await tx.auditLog.create({data:this.auditData(user,"attendance_template.update",id,before,row)});
      return row;
    });
  }
  async report(user:AuthenticatedUser,id:string,query:AttendanceTemplateReportDto) {
    const template=await this.existing(user,id);
    if(!template.active)throw new BadRequestException("Mẫu bảng công đã ngừng sử dụng.");
    const {from,to}=attendanceTemplateBounds(query.month,template);
    const timezone=await this.calculation.timezone();
    const today=localDate(Date.now(),timezone), dates=datesBetween(from,to);
    const scope=await this.scopes.resolve(user,ATTENDANCE_READ_PERMISSIONS);
    const where:Prisma.EmployeeWhereInput={AND:[this.scopes.employeeWhere(scope),attendanceTemplateSubjects(template),
      {startDate:{lt:new Date(zonedInstant(addDays(to,1),0,timezone))}},
      {OR:[{endDate:null},{endDate:{gte:new Date(zonedInstant(from,0,timezone))}}]},
      query.q?{OR:[{code:{contains:query.q,mode:"insensitive"}},{fullName:{contains:query.q,mode:"insensitive"}}]}:{}]};
    const {skip,take}=pageArgs(query);
    const [people,total]=await Promise.all([this.prisma.employee.findMany({where,select:{...person,startDate:true,endDate:true},skip,take,orderBy:[{code:"asc"},{id:"asc"}]}),this.prisma.employee.count({where})]);
    const results=await this.prisma.attendanceDay.findMany({where:{employeeId:{in:people.map(x=>x.id)},workDate:{gte:new Date(from),lte:new Date(to)}},select:{employeeId:true,workDate:true,shiftId:true,policySnapshot:true,flags:true,workUnits:true,paidLeaveUnits:true,workedMinutes:true,overtimeMinutes:true,status:true,lateMinutes:true,earlyMinutes:true}});
    const byDay=new Map(results.map(x=>[x.employeeId+":"+x.workDate.toISOString().slice(0,10),x]));
    const shiftFormula=compileMealFormula(template.mealShiftFormula,"shift"),overtimeFormula=compileMealFormula(template.mealOvertimeFormula,"overtime");
    const rows=people.map(employee=>{
      const cells=dates.map(date=>{
        const row=byDay.get(employee.id+":"+date);
        if(!row||date>today)return {date,result:null,meal:null};
        const {policySnapshot,flags,...data}=row;
        const result={...data,workUnits:Number(row.workUnits),paidLeaveUnits:Number(row.paidLeaveUnits)};
        return {date,result,meal:mealForAttendanceDay({...result,policySnapshot,flags},shiftFormula,overtimeFormula)};
      });
      return {employee,cells,totalUnits:Math.round(cells.reduce((sum,x)=>sum+(x.result?x.result.workUnits+x.result.paidLeaveUnits:0),0)*100)/100};
    });
    return {...paginated(rows,total,query),template,from,to,today,dates};
  }
}
