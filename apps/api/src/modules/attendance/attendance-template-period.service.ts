import { dayPenalties } from "./attendance-day-penalties";
import { calendarRows } from "../shifts/holiday-calendar";
import { holidayApplies } from "../shifts/holiday-scope";
import { contractPayPeriods } from "../contracts/contract-salary-periods";
import { lockedMealOrder, visibleMealRows } from "./meal-sort";
import {readsShiftMore,shiftMoreInputs,shiftMoreRows} from "./attendance-template-shiftmore";
import {workplaceInputs} from "./attendance-template-month-sources";
import {readPostings} from "../employee-fields/attendance-postings";
import {loadProfileInputs,profileReferences} from "./attendance-template-profile";
import {detailSources} from "./attendance-template-detail";
import {addDays} from "./engine/zoned-time";
import {templateSplitModes} from "./attendance-template-segments";
import {requiresProtectedReport} from "./attendance-template-protected";
import {overtimeHistoryFrom,readsOvertimeLimits} from "./attendance-template-overtime-limits";
import {furloughKeys,furloughRevision} from "./attendance-template-furlough";
import {templateAutomaticRules} from "./attendance-template-automatic";
import {decisionFacts,decisionKeys} from "./attendance-template-decisions";
import {monthReferences} from "./attendance-template-finance";
import { sharedBoardScope } from "./attendance-template-share-scope";
import {createHash} from "node:crypto";
import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {compensationKeys,readsMonthKeys,salaryKeys,sealSalaryReport,openAttendanceReport} from "./attendance-template-finance";
import {Inject,Optional} from "@nestjs/common";
import {EmployeeFieldsService} from "../employee-fields/employee-fields.service";
import {cleanTemplateNote} from "./attendance-template-note";
import {loadTemplateSubjects} from "./attendance-template-filter-facts";
import {BadRequestException,ConflictException,ForbiddenException,Injectable} from "@nestjs/common";
import {Prisma,type AttendanceTemplatePeriod} from "@prisma/client";
import {PrismaService} from "../../common/prisma/prisma.service";
import {DataScopeService} from "../../common/data-scope/data-scope.service";
import {AuditService} from "../../common/audit/audit.service";
import {MAX_PAGE_SIZE,pageArgs,paginated} from "../../common/pagination/list-query";
import type {AuthenticatedUser} from "../auth/auth.types";
import {AttendanceTemplateService} from "./attendance-template.service";
import type {AttendanceTemplatePeriodDto,AttendanceTemplateReportDto} from "./attendance-template.dto";
import {ATTENDANCE_READ_PERMISSIONS} from "./automatic-attendance.permissions";
import {attendanceTemplateBounds} from "./attendance-template-rules";
import {attendanceTemplateViewerWhere} from "./attendance-template-access";
import {attendanceTabFilterWhere,parseAttendanceTabFilter} from "./attendance-tab-filter";
import {compileTemplateFormulas} from "./attendance-template-formulas";

type Report=Awaited<ReturnType<AttendanceTemplateService["report"]>>;
export const TEMPLATE_LOCK_PERMISSION="permission.attendance-period.lock";
export function templatePeriodState(row:AttendanceTemplatePeriod|null){
  return {lockedAt:row?.lockedAt?.toISOString()??null,requestsLockedAt:row?.requestsLockedAt?.toISOString()??null};
}

@Injectable()
export class AttendanceTemplatePeriodService{
 @Inject(PiiCipherService) private readonly pii!:PiiCipherService;
 @Optional() @Inject(EmployeeFieldsService) private readonly customFields?:EmployeeFieldsService;
  constructor(private readonly prisma:PrismaService,private readonly templates:AttendanceTemplateService,private readonly scopes:DataScopeService,private readonly audit:AuditService){}

