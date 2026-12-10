import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import { PrismaService } from "../../common/prisma/prisma.service";
import { pageArgs, paginated, sortArgs } from "../../common/pagination/list-query";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ATTENDANCE_READ_PERMISSIONS, ATTENDANCE_SETUP_PERMISSION } from "./automatic-attendance.permissions";
import { parseAutomaticDate } from "./automatic-attendance.service";
import { compileMealFormula,mealAttendanceCount,mealForAttendanceDay } from "./attendance-meal-formula";
import { calculationProgress } from "./attendance-timesheet.service";
import { attendanceTemplateBounds, attendanceTemplateSubjectsForPeriod } from "./attendance-template-rules";
import {ATTENDANCE_TEMPLATE_COLUMNS,parseTemplateViewerRules,templateDepartmentPath,templateViewerDepartmentIds} from "./attendance-template-columns";
import type { AttendanceTemplateDto, AttendanceTemplateQueryDto, AttendanceTemplateReportDto } from "./attendance-template.dto";
import {AttendanceRecalcService} from "./attendance-recalc.service";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import { localDate, zonedInstant, addDays } from "./engine/zoned-time";
import { datesBetween,resolveDayShift } from "../shifts/shift-resolver";
import {compileTemplateFormulas,evaluateTemplateFormulas,TEMPLATE_SOURCE_KEYWORDS} from "./attendance-template-formulas";
import {validateTemplateStandards,templateStandardFor} from "./attendance-template-standards";
import {effectivePlanDay,planPersonSelect} from "../shifts/assignment-plan";
import {loadAssignmentPlans} from "../shifts/assignment-plan-loader";
const person = { id:true, code:true, fullName:true, department:{select:{id:true,name:true}}, position:{select:{id:true,name:true}}, jobTitle:{select:{id:true,name:true}} } satisfies Prisma.EmployeeSelect;
@Injectable()
export class AttendanceTemplateService {
  private readonly logger=new Logger(AttendanceTemplateService.name);
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService, private readonly audit: AuditService, private readonly calculation: AttendanceCalculationService,private readonly recalc:AttendanceRecalcService) {}
  private visible(user: AuthenticatedUser): Prisma.AttendanceTemplateWhereInput {
    if (user.account?.adminRole === "system_admin") return {};
    return { OR: [{createdById:user.account?.id ?? ""},{viewerIds:{has:user.account?.employeeId ?? ""}}] };
  }
  async list(user: AuthenticatedUser, query: AttendanceTemplateQueryDto) {
    const base: Prisma.AttendanceTemplateWhereInput = { AND: [this.visible(user), query.q ? {name:{contains:query.q,mode:"insensitive"}} : {}, query.subjectMode ? {subjectMode:query.subjectMode} : {}] };
    const where: Prisma.AttendanceTemplateWhereInput = { AND:[base,query.status && query.status !== "all" ? {active:query.status==="active"} : {}] };
    const {skip,take}=pageArgs(query);
    const [items,total,active,inactive] = await Promise.all([
      this.prisma.attendanceTemplate.findMany({where,skip,take,orderBy:[sortArgs(query,["name","subjectMode","fromDay","effectiveFrom","active","createdAt"] as const,"createdAt"),{id:"asc"}]}), this.prisma.attendanceTemplate.count({where}),
      this.prisma.attendanceTemplate.count({where:{AND:[base,{active:true}]}}),this.prisma.attendanceTemplate.count({where:{AND:[base,{active:false}]}})
    ]);
    const accounts = await this.prisma.userAccount.findMany({where:{id:{in:[...new Set(items.map(x=>x.createdById))]}},select:{id:true,employee:{select:{fullName:true}}}});
    return {...paginated(items.map(x=>({...x,creatorName:accounts.find(a=>a.id===x.createdById)?.employee?.fullName ?? "—"})),total,query),counts:{active,inactive,all:active+inactive}};
  }
  async options(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user,[ATTENDANCE_SETUP_PERMISSION]);
    return {columns:ATTENDANCE_TEMPLATE_COLUMNS,formulaKeywords:TEMPLATE_SOURCE_KEYWORDS,scope:scope.level,people:await this.prisma.employee.findMany({where:this.scopes.employeeWhere(scope),select:person,orderBy:{code:"asc"}})};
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
    compileTemplateFormulas(input.formulaRows);
    const standardRules=validateTemplateStandards(input.standardRules);
    const {scope,people}=await this.options(user);
    const ids=new Set(people.map(x=>x.id));
    const viewerRules=parseTemplateViewerRules(input.viewerRules);
    const viewerIds=[...new Set(input.viewerRules?viewerRules.map(rule=>rule.employeeId):input.viewerIds)];
    if(viewerRules.length!==new Set(viewerRules.map(rule=>rule.employeeId)).size)throw new BadRequestException("Mỗi người xem chỉ được khai báo một lần.");
    if ([...input.employeeIds,...viewerIds].some(id=>!ids.has(id))) throw new ForbiddenException("Nhân sự không thuộc phạm vi được phép.");
    if (input.subjectMode==="list" && !input.employeeIds.length) throw new BadRequestException("Chọn ít nhất một nhân sự.");
    if (input.subjectMode==="criteria" && scope!=="company") throw new ForbiddenException("Cấu hình đối tượng động cần quyền quản lý toàn công ty.");
    const allowed=(key:"department"|"position"|"jobTitle",values:string[]) => values.every(id=>people.some(x=>x[key]?.id===id));
    if (!allowed("department",input.departmentIds)||!allowed("position",input.positionIds)||!allowed("jobTitle",input.jobTitleIds)) throw new BadRequestException("Điều kiện không hợp lệ.");
    if(standardRules.some(rule=>!allowed("department",rule.departmentIds)||!allowed("position",rule.positionIds)))throw new BadRequestException("Đối tượng công chuẩn không hợp lệ.");
    return {...input,name,effectiveFrom,effectiveTo,employeeIds:input.subjectMode==="list"?[...new Set(input.employeeIds)]:[],departmentIds:input.subjectMode==="criteria"?[...new Set(input.departmentIds)]:[],positionIds:input.subjectMode==="criteria"?[...new Set(input.positionIds)]:[],jobTitleIds:input.subjectMode==="criteria"?[...new Set(input.jobTitleIds)]:[],viewerIds,viewerRules:viewerRules as Prisma.InputJsonValue,displayColumns:[...new Set(input.displayColumns??[])],includeSecondary:input.includeSecondary??false,calculationFrom:input.calculationFrom??null,formulaRows:(input.formulaRows??[]).map(row=>({...row})) as Prisma.InputJsonValue,standardRules:standardRules.map(rule=>({...rule})) as Prisma.InputJsonValue};
  }
  private auditData(user:AuthenticatedUser,action:string,id:string,before:unknown,after:unknown) {
    const json=(value:unknown)=>value==null?Prisma.DbNull:JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue;
    return {...this.audit.contextFields(),actorId:user.account?.employeeId??null,action,entityType:"AttendanceTemplate",entityId:id,beforeValue:json(before),afterValue:json(after)};
  }
  async create(user:AuthenticatedUser,input:AttendanceTemplateDto) {
    const data=await this.validate(user,input);
    if(!user.account)throw new ForbiddenException();
    const saved=await this.prisma.$transaction(async tx=>{
      const row=await tx.attendanceTemplate.create({data:{...data,createdById:user.account!.id}});
      await tx.auditLog.create({data:this.auditData(user,"attendance_template.create",row.id,null,row)});
      return row;
    });
    await this.queueTemplateRecalc(user,saved);
    return saved;
  }
  async update(user:AuthenticatedUser,id:string,input:AttendanceTemplateDto) {
    const before=await this.existing(user,id,true);
    const data=await this.validate(user,{...input,displayColumns:input.displayColumns??before.displayColumns,includeSecondary:input.includeSecondary??before.includeSecondary,calculationFrom:input.calculationFrom===undefined?before.calculationFrom:input.calculationFrom,formulaRows:input.formulaRows??before.formulaRows as unknown as AttendanceTemplateDto["formulaRows"],standardRules:input.standardRules??before.standardRules as unknown as AttendanceTemplateDto["standardRules"],viewerRules:input.viewerRules??input.viewerIds.map(employeeId=>parseTemplateViewerRules(before.viewerRules).find(rule=>rule.employeeId===employeeId)??{employeeId,mode:"all"})});
    const saved=await this.prisma.$transaction(async tx=>{
      const row=await tx.attendanceTemplate.update({where:{id,updatedAt:before.updatedAt},data});
      await tx.auditLog.create({data:this.auditData(user,"attendance_template.update",id,before,row)});
      return row;
    });
    await this.queueTemplateRecalc(user,saved);
    return saved;
  }
  private async queueTemplateRecalc(user:AuthenticatedUser,template:Prisma.AttendanceTemplateGetPayload<Record<string,never>>){
    try{
    if(!template.active||!template.calculationFrom)return;
    const timezone=await this.calculation.timezone(),today=localDate(Date.now(),timezone);
    const from=[`${template.calculationFrom}-01`,template.effectiveFrom.toISOString().slice(0,10)].sort()[1];
    const to=[today,template.effectiveTo?.toISOString().slice(0,10)??today].sort()[0];
    if(from>to)return;
    const scope=await this.scopes.resolve(user,[ATTENDANCE_SETUP_PERMISSION]);
    const people=await this.prisma.employee.findMany({where:{AND:[this.scopes.employeeWhere(scope),attendanceTemplateSubjectsForPeriod(template,from,to)]},select:{id:true}});
    if(people.length)await this.recalc.request({from,to,employeeIds:people.map(p=>p.id),reason:"policy",requestedById:user.account?.id});
    }catch(error){this.logger.warn(`Template ${template.id} saved; recalculation could not start: ${error instanceof Error?error.message:error}`);}
  }
  async detail(user:AuthenticatedUser,id:string){return this.existing(user,id);}
  async setStatus(user:AuthenticatedUser,ids:string[],active:boolean){
    const rows=await Promise.all([...new Set(ids)].map(id=>this.existing(user,id,true)));
    return this.prisma.$transaction(async tx=>{
      const updated=[];
      for(const before of rows){
        const after=await tx.attendanceTemplate.update({where:{id:before.id,updatedAt:before.updatedAt},data:{active}});
        await tx.auditLog.create({data:this.auditData(user,"attendance_template.status",before.id,before,after)});
        updated.push(after);
      }
      return updated;
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  }
  async report(user:AuthenticatedUser,id:string,query:AttendanceTemplateReportDto) {
    const template=await this.existing(user,id);
    if(!template.active)throw new BadRequestException("Mẫu bảng công đã ngừng sử dụng.");
    const {from,to}=attendanceTemplateBounds(query.month,template);
    const timezone=await this.calculation.timezone();
    const today=localDate(Date.now(),timezone), dates=datesBetween(from,to);
    const scope=await this.scopes.resolve(user,ATTENDANCE_READ_PERMISSIONS);
    const departments=await this.prisma.department.findMany({select:{id:true,name:true,parentId:true,permissionStructure:true}});
    let viewerWhere:Prisma.EmployeeWhereInput={};
    if(user.account?.adminRole!=="system_admin"&&template.createdById!==user.account?.id){
      const rule=parseTemplateViewerRules(template.viewerRules).find(rule=>rule.employeeId===user.account?.employeeId);
      if(rule&&rule.mode!=="all"){
        const self=await this.prisma.employee.findUnique({where:{id:rule.employeeId},select:{departmentId:true}});
        viewerWhere={departmentId:{in:self?templateViewerDepartmentIds(self.departmentId,rule.mode,departments)??[]:[]}};
      }
    }
    const subjectWhere=attendanceTemplateSubjectsForPeriod(template,from,to);
    const where:Prisma.EmployeeWhereInput={AND:[this.scopes.employeeWhere(scope),viewerWhere,subjectWhere,
      {startDate:{lt:new Date(zonedInstant(addDays(to,1),0,timezone))}},
      {OR:[{endDate:null},{endDate:{gte:new Date(zonedInstant(from,0,timezone))}}]},
      query.q?{OR:[{code:{contains:query.q,mode:"insensitive"}},{fullName:{contains:query.q,mode:"insensitive"}}]}:{}]};
    const {skip,take}=pageArgs(query);
    const [people,total]=await Promise.all([this.prisma.employee.findMany({where,select:{...planPersonSelect,...person,department:{select:{id:true,name:true,defaultShiftId:true}}},skip,take,orderBy:[{code:"asc"},{id:"asc"}]}),this.prisma.employee.count({where})]);
    const results=await this.prisma.attendanceDay.findMany({where:{employeeId:{in:people.map(x=>x.id)},workDate:{gte:new Date(from),lte:new Date(to)}},select:{employeeId:true,workDate:true,shiftId:true,policySnapshot:true,flags:true,workUnits:true,paidLeaveUnits:true,workedMinutes:true,overtimeMinutes:true,status:true,lateMinutes:true,earlyMinutes:true}});
    const byDay=new Map(results.map(x=>[x.employeeId+":"+x.workDate.toISOString().slice(0,10),x]));
    const shiftFormula=compileMealFormula(template.mealShiftFormula,"shift"),overtimeFormula=compileMealFormula(template.mealOvertimeFormula,"overtime");
    const formulas=compileTemplateFormulas(template.formulaRows);
    const formulaColumns=formulas.filter(row=>row.scope==="MONTH"&&(scope.level==="self"?row.personal:row.company)).map(({scope,kind,key,label,result,description,displayLabel})=>({scope,kind,key,label:displayLabel?.trim()||label,result,description}));
    const standardRules=validateTemplateStandards(template.standardRules);
    const policy=standardRules.length?await this.calculation.getPolicy():null;
    const needsSchedule=standardRules.some(rule=>rule.mode==="scheduled_shifts"||/\bTOTAL_SHIFT\b/i.test(rule.expression));
    const [assignments,holidays,plans]=needsSchedule?await Promise.all([
      this.prisma.shiftAssignment.findMany({where:{employeeId:{in:people.map(p=>p.id)},date:{gte:new Date(from),lte:new Date(to)}},select:{employeeId:true,date:true,shiftId:true,updatedAt:true}}),
      this.prisma.holiday.findMany({where:{date:{gte:new Date(from),lte:new Date(to)}}}),loadAssignmentPlans(this.prisma,from,to)
    ]):[[],[],[]];
    const byAssignment=new Map(assignments.map(a=>[a.employeeId+":"+a.date.toISOString().slice(0,10),a]));
    const byHoliday=new Map(holidays.map(h=>[h.date.toISOString().slice(0,10),h]));
    const rows=people.map(employee=>{
      const cells=dates.map(date=>{
        const row=byDay.get(employee.id+":"+date);
        if(!row||date>today)return {date,result:null,meal:null,mealCount:null};
        const {policySnapshot,flags,...data}=row;
        const result={...data,workUnits:Number(row.workUnits),paidLeaveUnits:Number(row.paidLeaveUnits)};
        return {date,result,meal:mealForAttendanceDay({...result,policySnapshot,flags},shiftFormula,overtimeFormula),mealCount:mealAttendanceCount({...result,policySnapshot})};
      });
      const shiftCount=needsSchedule&&policy?dates.reduce((count,date)=>{
        if(date<localDate(employee.startDate.getTime(),timezone)||(employee.endDate&&date>localDate(employee.endDate.getTime(),timezone)))return count;
        const assignment=byAssignment.get(employee.id+":"+date),plan=effectivePlanDay(plans,employee,date,today,assignment,timezone);
        const resolved=resolveDayShift({date,assignment:plan?{shiftId:plan.shiftIds[0]??null}:assignment,departmentDefaultShiftId:employee.department.defaultShiftId,companyDefaultShiftId:policy.defaultShiftId,workWeekdays:policy.workWeekdays,holiday:byHoliday.get(date)});
        return count+(resolved.shiftId?(plan?.shiftIds.length??1):0);
      },0):0;
      const standard=templateStandardFor(standardRules,{departmentId:employee.department.id,positionId:employee.position?.id??null},dates,policy?.workWeekdays??[],shiftCount);
      const calculated=evaluateTemplateFormulas(formulas,dates.map(date=>({date,source:date<=today?byDay.get(employee.id+":"+date) as (typeof results)[number]??null:null})).map(cell=>({...cell,source:cell.source?{...cell.source,workUnits:Number(cell.source.workUnits),paidLeaveUnits:Number(cell.source.paidLeaveUnits)}:null})),dates,{shift:shiftFormula,overtime:overtimeFormula},{STANDARD_WORKDAY:standard?.units??null});
      if(standard?.issue)calculated.issues.push(standard.issue);
      const displayedCells=cells.map(cell=>{
        const output=calculated.days.find(day=>day.date===cell.date);
        const visibleValues=Object.fromEntries(formulaColumns.filter(column=>column.scope!=="MONTH").map(column=>[column.scope+"!"+column.key,output?.columns?.[column.scope+"!"+column.key]??null]));
        return {...cell,formulaValues:output?.values?{...visibleValues,...(formulas.some(row=>row.key==="CAL_WORKDAY"&&row.scope!=="MONTH")?{CAL_WORKDAY:output.values.CAL_WORKDAY}:{} )}:null,...(formulas.some(row=>row.key==="CAL_MEALDAY")&&output?.meal?{meal:{...output.meal,issue:output.meal.total===null?"Thiếu dữ liệu hoặc lỗi công thức công ăn.":null}}:{})};
      });
      const sum=(get:(cell:typeof displayedCells[number])=>number)=>Math.round(displayedCells.reduce((value,cell)=>value+get(cell),0)*100)/100;
      const path=templateDepartmentPath(employee.department?.id??"",departments);
      const aggregates={standardUnits:standard?.units??null,lateDays:sum(cell=>cell.result?.lateMinutes?1:0),earlyDays:sum(cell=>cell.result?.earlyMinutes?1:0),missingDays:sum(cell=>["missing_checkin","missing_checkout"].includes(cell.result?.status??"")?1:0),absentDays:sum(cell=>cell.result?.status==="absent"?1:0),daysOff:sum(cell=>cell.result?.status==="day_off"?1:0),workUnits:sum(cell=>cell.result?.workUnits??0),actualUnits:sum(cell=>cell.result?.workUnits??0),workedHours:sum(cell=>(cell.result?.workedMinutes??0)/60),overtimeHours:sum(cell=>(cell.result?.overtimeMinutes??0)/60),mealUnits:displayedCells.some(cell=>cell.meal&&cell.meal.total===null)?null:sum(cell=>cell.meal?.total??0)};
      const mealTotals={shift:displayedCells.some(cell=>cell.meal&&cell.meal.shift===null)?null:sum(cell=>cell.meal?.shift??0),overtime:displayedCells.some(cell=>cell.meal&&cell.meal.overtime===null)?null:sum(cell=>cell.meal?.overtime??0),total:aggregates.mealUnits};
      const formulaValues=Object.fromEntries(formulaColumns.filter(column=>column.scope==="MONTH").map(column=>[column.key,calculated.month[column.key]??null]));
      return {employee:{id:employee.id,code:employee.code,fullName:employee.fullName,department:{id:employee.department?.id,name:employee.department?.name},position:employee.position,jobTitle:employee.jobTitle},departmentParent:path.length>1?path[path.length-2].name:"",departmentFull:path.map(department=>department.name).join(" / "),cells:displayedCells,aggregates,mealTotals,formulaValues,formulaIssues:calculated.issues,totalUnits:formulas.some(row=>row.key==="CAL_WORKDAY")?calculated.month.CAL_WORKDAY as number|null:Math.round(cells.reduce((sum,x)=>sum+(x.result?x.result.workUnits+x.result.paidLeaveUnits:0),0)*100)/100};
    });
    // AT-57: "Tiến trình tính công" for the people on this page, as on the company board.
    const last=to<today?to:today;
    const expected=last<from?0:people.reduce((sum,employee)=>{const start=[from,localDate(employee.startDate.getTime(),timezone)].sort()[1],end=employee.endDate?[last,localDate(employee.endDate.getTime(),timezone)].sort()[0]:last;return sum+(end>=start?datesBetween(start,end).length:0);},0);
    const pending=await this.prisma.attendanceRecalcJob.count({where:{status:{in:["queued","running"]},from:{lte:new Date(to)},to:{gte:new Date(from)}}});
    const progress=calculationProgress(expected,results.filter(row=>row.workDate.toISOString().slice(0,10)<=last).length,pending>0);
    return {...paginated(rows,total,query),template,formulaColumns,from,to,today,dates,progress};
  }
}
