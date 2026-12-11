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
import { calculationProgress,splitSegments,type SplitChange } from "./attendance-timesheet.service";
import { attendanceTemplateBounds, attendanceTemplateSubjectsForPeriod } from "./attendance-template-rules";
import {TEMPLATE_FILTER_FIELDS,validTemplateFilter} from "./attendance-template-filters";
import {ATTENDANCE_TEMPLATE_COLUMNS,parseTemplateViewerRules,templateDepartmentPath,templateViewerDepartmentIds} from "./attendance-template-columns";
import type { AttendanceTemplateDto, AttendanceTemplateQueryDto, AttendanceTemplateReportDto } from "./attendance-template.dto";
import {AttendanceRecalcService} from "./attendance-recalc.service";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import { localDate, zonedInstant, addDays } from "./engine/zoned-time";
import { datesBetween,resolveDayShift } from "../shifts/shift-resolver";
import {compileTemplateFormulas,evaluateTemplateFormulas,TEMPLATE_SOURCE_KEYWORDS,EXTRA_TEMPLATE_SCOPES} from "./attendance-template-formulas";
import {validateTemplateStandards,templateStandardFor} from "./attendance-template-standards";
import {effectivePlanDay,planPersonSelect} from "../shifts/assignment-plan";
import {loadAssignmentPlans} from "../shifts/assignment-plan-loader";
import {loadTemplateExtraSources} from "./attendance-template-extra-sources";
import {loadTimesheetLeave} from "./timesheet-leave";
import {readOvertimePolicy} from "../attendance-requests/overtime-compensation.service";
import {requiredMinutesFor} from "../shifts/shift-rules";
import {templateDisplay,templateDisplayCell,templateRound,dailyOvertimeLimit} from "./attendance-template-report-settings";
import {attendanceTabFilterWhere,parseAttendanceTabFilter} from "./attendance-tab-filter";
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
    const rows=await this.prisma.employee.findMany({where:this.scopes.employeeWhere(scope),select:{...person,attendanceCode:true,status:true,employeeType:true,managerId:true,startDate:true,officialStartDate:true,endDate:true,createdAt:true,updatedAt:true,department:{select:{id:true,name:true,businessUnit:true,departmentType:true}},jobTitle:{select:{id:true,name:true,level:{select:{id:true,name:true}}}}},orderBy:{code:"asc"}});
    const scopedPeople=new Map(rows.map(row=>[row.id,row]));
    const calendar=(date:Date|null|undefined)=>date?.toISOString().slice(0,10)??null;
    const timestamp=(date:Date|undefined)=>date?localDate(date.getTime(),"Asia/Ho_Chi_Minh"):null;
    const people=rows.map(row=>({id:row.id,code:row.code,fullName:row.fullName,department:{id:row.department.id,name:row.department.name},position:row.position,jobTitle:row.jobTitle?{id:row.jobTitle.id,name:row.jobTitle.name}:null,
      filterValues:{attendanceCode:row.attendanceCode??null,status:row.status??null,employeeType:row.employeeType??null,manager:row.managerId&&scopedPeople.has(row.managerId)?row.managerId:null,businessUnit:row.department.businessUnit??null,departmentType:row.department.departmentType??null,jobLevel:row.jobTitle?.level?.id??null,startDate:calendar(row.startDate),officialStartDate:calendar(row.officialStartDate),endDate:calendar(row.endDate),createdAt:timestamp(row.createdAt),updatedAt:timestamp(row.updatedAt)},
      filterLabels:{jobLevel:row.jobTitle?.level?.name??null,manager:row.managerId?scopedPeople.get(row.managerId)?.fullName??null:null}}));
    return {columns:ATTENDANCE_TEMPLATE_COLUMNS,formulaKeywords:TEMPLATE_SOURCE_KEYWORDS,scope:scope.level,people};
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
    if(input.subjectMode==="criteria"&&input.criteriaGroups&&input.criteriaGroups.length===0&&!input.departmentIds.length&&!input.positionIds.length&&!input.jobTitleIds.length)throw new BadRequestException("Chọn ít nhất một điều kiện đối tượng áp dụng.");
    const criteriaGroups=(input.criteriaGroups??[]).map(group=>({conditions:group.conditions.map(condition=>({...condition,ids:TEMPLATE_FILTER_FIELDS[condition.field]==="catalog"?[...new Set(condition.ids)]:condition.ids.map(value=>value.trim())}))}));
    if(criteriaGroups.some(group=>!group.conditions.length||group.conditions.some(condition=>{
      if(!validTemplateFilter(condition))return true;
      if(TEMPLATE_FILTER_FIELDS[condition.field]!=="catalog"||condition.field==="status")return false;
      if(condition.field==="department"||condition.field==="position"||condition.field==="jobTitle")return !allowed(condition.field,condition.ids);
      // Catalog IDs must exist in the scoped options; text/date values are validated by their own operators.
      const field=condition.field as keyof (typeof people)[number]["filterValues"];
      return !condition.ids.every(id=>people.some(person=>person.filterValues[field]===id));
    })))throw new BadRequestException("Nhóm điều kiện không hợp lệ.");
    if(standardRules.some(rule=>!allowed("department",rule.departmentIds)||!allowed("position",rule.positionIds)))throw new BadRequestException("Đối tượng công chuẩn không hợp lệ.");
    return {...input,name,effectiveFrom,effectiveTo,criteriaGroups:(input.subjectMode==="criteria"?criteriaGroups:[]) as Prisma.InputJsonValue,employeeIds:input.subjectMode==="list"?[...new Set(input.employeeIds)]:[],departmentIds:input.subjectMode==="criteria"?[...new Set(input.departmentIds)]:[],positionIds:input.subjectMode==="criteria"?[...new Set(input.positionIds)]:[],jobTitleIds:input.subjectMode==="criteria"?[...new Set(input.jobTitleIds)]:[],viewerIds,viewerRules:viewerRules as Prisma.InputJsonValue,displayColumns:[...new Set(input.displayColumns??[])],includeSecondary:input.includeSecondary??false,calculationFrom:input.calculationFrom??null,formulaRows:(input.formulaRows??[]).map(row=>({...row})) as Prisma.InputJsonValue,standardRules:standardRules.map(rule=>({...rule})) as Prisma.InputJsonValue};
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
    const data=await this.validate(user,{...input,displayColumns:input.displayColumns??before.displayColumns,includeSecondary:input.includeSecondary??before.includeSecondary,calculationFrom:input.calculationFrom===undefined?before.calculationFrom:input.calculationFrom,formulaRows:input.formulaRows??before.formulaRows as unknown as AttendanceTemplateDto["formulaRows"],standardRules:input.standardRules??before.standardRules as unknown as AttendanceTemplateDto["standardRules"],criteriaGroups:input.criteriaGroups??(Array.isArray(before.criteriaGroups)&&before.criteriaGroups.length?before.criteriaGroups as unknown as AttendanceTemplateDto["criteriaGroups"]:undefined),viewerRules:input.viewerRules??input.viewerIds.map(employeeId=>parseTemplateViewerRules(before.viewerRules).find(rule=>rule.employeeId===employeeId)??{employeeId,mode:"all"})});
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
    const departments=await this.prisma.department.findMany({select:{id:true,name:true,code:true,parentId:true,permissionStructure:true,defaultShiftId:true}});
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
      query.q?{OR:[{code:{contains:query.q,mode:"insensitive"}},{fullName:{contains:query.q,mode:"insensitive"}}]}:{},
      attendanceTabFilterWhere(parseAttendanceTabFilter(query.filter),departments)]};
    const {skip,take}=pageArgs(query);
    const [people,total]=await Promise.all([this.prisma.employee.findMany({where,select:{...planPersonSelect,...person,department:{select:{id:true,name:true,defaultShiftId:true}}},skip,take,orderBy:[{code:"asc"},{id:"asc"}]}),this.prisma.employee.count({where})]);
    const results=await this.prisma.attendanceDay.findMany({where:{employeeId:{in:people.map(x=>x.id)},workDate:{gte:new Date(from),lte:new Date(to)}},select:{employeeId:true,workDate:true,shiftId:true,policySnapshot:true,flags:true,workUnits:true,paidLeaveUnits:true,workedMinutes:true,overtimeMinutes:true,status:true,lateMinutes:true,earlyMinutes:true}});
    const byDay=new Map(results.map(x=>[x.employeeId+":"+x.workDate.toISOString().slice(0,10),x]));
    const shiftFormula=compileMealFormula(template.mealShiftFormula,"shift"),overtimeFormula=compileMealFormula(template.mealOvertimeFormula,"overtime");
    const formulas=compileTemplateFormulas(template.formulaRows);
    const extraScopes=new Set(formulas.flatMap(row=>[row.scope,...row.ranges.map(range=>range.scope)]).filter(scope=>(EXTRA_TEMPLATE_SCOPES as readonly string[]).includes(scope)));
    const extraRows=await loadTemplateExtraSources(this.prisma,people.map(p=>p.id),from,to,today,timezone,extraScopes);
    const formulaColumns=formulas.filter(row=>row.scope==="MONTH"&&(scope.level==="self"?row.personal:row.company)).map(({scope,kind,key,label,result,description,displayLabel})=>({scope,kind,key,label:displayLabel?.trim()||label,result,description}));
    const standardRules=validateTemplateStandards(template.standardRules);
    const policy=await this.calculation.getPolicy();
    const display=templateDisplay(template.displayMode,policy?.timesheetDisplay);
    const split=template.splitMode==="organization"?["department_position"]:template.splitMode==="position_salary"?["salary"]:template.splitMode==="contract"?["contract"]:[];
    const ids=people.map(p=>p.id);
    const columns=template.displayColumns??[];
    const needsLeave=columns.includes("annualLeaveUnits")||columns.includes("compensatoryUnits");
    const [leave,compPolicy,contracts]=await Promise.all([
      needsLeave&&ids.length?loadTimesheetLeave(this.prisma,ids,from,to,timezone):null,
      columns.includes("compensatoryUnits")?readOvertimePolicy(this.prisma):null,
      columns.includes("workplace")&&ids.length?this.prisma.contract.findMany({where:{employeeId:{in:ids},startDate:{lte:new Date(to)},AND:[{OR:[{endDate:null},{endDate:{gte:new Date(from)}}]},{OR:[{terminatedAt:null},{terminatedAt:{gte:new Date(from)}}]}]},select:{employeeId:true,startDate:true,endDate:true,terminatedAt:true,workplaceId:true,appendices:{where:{effectiveFrom:{lte:new Date(to)}},select:{effectiveFrom:true,effectiveTo:true,changes:true},orderBy:{effectiveFrom:"desc"}}},orderBy:{startDate:"desc"}}):[]
    ]);
    const compType=compPolicy?await this.prisma.leaveType.findUnique({where:{id:compPolicy.leaveTypeId},select:{code:true}}):null;
    const workplaceIds=[...new Set(contracts.flatMap(c=>[c.workplaceId,...c.appendices.map(a=>{const v=(a.changes as {workplaceId?:unknown}|null)?.workplaceId;return typeof v==="string"?v:null;})].filter((id):id is string=>Boolean(id))))];
    const workplaceNames=new Map((workplaceIds.length?await this.prisma.workplace.findMany({where:{id:{in:workplaceIds}},select:{id:true,name:true}}):[]).map(w=>[w.id,w.name]));
    const [historyRows,shiftRows,annualRows]=await Promise.all([
      split.length&&ids.length?this.prisma.employeeWorkHistory.findMany({where:{employeeId:{in:ids},effectiveDate:{gt:new Date(from),lte:new Date(to)}},orderBy:[{effectiveDate:"asc"},{createdAt:"asc"}],select:{employeeId:true,kind:true,effectiveDate:true,before:true,after:true}}):[],
      (display==="work_total"||columns.includes("overtimeUnits")||template.overtimeDailyLimit&&template.overtimeDailyLimit!=="default")&&ids.length?this.prisma.shift.findMany():[],
      template.overtimeAnnualLimit&&ids.length&&from<=today?this.prisma.attendanceDay.findMany({where:{employeeId:{in:ids},workDate:{gte:new Date(from.slice(0,4)+"-01-01"),lte:new Date(to<today?to:today)},overtimeMinutes:{gt:0}},select:{employeeId:true,workDate:true,overtimeMinutes:true}}):[]
    ]);
    const history=new Map<string,SplitChange[]>();
    for(const row of historyRows)history.set(row.employeeId,[...(history.get(row.employeeId)??[]),{date:row.effectiveDate.toISOString().slice(0,10),kind:row.kind,before:row.before as SplitChange["before"],after:row.after as SplitChange["after"]}]);
    const shifts=new Map(shiftRows.map(shift=>[shift.id,shift]));
    const annual=new Map<string,number>();
    for(const row of annualRows){const key=row.employeeId+":"+row.workDate.getUTCFullYear();annual.set(key,(annual.get(key)??0)+row.overtimeMinutes);}
    const dayShiftInfo=(row:(typeof results)[number])=>{
      const snapshot=row.policySnapshot as {shiftParts?:{shiftId:string}[]}|null;
      const partIds=snapshot?.shiftParts?.length?snapshot.shiftParts.map(part=>part.shiftId):row.shiftId?[row.shiftId]:[];
      const resolved=partIds.map(id=>shifts.get(id));
      if(!partIds.length||resolved.some(shift=>!shift))return null;
      return {minutes:resolved.reduce((sum,shift)=>sum+requiredMinutesFor(shift!),0),units:resolved.reduce((sum,shift)=>sum+Number(shift!.workUnits),0)};
    };
    const needsSchedule=columns.includes("scheduledShiftCount")||standardRules.some(rule=>rule.mode==="scheduled_shifts"||/\bTOTAL_SHIFT\b/i.test(rule.expression));
    const [assignments,holidays,plans]=needsSchedule?await Promise.all([
      this.prisma.shiftAssignment.findMany({where:{employeeId:{in:people.map(p=>p.id)},date:{gte:new Date(from),lte:new Date(to)}},select:{employeeId:true,date:true,shiftId:true,updatedAt:true}}),
      this.prisma.holiday.findMany({where:{date:{gte:new Date(from),lte:new Date(to)}}}),loadAssignmentPlans(this.prisma,from,to)
    ]):[[],[],[]];
    const byAssignment=new Map(assignments.map(a=>[a.employeeId+":"+a.date.toISOString().slice(0,10),a]));
    const byHoliday=new Map(holidays.map(h=>[h.date.toISOString().slice(0,10),h]));
    const rows=people.flatMap(employee=>{
      const segments=splitSegments(from,to,history.get(employee.id)??[],split,{department:employee.department,position:employee.position});
      return (segments.length>1?segments:[null]).map(segment=>{
      const rowDates=segment?dates.filter(date=>date>=segment.from&&date<=segment.to):dates;
      const rowDepartment=segment?.department??employee.department,rowPosition=segment?segment.position:employee.position;
      const cells=rowDates.map(date=>{
        const row=byDay.get(employee.id+":"+date);
        if(!row||date>today)return {date,result:null,meal:null,mealCount:null};
        const {policySnapshot,flags,...data}=row;
        const result={...data,workUnits:Number(row.workUnits),paidLeaveUnits:Number(row.paidLeaveUnits)};
        return {date,result,meal:mealForAttendanceDay({...result,policySnapshot,flags},shiftFormula,overtimeFormula),mealCount:mealAttendanceCount({...result,policySnapshot})};
      });
      const shiftCount=needsSchedule&&policy?rowDates.reduce((count,date)=>{
        if(date<localDate(employee.startDate.getTime(),timezone)||(employee.endDate&&date>localDate(employee.endDate.getTime(),timezone)))return count;
        const assignment=byAssignment.get(employee.id+":"+date),plan=effectivePlanDay(plans,employee,date,today,assignment,timezone);
        const resolved=resolveDayShift({date,assignment:plan?{shiftId:plan.shiftIds[0]??null}:assignment,departmentDefaultShiftId:rowDepartment.id===employee.department.id?employee.department.defaultShiftId:departments.find(d=>d.id===rowDepartment.id)?.defaultShiftId??null,companyDefaultShiftId:policy.defaultShiftId,workWeekdays:policy.workWeekdays,holiday:byHoliday.get(date)});
        return count+(resolved.shiftId?(plan?.shiftIds.length??1):0);
      },0):0;
      const applicableStandard=standardRules.filter(rule=>(!rule.departmentIds.length||rule.departmentIds.includes(rowDepartment.id))&&(!rule.positionIds.length||Boolean(rowPosition&&rule.positionIds.includes(rowPosition.id)))).sort((a,b)=>(Number(Boolean(b.departmentIds.length))*2+Number(Boolean(b.positionIds.length)))-(Number(Boolean(a.departmentIds.length))*2+Number(Boolean(a.positionIds.length))))[0];
      const standard=segment&&applicableStandard&&(applicableStandard.mode.startsWith("start_")||applicableStandard.mode.startsWith("end_")||applicableStandard.mode==="cycle_sunday_adjustment")?{units:null,issue:"Công chuẩn toàn tháng/trừ n ngày chưa có cách phân bổ khi tách dòng; chọn công chuẩn theo kỳ/ca hoặc không tách dòng."}:templateStandardFor(standardRules,{departmentId:rowDepartment.id,positionId:rowPosition?.id??null},rowDates,policy?.workWeekdays??[],shiftCount);
      const calculated=evaluateTemplateFormulas(formulas,rowDates.map(date=>({date,source:date<=today?byDay.get(employee.id+":"+date) as (typeof results)[number]??null:null})).map(cell=>({...cell,source:cell.source?{...cell.source,workUnits:Number(cell.source.workUnits),paidLeaveUnits:Number(cell.source.paidLeaveUnits)}:null})),rowDates,{shift:shiftFormula,overtime:overtimeFormula},{STANDARD_WORKDAY:standard?.units??null},extraRows.get(employee.id));
      if(standard?.issue)calculated.issues.push(standard.issue);
      const overtimeIssues:string[]=[];
      const displayedCells=cells.map(cell=>{
        const output=calculated.days.find(day=>day.date===cell.date);
        const visibleValues=Object.fromEntries(formulaColumns.filter(column=>column.scope!=="MONTH").map(column=>[column.scope+"!"+column.key,output?.columns?.[column.scope+"!"+column.key]??null]));
        const source=byDay.get(employee.id+":"+cell.date);
        const info=source&&cell.result?dayShiftInfo(source):null;
        const approved=cell.result?.overtimeMinutes??0;
        const rounding=template.roundingStep??0;
        const customWork=formulas.some(row=>row.key==="CAL_WORKDAY"&&row.scope!=="MONTH");
        const units=customWork?(typeof output?.values?.CAL_WORKDAY==="number"?output.values.CAL_WORKDAY:null):cell.result?cell.result.workUnits+cell.result.paidLeaveUnits:null;
        const fallbackShift=policy?.defaultShiftId?shifts.get(policy.defaultShiftId):undefined;
        const fallbackMinutes=fallbackShift?requiredMinutesFor(fallbackShift):0;
        const ratio=info&&info.minutes>0?info.units/info.minutes:!source?.shiftId&&fallbackShift&&fallbackMinutes>0?Number(fallbackShift.workUnits)/fallbackMinutes:null;
        const overtimeUnits=approved===0?0:ratio!==null?approved*ratio:null;
        const limit=dailyOvertimeLimit(template.overtimeDailyLimit,info?.minutes??0);
        if(approved>0&&template.overtimeDailyLimit&&template.overtimeDailyLimit!=="default"){
          if(limit===null)overtimeIssues.push(cell.date+": chưa đủ dữ liệu ca để đối chiếu hạn mức tăng ca.");
          else if(approved>limit)overtimeIssues.push(cell.date+": "+approved+" phút tăng ca, vượt ngưỡng "+limit+" phút.");
        }
        const displayValue=cell.result?templateDisplayCell(display,units,cell.result.workedMinutes,approved,overtimeUnits,rounding):null;
        return {...cell,displayValue,overtimeUnits,formulaValues:output?.values?{...visibleValues,...(formulas.some(row=>row.key==="CAL_WORKDAY"&&row.scope!=="MONTH")?{CAL_WORKDAY:output.values.CAL_WORKDAY}:{} )}:null,...(formulas.some(row=>row.key==="CAL_MEALDAY")&&output?.meal?{meal:{...output.meal,issue:output.meal.total===null?"Thiếu dữ liệu hoặc lỗi công thức công ăn.":null}}:{})};
      });
      const sum=(get:(cell:typeof displayedCells[number])=>number)=>Math.round(displayedCells.reduce((value,cell)=>value+get(cell),0)*100)/100;
      const path=templateDepartmentPath(rowDepartment.id,departments);
      const workplaceDate=segment?.to??to;
      const contract=contracts.find(c=>c.employeeId===employee.id&&c.startDate.toISOString().slice(0,10)<=workplaceDate&&(!c.endDate||c.endDate.toISOString().slice(0,10)>=workplaceDate)&&(!c.terminatedAt||c.terminatedAt.toISOString().slice(0,10)>=workplaceDate));
      const appendix=contract?.appendices.find(a=>a.effectiveFrom.toISOString().slice(0,10)<=workplaceDate&&(!a.effectiveTo||a.effectiveTo.toISOString().slice(0,10)>=workplaceDate)&&a.changes&&typeof a.changes==="object"&&"workplaceId" in a.changes);
      const workplaceId=appendix?(appendix.changes as {workplaceId?:string|null}).workplaceId:contract?.workplaceId;
      const leaveUnits=(code:string)=>Number(rowDates.reduce((sum,date)=>sum+(leave?.byDay.get(employee.id+":"+date)??[]).filter(item=>item.code===code).reduce((s,item)=>s+item.units,0),0).toFixed(2));
      const aggregates={scheduledShiftCount:columns.includes("scheduledShiftCount")?shiftCount:null,annualLeaveUnits:leave?leaveUnits("annual"):null,compensatoryUnits:leave&&compType?leaveUnits(compType.code):null,overtimeUnits:displayedCells.some(cell=>cell.result&&cell.overtimeUnits===null)?null:sum(cell=>cell.overtimeUnits??0),standardUnits:standard?.units??null,lateDays:sum(cell=>cell.result?.lateMinutes?1:0),earlyDays:sum(cell=>cell.result?.earlyMinutes?1:0),missingDays:sum(cell=>["missing_checkin","missing_checkout"].includes(cell.result?.status??"")?1:0),absentDays:sum(cell=>cell.result?.status==="absent"?1:0),daysOff:sum(cell=>cell.result?.status==="day_off"?1:0),workUnits:sum(cell=>cell.result?.workUnits??0),actualUnits:sum(cell=>cell.result?.workUnits??0),workedHours:sum(cell=>(cell.result?.workedMinutes??0)/60),overtimeHours:sum(cell=>(cell.result?.overtimeMinutes??0)/60),mealUnits:displayedCells.some(cell=>cell.meal&&cell.meal.total===null)?null:sum(cell=>cell.meal?.total??0)};
      const mealTotals={shift:displayedCells.some(cell=>cell.meal&&cell.meal.shift===null)?null:sum(cell=>cell.meal?.shift??0),overtime:displayedCells.some(cell=>cell.meal&&cell.meal.overtime===null)?null:sum(cell=>cell.meal?.overtime??0),total:aggregates.mealUnits};
      const formulaValues=Object.fromEntries(formulaColumns.filter(column=>column.scope==="MONTH").map(column=>[column.key,calculated.month[column.key]??null]));
      if(template.overtimeAnnualLimit&&(!segment||segment.from===from))for(const year of new Set(dates.map(date=>date.slice(0,4)))){
        const minutes=annual.get(employee.id+":"+year)??0;
        if(minutes>template.overtimeAnnualLimit*60)overtimeIssues.push(year+": "+Number((minutes/60).toFixed(2))+" giờ tăng ca đã tính đến kỳ, vượt ngưỡng "+template.overtimeAnnualLimit+" giờ.");
      }
      const totalUnits=formulas.some(row=>row.key==="CAL_WORKDAY")?calculated.month.CAL_WORKDAY as number|null:Math.round(cells.reduce((sum,x)=>sum+(x.result?x.result.workUnits+x.result.paidLeaveUnits:0),0)*100)/100;
      return {segment,employee:{id:employee.id,code:employee.code,fullName:employee.fullName,department:{id:rowDepartment.id,name:rowDepartment.name},position:rowPosition,jobTitle:employee.jobTitle},departmentDetail:[departments.find(d=>d.id===rowDepartment.id)?.code,rowDepartment.name].filter(Boolean).join(" · "),company:path.find(d=>d.permissionStructure==="company")?.name??null,branch:[...path].reverse().find(d=>d.permissionStructure==="branch")?.name??null,workplace:workplaceId?workplaceNames.get(workplaceId)??null:null,departmentParent:path.length>1?path[path.length-2].name:"",departmentFull:path.map(department=>department.name).join(" / "),cells:displayedCells,aggregates,mealTotals,formulaValues,formulaIssues:calculated.issues,overtimeIssues,totalUnits:totalUnits===null?null:templateRound(totalUnits,template.roundingStep)};
      });
    });
    // AT-57: "Tiến trình tính công" for the people on this page, as on the company board.
    const last=to<today?to:today;
    const expected=last<from?0:people.reduce((sum,employee)=>{const start=[from,localDate(employee.startDate.getTime(),timezone)].sort()[1],end=employee.endDate?[last,localDate(employee.endDate.getTime(),timezone)].sort()[0]:last;return sum+(end>=start?datesBetween(start,end).length:0);},0);
    const pending=await this.prisma.attendanceRecalcJob.count({where:{status:{in:["queued","running"]},from:{lte:new Date(to)},to:{gte:new Date(from)}}});
    const progress=calculationProgress(expected,results.filter(row=>row.workDate.toISOString().slice(0,10)<=last).length,pending>0);
    return {...paginated(rows,total,query),template,display,formulaColumns,from,to,today,dates,progress};
  }
}