  async report(user:AuthenticatedUser,id:string,query:AttendanceTemplateReportDto){
    const template=await this.templates.detail(user,id,query.shared==="1");
    const period=await this.prisma.attendanceTemplatePeriod.findUnique({where:{templateId_month:{templateId:id,month:query.month}}});
    if(!period?.lockedAt||!period.snapshot)return {...await this.templates.report(user,id,query),period:templatePeriodState(period)};
    const snapshot=openAttendanceReport<Report>(period.snapshot,this.pii,id,query.month);
    const [scope,departments]=await Promise.all([this.scopes.resolve(user,ATTENDANCE_READ_PERMISSIONS),this.prisma.department.findMany({select:{id:true,name:true,parentId:true,permissionStructure:true,isManagementUnit:true}})]);
    const viewerWhere = query.shared === "1"
      ? await sharedBoardScope(this.prisma, user, template, departments)
      : await attendanceTemplateViewerWhere(this.prisma, user, template, departments);
    // Recheck today's access, but keep membership/labels/figures as they were at closing.
    const people=await this.prisma.employee.findMany({where:{AND:[{id:{in:period.employeeIds}},this.scopes.employeeWhere(scope),viewerWhere,query.q?{OR:[{code:{contains:query.q,mode:"insensitive"}},{fullName:{contains:query.q,mode:"insensitive"}}]}:{},attendanceTabFilterWhere(parseAttendanceTabFilter(query.filter),departments)]},select:{id:true}});
    const visible=new Set(people.map(person=>person.id));
    const matching = visibleMealRows(snapshot.items, visible, query);
    const matchingIds = new Set(matching.map(row => row.employee.id));
    const visibleIds=period.employeeIds.filter(employeeId=>matchingIds.has(employeeId));
    const ids=lockedMealOrder(visibleIds,matching,query);
    const {skip,take}=pageArgs(query),pageIds=new Set(ids.slice(skip,skip+take));
    const columns=compileTemplateFormulas(snapshot.template.formulaRows).filter(row=>row.company);
    const columnKeys=new Set(columns.map(column=>column.scope+"!"+column.key));
    const items=matching.filter(row=>pageIds.has(row.employee.id)).map(row=>({...row,
      // Kept in the snapshot for the employee's own page only: it includes their fines.
      statistics:undefined,
      formulaTotals:Object.fromEntries(Object.entries(row.formulaTotals??{}).filter(([key])=>columnKeys.has(key))),
      formulaValues:Object.fromEntries(Object.entries(row.formulaValues??{}).filter(([key])=>columnKeys.has("MONTH!"+key))),
      cells:row.cells.map(cell=>({
        ...cell,
        penalties: cell.result && query.shared !== "1" ? dayPenalties(cell.formulaValues) : undefined,
        formulaValues:cell.formulaValues?Object.fromEntries(Object.entries(cell.formulaValues).filter(([key])=>key==="CAL_WORKDAY"||columnKeys.has(key))):null
      }))
    }));
    if (ids !== visibleIds) {
      const rank = new Map(ids.map((employeeId, index) => [employeeId, index]));
      items.sort((a, b) => rank.get(a.employee.id)! - rank.get(b.employee.id)!);
    }
    return {...snapshot,template:{...snapshot.template,criteriaGroups:[],description:cleanTemplateNote(snapshot.template.description),reportNote:cleanTemplateNote(snapshot.template.reportNote)},...paginated(items,ids.length,query),formulaColumns:snapshot.formulaColumns.filter(column=>columnKeys.has(column.scope+"!"+column.key)),period:templatePeriodState(period)};
  }

  async change(user:AuthenticatedUser,id:string,input:AttendanceTemplatePeriodDto){
    const template=await this.templates.detail(user,id);
    if(user.account?.adminRole!=="system_admin"&&(!user.account?.effectivePermissionKeys.includes(TEMPLATE_LOCK_PERMISSION)||template.createdById!==user.account.id))throw new ForbiddenException("Cần quyền chốt kỳ và quyền quản lý mẫu bảng công.");
    const {from,to}=attendanceTemplateBounds(input.month,template);
    const key={templateId_month:{templateId:id,month:input.month}};
    const before=await this.prisma.attendanceTemplatePeriod.findUnique({where:key});
    const closing=input.action==="lock"||input.action==="requests_lock";
    if(closing&&!template.active)throw new BadRequestException("Mẫu bảng công đã ngừng sử dụng.");
    if(input.action==="unlock"&&!input.reason?.trim())throw new BadRequestException("Nhập lý do mở chốt bảng công.");
    const current=input.action.startsWith("requests_")?before?.requestsLockedAt:before?.lockedAt;
    if(Boolean(current)===closing)return templatePeriodState(before);
    const scope=await this.scopes.resolve(user,[TEMPLATE_LOCK_PERMISSION]);
    const readScope=await this.scopes.resolve(user,ATTENDANCE_READ_PERMISSIONS);
    const members=closing?await this.prisma.employee.findMany({where:{AND:[await loadTemplateSubjects(this.prisma,template,from,to,undefined,this.customFields),{startDate:{lte:new Date(to)}},{OR:[{endDate:null},{endDate:{gte:new Date(from)}}]}]},select:{id:true}}):before?.employeeIds.map(employeeId=>({id:employeeId}))??[];
    const ids=members.map(person=>person.id);
    const allowed=await this.prisma.employee.count({where:{AND:[{id:{in:ids}},this.scopes.employeeWhere(scope),this.scopes.employeeWhere(readScope)]}});
    if(allowed!==ids.length)throw new ForbiddenException("Mẫu có nhân sự ngoài phạm vi chốt kỳ. Không thể chốt một phần bảng công.");
    if(closing&&!ids.length)throw new BadRequestException("Không có nhân sự trong kỳ để chốt.");
    // A requests-only close must not replace membership of an existing frozen report.
    if(before?.lockedAt&&closing&&ids.some(employeeId=>!before.employeeIds.includes(employeeId)))throw new ConflictException("Đối tượng của kỳ đã thay đổi. Mở chốt công trước khi chốt đơn.");
    let snapshot:Prisma.InputJsonValue|undefined;
    let frozenRevision:string|undefined;
    const inputs=compileTemplateFormulas(template.formulaRows);
    const keys=monthReferences(inputs);
    const planKeys=new Set(["SHIFT_TYPE","IS_SHIFT_TRANSFER"]);
    const usesPlan=inputs.some(row=>row.ranges.some(range=>planKeys.has(range.key)) ||
      Array.from(row.compiled.references).some(key=>planKeys.has(key)));
    const sources={month:input.month,split:templateSplitModes(template),division:["STATE_ID","STATE_CODE","STATE_NAME"].some(k=>keys.has(k)),workplaces:keys.has("WORK_PLACE_ALL"),profileKeys:profileReferences(inputs),details:detailSources(inputs),usesPlan,inheritSplit:template.splitMode==="default",overtimeFrom:readsOvertimeLimits(inputs)||template.overtimeAnnualLimit?overtimeHistoryFrom(from,template):undefined,annual:furloughKeys.some(key=>keys.has(key)),automatic:keys.has("FULL_CHECKINOUT"),decisions:decisionKeys.filter(key=>keys.has(key)),salary:readsMonthKeys(inputs,salaryKeys)||templateSplitModes(template).some(mode=>mode==="allowance"||mode==="position_salary"),compensation:readsMonthKeys(inputs,compensationKeys)};
    if(input.action==="lock"){
      await this.assertNoPending(ids,from,to);
      frozenRevision=await this.revision(ids,from,to,sources);
      const first=await this.templates.report(user,id,{month:input.month,page:1,limit:MAX_PAGE_SIZE},true);
      if(first.progress<100)throw new ConflictException("Bảng công chưa tính đủ dữ liệu trong kỳ. Tính toán xong trước khi chốt.");
      const rows=[...first.items];
      for(let page=2;page<=first.pageCount;page++)rows.push(...(await this.templates.report(user,id,{month:input.month,page,limit:MAX_PAGE_SIZE},true)).items);
      const returned=new Set(rows.map(row=>row.employee.id));
      if(ids.some(employeeId=>!returned.has(employeeId)))throw new ForbiddenException("Chưa đọc được đầy đủ nhân sự của bảng công để chốt.");
      if(returned.size!==ids.length||[...returned].some(employeeId=>!ids.includes(employeeId)))throw new ConflictException("Đối tượng bảng công vừa thay đổi. Kiểm tra lại danh sách trước khi chốt.");
      if(rows.some(row=>row.formulaIssues.length))throw new ConflictException("Bảng công còn lỗi công thức hoặc thiếu nguồn dữ liệu. Sửa lỗi trước khi chốt.");
      await this.assertNoPending(ids,from,to);
      if(frozenRevision!==await this.revision(ids,from,to,sources))throw new ConflictException("Dữ liệu vừa thay đổi. Đối chiếu bảng công rồi chốt lại.");
      snapshot=JSON.parse(JSON.stringify({...first,items:rows,page:1,limit:ids.length,total:ids.length,pageCount:1,progress:100})) as Prisma.InputJsonValue;
      if(sources.salary||requiresProtectedReport(inputs))
        snapshot=sealSalaryReport(this.pii,id,input.month,snapshot);
    }
    const after=await this.prisma.$transaction(async tx=>{
      const held=await tx.attendanceTemplate.updateMany({where:{id,updatedAt:template.updatedAt},data:{updatedAt:template.updatedAt}});
      if(held.count!==1)throw new ConflictException("Cấu hình vừa thay đổi. Tải lại bảng công.");
      if(input.action==="lock"){
        if(await tx.importJob.count({where:{status:"committing",AND:[{options:{path:["attendanceTemplate","templateId"],equals:id}},{options:{path:["attendanceTemplate","month"],equals:input.month}}]}}))throw new ConflictException("Còn tác vụ đang import vào bảng công này. Chờ hoàn tất trước khi chốt.");
        if(frozenRevision!==await this.revision(ids,from,to,sources,tx))throw new ConflictException("Dữ liệu vừa thay đổi. Đối chiếu bảng công rồi chốt lại.");
      }
      const latest=await tx.attendanceTemplate.findUnique({where:{id},select:{updatedAt:true}});
      if(!latest||latest.updatedAt.getTime()!==template.updatedAt.getTime())throw new ConflictException("Cấu hình vừa thay đổi. Tải lại bảng công.");
      const currentPeriod=await tx.attendanceTemplatePeriod.findUnique({where:key});
      if(currentPeriod?.updatedAt.getTime()!==before?.updatedAt.getTime())throw new ConflictException("Trạng thái kỳ vừa thay đổi. Tải lại bảng công.");
      const lock=input.action==="lock"||input.action==="unlock";
      const data={...(lock?{lockedAt:closing?new Date():null,lockedById:closing?user.account?.id:null,snapshot:closing?snapshot:Prisma.DbNull}:{requestsLockedAt:closing?new Date():null,requestsLockedById:closing?user.account?.id:null}),...(closing&&!before?.lockedAt?{employeeIds:ids}:{})};
      const row=await tx.attendanceTemplatePeriod.upsert({where:key,create:{templateId:id,month:input.month,from:new Date(from),to:new Date(to),employeeIds:ids,...data},update:data});
      await tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account?.employeeId??null,action:"attendance_template."+input.action,entityType:"AttendanceTemplate",entityId:id,afterValue:{month:input.month,from,to,count:ids.length,reason:input.reason?.trim()??null}}});
      return row;
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable}).catch((error:unknown)=>{
      if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2034")throw new ConflictException("Dữ liệu hoặc trạng thái kỳ vừa thay đổi. Tải lại bảng công rồi thử lại.");
      throw error;
    });
    return templatePeriodState(after);
  }

  private async assertNoPending(ids:string[],from:string,to:string){
    const jobs=await this.prisma.attendanceRecalcJob.findMany({where:{status:{in:["queued","running"]},from:{lte:new Date(to)},to:{gte:new Date(from)}},select:{employeeIds:true}});
    const members=new Set(ids);
    // Null is an organisation-wide calculation. A damaged legacy selector also
    // fails closed; a valid job for unrelated staff must not block this template.
    if(jobs.some(job=>!Array.isArray(job.employeeIds)||job.employeeIds.some(id=>typeof id!=="string"||members.has(id))))throw new ConflictException("Còn tác vụ đang tính công trong kỳ. Chờ tính xong trước khi chốt.");
  }
  private async revision(ids:string[],from:string,to:string,sources:{month:string;division?:boolean;workplaces?:boolean;profileKeys?:Set<string>;details?:ReturnType<typeof detailSources>;usesPlan?:boolean;inheritSplit?:boolean;split?:string[];salary:boolean;compensation:boolean;decisions?:string[];automatic?:boolean;annual?:boolean;overtimeFrom?:string},client:Prisma.TransactionClient=this.prisma){
    const days=await client.attendanceDay.aggregate({where:{employeeId:{in:ids},workDate:{gte:new Date(from),lte:new Date(to)}},_count:true,_max:{updatedAt:true}});
    // Check the same financial inputs before reading, after pagination and in the
    // serializable commit. Keep ciphertext in memory only, never in the audit log.
    const hash=createHash("sha256").update(JSON.stringify(days));
    // Default boards also depend on approved trips and the company split
    // settings. Recheck both inside the transaction before freezing results.
    if(sources.workplaces)hash.update(JSON.stringify(await workplaceInputs(client,ids,from,to)));
    if(sources.division){
      hash.update(JSON.stringify(await client.department.findMany({
        select:{id:true,parentId:true,departmentType:true,name:true,code:true},orderBy:{id:"asc"}
      })));
      hash.update(JSON.stringify(await client.employee.findMany({
        where:{id:{in:ids}},select:{id:true,departmentId:true},orderBy:{id:"asc"}
      })));
      hash.update(JSON.stringify(await client.employeeWorkHistory.findMany({
        where:{employeeId:{in:ids},effectiveDate:{gt:new Date(from)}},select:{id:true,effectiveDate:true,before:true,after:true},orderBy:{id:"asc"}
      })));
    }
    if(sources.profileKeys?.size){
      const inputs=await loadProfileInputs(client,ids,sources.profileKeys,from,to,{month:sources.month,pii:this.pii});
      hash.update(JSON.stringify([...inputs]));
      // Moving a posting between segments can change a row while the total stays the same.
      hash.update(JSON.stringify([...await readPostings(client,ids,sources.profileKeys,this.pii)]));
    }
    const detail=sources.details;
    if(detail&&readsShiftMore(detail.refs)){
      hash.update(JSON.stringify([...shiftMoreRows(await shiftMoreInputs(client,ids,from,to),from,to)]));
      const calendar = await calendarRows(client,from,to);
      hash.update(JSON.stringify(calendar.map(day=>holidayApplies(day)&&day.startMinute==null?{date:day.date,type:day.type}:day)));
    }
    if(detail?.refs.has("SHIFTS!IS_TIMECHANGE_LEAVE"))hash.update(JSON.stringify(await client.shift.findMany({
      select:{id:true,timeChangeLeave:true},orderBy:{id:"asc"}
    })));
    if(detail?.dependents)hash.update(JSON.stringify(await client.employeeRelative.findMany({
      where:{employeeId:{in:ids},isDependent:true},select:{id:true,employeeId:true,dependentFrom:true,dependentTo:true},orderBy:{id:"asc"}
    })));
    if(detail?.punches||detail?.outside){
      const punches=await client.attendanceRawLog.findMany({
        where:{employeeId:{in:ids},punchTime:{gte:new Date(addDays(from,-1)),lt:new Date(addDays(to,3))}},
        select:{id:true,employeeId:true,punchTime:true,direction:true,deviceId:true,source:true,locationId:!!detail.gps.length,locationName:detail.refs.has("CHECKINOUTS!ADDRESS")},
        orderBy:{id:"asc"}
      });
      hash.update(JSON.stringify(punches));
      hash.update(JSON.stringify(await client.attendancePolicy.findUnique({where:{id:"default"},select:{outsidePunchGaps:true,timezone:true,punchWindowAfterMinutes:true}})));
    }
    if(detail?.carry)hash.update(JSON.stringify(await client.attendanceDay.findMany({
      where:{employeeId:{in:ids},workDate:new Date(addDays(from,-1))},select:{id:true,updatedAt:true},orderBy:{id:"asc"}
    })));
    if(detail?.leave||detail?.outside)hash.update(JSON.stringify(await client.attendanceAdjustment.findMany({
      where:{type:{in:["leave","absence","business_trip"]},employeeId:{in:ids},workDate:{gte:new Date(from),lte:new Date(addDays(to,1))},revokedAt:null},
      select:{id:true,employeeId:true,workDate:true,checkIn:true,checkOut:true,paid:true,workUnits:true,sourceRequestId:true},orderBy:{id:"asc"}
    })));
    if(detail?.punches||detail?.overtime||detail?.leave)hash.update(JSON.stringify(await client.request.findMany({
      where:{requesterId:{in:ids},type:{in:[...(detail.punches?["checkin_out"]:[]),...(detail.overtime?["overtime"]:[]),...(detail.leave?["leave"]:[])]},
        status:"approved",fromDate:{lte:new Date(to)},toDate:{gte:new Date(addDays(from,-1))}},
      select:{id:true,updatedAt:true,version:true},orderBy:{id:"asc"}
    })));
    let salary=sources.salary;
    let usesPlan=sources.usesPlan;
    const split=new Set(sources.split);
    if(sources.inheritSplit){
      const policy=await client.attendancePolicy.findUnique({where:{id:"default"},select:{timesheetSplit:true}});
      hash.update(JSON.stringify(policy));
      for(const mode of policy?.timesheetSplit??[])split.add(mode);
      usesPlan ||= policy?.timesheetSplit.includes("shift_type");
      salary ||= !!policy?.timesheetSplit.some(mode=>mode==="salary" || mode==="position_salary");
    }
    const standard=split.has("standard")||split.has("job_standard");
    if(standard||split.has("work_form")){
      hash.update(JSON.stringify(await client.employee.findMany({where:{id:{in:ids}},select:{id:true,updatedAt:true},orderBy:{id:"asc"}})));
      hash.update(JSON.stringify(await client.employeeWorkHistory.findMany({where:{employeeId:{in:ids},effectiveDate:{gt:new Date(from)}},orderBy:{id:"asc"},select:{id:true,effectiveDate:true,before:true,after:true}})));
    }
    if(standard)hash.update(JSON.stringify(await client.standardWorkdayRule.findMany({where:{effectiveFrom:{lte:sources.month}},orderBy:{id:"asc"}})));
    if(split.has("work_form")||split.has("contract"))hash.update(JSON.stringify(await client.contract.findMany({
      where:{employeeId:{in:ids},startDate:{lte:new Date(to)}},orderBy:{id:"asc"},
      select:{id:true,status:true,type:true,contractTypeId:true,workMode:true,startDate:true,endDate:true,terminatedAt:true,
        appendices:{select:{code:true,effectiveFrom:true,effectiveTo:true,changes:true},orderBy:{id:"asc"}}}
    })));
    if(usesPlan||standard){
      const [plans,assignments]=await Promise.all([
        client.shiftAssignmentPlan.findMany({
          where:{active:true,from:{lte:new Date(to)},OR:[{to:null},{to:{gte:new Date(from)}}]},
          select:{id:true,updatedAt:true},orderBy:{id:"asc"}
        }),
        client.shiftAssignment.findMany({
          where:{employeeId:{in:ids},date:{gte:new Date(from),lte:new Date(to)}},
          select:{id:true,updatedAt:true},orderBy:{id:"asc"}
        })
      ]);
      hash.update(JSON.stringify([plans,assignments]));
    }
    {
      const trips = await client.request.findMany({
        where:{requesterId:{in:ids},type:"business_trip",status:"approved",fromDate:{lte:new Date(to)},toDate:{gte:new Date(from)}},
        select:{id:true,updatedAt:true,version:true},orderBy:{id:"asc"}
      });
      hash.update(JSON.stringify(trips));
    }
    if(sources.overtimeFrom)hash.update(JSON.stringify(await client.overtimeOpening.findMany({
      where:{employeeId:{in:ids},year:Number(from.slice(0,4)),cutoff:{lt:new Date(from)}},
      orderBy:{employeeId:"asc"}
    })));
    if(sources.overtimeFrom&&sources.overtimeFrom<from){
      const history=await client.attendanceDay.findMany({
        where:{employeeId:{in:ids},workDate:{gte:new Date(sources.overtimeFrom),lt:new Date(from)},overtimeMinutes:{gt:0}},
        select:{id:true,updatedAt:true},orderBy:{id:"asc"}
      });
      hash.update(JSON.stringify(history));
    }
    if(sources.annual)hash.update(JSON.stringify(await furloughRevision(client,ids,from,to)));
    if(sources.automatic)hash.update(JSON.stringify(await templateAutomaticRules(client,ids,from,to)));
    if(sources.decisions?.length)hash.update(JSON.stringify(await decisionFacts(client,ids,from,to,new Set(sources.decisions))));
    if(salary){
      const pay=await client.salaryProfile.findMany({
        where:{employeeId:{in:ids},effectiveFrom:{lte:new Date(to)},OR:[{effectiveTo:null},{effectiveTo:{gte:new Date(from)}}]},
        select:{id:true,employeeId:true,sourceType:true,sourceId:true,effectiveFrom:true,effectiveTo:true,insuranceSalary:true,
          lines:{select:{amount:true,component:{select:{id:true,kind:true,code:true,taxable:true}}},orderBy:{id:"asc"}}},orderBy:{id:"asc"}
      });
      // Keep pre-CT-16 fingerprints stable when the effective pay is unchanged.
      const periods = await contractPayPeriods(client, pay, new Date(from));
      hash.update(JSON.stringify(periods.map(({id,employeeId,effectiveFrom,effectiveTo,insuranceSalary,lines}) =>
        ({id,employeeId,effectiveFrom,effectiveTo,insuranceSalary,lines}))));
    }
    if(sources.compensation){
      const policy=await client.adminSetting.findUnique({where:{key:"requests.overtime_compensation"},select:{payload:true}});
      hash.update(JSON.stringify(policy));
      const type=(policy?.payload as {leaveTypeId?:string}|null)?.leaveTypeId;
      if(type){
        const balances=await client.leaveBalance.findMany({
          where:{employeeId:{in:ids},leaveTypeId:type,year:{gte:Number(from.slice(0,4)),lte:Number(to.slice(0,4))}},
          select:{id:true,updatedAt:true,transactions:{select:{id:true,requestId:true,amount:true,field:true,effectiveDate:true},orderBy:{id:"asc"}}},orderBy:{id:"asc"}
        });
        hash.update(JSON.stringify(balances));
        const requestIds=balances.flatMap(row=>row.transactions.flatMap(entry=>entry.requestId?[entry.requestId]:[]));
        if(requestIds.length)hash.update(JSON.stringify(await client.request.findMany({
          where:{id:{in:requestIds},requesterId:{in:ids}},select:{id:true,status:true,updatedAt:true,overtimeCreditSource:{select:{updatedAt:true}}},orderBy:{id:"asc"}
        })));
      }
    }
    return hash.digest("hex");
  }
}
