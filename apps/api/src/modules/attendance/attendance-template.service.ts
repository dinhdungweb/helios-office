import { createHash } from "node:crypto";
import { dayPenalties } from "./attendance-day-penalties";
import { personalStatistics } from "./attendance-personal-statistics";
import { calendarRows, dayMap } from "../shifts/holiday-calendar";
import { contractPayPeriods } from "../contracts/contract-salary-periods";
import { COMPANY_ATTENDANCE_TEMPLATE_ID, COMPANY_ATTENDANCE_TEMPLATE_NAME } from "./attendance-template-bootstrap";
import { mealOrderBy, mealOrganizationScope, matchesMealFilter } from "./meal-sort";
import { reportOvertimeFormula } from "./attendance-report-overtime";
import {CalculationFileDto,systemBoard,type CalculationCapture} from "./calculation-data";
import {calculationFilename,calculationWorkbook} from "./calculation-workbook";
import {openAttendanceReport} from "./attendance-template-finance";
import {isDeepStrictEqual} from "node:util";
import {readsShiftMore,shiftMoreInputs,shiftMoreRows} from "./attendance-template-shiftmore";
import {monthlyTaxRelief,workplaceHeadcounts,workplaceInputs,workplaceOn} from "./attendance-template-month-sources";
import {readPostings,postingTotals} from "../employee-fields/attendance-postings";
import {loadProfileInputs,profileReferences} from "./attendance-template-profile";
import {beforeHire,carriedOvertime,clockDetails,detailSources,gpsKey,isGpsKey,loadDetails,netPunchGaps,overtimeDetails} from "./attendance-template-detail";
import {attendanceTerms} from "../employees/attendance-terms";
import {OpeningQuery,OpeningInput,openingCutoff,openingRows,saveOpening} from "./overtime-opening";
import { hasTemplateOvertime } from "./attendance-template-overtime-spans";
import {overtimeHistoryFrom,overtimeLedger,paidParts,readsOvertimeLimits} from "./attendance-template-overtime-limits";
import {furloughKeys,furloughSettings,furloughValues} from "./attendance-template-furlough";
import {fullyAutomaticPeople,templateAutomaticRules} from "./attendance-template-automatic";
import {decisionFacts,decisionValues} from "./attendance-template-decisions";
import {employeeProbationExpiries} from "../employee-fields/employee-probation-expiry";
import {sharedMembership} from "./attendance-template-relative-viewers";
import { sharedBoardScope } from "./attendance-template-share-scope";
import { monthlyWorkUnits, templateSummary } from "./attendance-template-summary";
import {currentViewerGroups,positionAtDepartment,viewerGroupCatalog,viewerRoles} from "./attendance-template-viewer-groups";
import {allowanceDateKey,isSalaryKey,salaryComponentKey,previousAllowanceKey,monthReferences,compensationKeys,readsMonthKeys,salaryKeys,salaryMonth} from "./attendance-template-finance";
import {compensationPeriod,loadCompensation} from "./attendance-template-compensation";
import { templateTabWhere } from "./attendance-template-tab";
import {canReadSalaryFieldFilters,usesSalaryFieldFilters} from "../employee-fields/employee-salary-filter-access";
import {usesEmployeeFieldFilters} from "../employee-fields/employee-field-filters";
import {canReadEmployeeCustomFields} from "../employee-fields/employee-field-access";
import {Inject,Optional} from "@nestjs/common";
import {EmployeeFieldsService} from "../employee-fields/employee-fields.service";
import {cleanTemplateNote} from "./attendance-template-note";
import {automaticReportUnits, explainedShiftFigures} from "./automatic-report-units";
import {templateCalculatedCore} from "./attendance-template-calculated-core";
import { attendanceTemplateViewerWhere, visibleAttendanceTemplates } from "./attendance-template-access";
import { BadRequestException,ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { AuditService } from "../../common/audit/audit.service";
import { DataScopeService } from "../../common/data-scope/data-scope.service";
import {readEmployeeFilterCriteria,sealEmployeeFilterCriteria,redactEmployeeFilterCriteria} from "../employee-fields/employee-filter-criteria";
import type {ResolvedScope} from "../../common/data-scope/data-scope.types";
import { PrismaService } from "../../common/prisma/prisma.service";
import { pageArgs, paginated, sortArgs } from "../../common/pagination/list-query";
import type { AuthenticatedUser } from "../auth/auth.types";
import { ATTENDANCE_READ_PERMISSIONS, ATTENDANCE_SETUP_PERMISSION } from "./automatic-attendance.permissions";
import { parseAutomaticDate } from "./automatic-attendance.service";
import { compileMealFormula,mealAttendanceCount,mealForAttendanceDay } from "./attendance-meal-formula";
import { boardProgress, coverage, pendingBoardJobs } from "./attendance-coverage";
import type { SplitChange } from "./attendance-timesheet.service";
import {locationKey} from "./attendance-location-code";
import {templateContractValues} from "./attendance-template-contract-values";
import {assignmentFacts,shiftTypeTimeline,templateSplitModes,templateEmploymentDays,templateSegments,templateSalaryFacts,templateContractFacts} from "./attendance-template-segments";
import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import { attendanceTemplateBounds } from "./attendance-template-rules";
import {loadTemplateFilterFacts,loadTemplateSubjects} from "./attendance-template-filter-facts";
import {TEMPLATE_FILTER_FIELDS,validTemplateFilter} from "./attendance-template-filters";
import {fixedHrOptions,canReadTemplateHrFilters,isTemplateHrField,usesTemplateHrFilters} from "./attendance-template-hr-filters";
import {ATTENDANCE_TEMPLATE_COLUMNS,parseTemplateViewerRules,templateDepartmentPath} from "./attendance-template-columns";
import type { AttendanceTemplateDto, AttendanceTemplateQueryDto, AttendanceTemplateReportDto } from "./attendance-template.dto";
import {AttendanceRecalcService, monthChunks} from "./attendance-recalc.service";
import { AttendanceCalculationService } from "./attendance-calculation.service";
import { localDate, zonedInstant, addDays } from "./engine/zoned-time";
import { datesBetween,resolveDayShift } from "../shifts/shift-resolver";
import {compileTemplateFormulas,evaluateTemplateFormulas,TEMPLATE_SOURCE_KEYWORDS,EXTRA_TEMPLATE_SCOPES,type ExtraTemplateScope} from "./attendance-template-formulas";
import {validateTemplateStandards,templateStandardFor} from "./attendance-template-standards";
import {effectivePlanDay,planPersonSelect} from "../shifts/assignment-plan";
import {loadAssignmentPlans} from "../shifts/assignment-plan-loader";
import {loadTemplateExtraSources} from "./attendance-template-extra-sources";
import {templateRequestWindows} from "./attendance-template-request-hours";
import {requiresProtectedReport} from "./attendance-template-protected";
import {missionRequestRows,missionFields,templateMissionCredits,missionDayValues,segmentMissionRows} from "./attendance-template-mission-hours";
import {standardTargetsForUpdate,visibleStandardTargets} from "./attendance-template-standard-references";
import {loadTemplateCatalogs} from "./attendance-template-catalogs";
import {templateCalendarValues,templateSourceDay,templateMonthValues} from "./attendance-template-sources";
import {leaveSymbol,leaveTypeKey,previousLeaveTypeKey} from "../leave/leave-symbol";
import {formulaTargetScopes} from "./attendance-template-keywords";
import {StandardWorkdayService} from "./standard-workdays.service";
import {loadTimesheetLeave} from "./timesheet-leave";
import {readOvertimePolicy} from "../attendance-requests/overtime-compensation.service";
import {requiredMinutesFor} from "../shifts/shift-rules";
import {templateDisplay,templateDisplayCell,templateRound,dailyOvertimeLimit} from "./attendance-template-report-settings";
import {attendanceTabFilterWhere,parseAttendanceTabFilter} from "./attendance-tab-filter";
const person = { id:true, code:true, fullName:true, department:{select:{id:true,name:true}}, position:{select:{id:true,name:true}}, jobTitle:{select:{id:true,name:true}} } satisfies Prisma.EmployeeSelect;
// Pre-upgrade constants were expressions even without "=". Interpret those
// rows on read and persist an explicit prefix on the next editor save only.
export function readTemplateCells<T extends {literalCells:boolean;formulaRows:Prisma.JsonValue;standardRules:Prisma.JsonValue}>(row:T):T {
 if(row.literalCells!==false)return row;
 const mapLegacyCell=(items:Prisma.JsonValue,key:string,kind:string)=>Array.isArray(items)?items.map(item=>{
  if(!item||typeof item!=="object"||Array.isArray(item)||item[key]!==kind||typeof item.expression!=="string"||/^\s*=/.test(item.expression))return item;
  return {...item,expression:"="+item.expression};
 }):items;
 return {...row,formulaRows:mapLegacyCell(row.formulaRows,"kind","constant"),standardRules:mapLegacyCell(row.standardRules,"mode","custom")};
}

export function templateDayJobStatus(date:string,employment:{start:string;end:string|null},leave?:readonly {code:string;units:number}[]){
  if(date<employment.start || (employment.end&&date>employment.end))return "STOP_WORKING";
  return leave?.some(row=>row.code==="maternity"&&row.units>0)?"LEAVING":"WORKING";
}

// A version identifies the calculated page, never a raw punch that may still be processing.
function punchVersion(today: string, people: { id: string }[], days: number, punches: number, latest: number) {
  return createHash("sha256").update(JSON.stringify([today, people.map(p => p.id), days, punches, latest])).digest("hex");
}

@Injectable()
export class AttendanceTemplateService {
 @Optional() @Inject(EmployeeFieldsService) private readonly customFields?:EmployeeFieldsService;
  private readonly logger=new Logger(AttendanceTemplateService.name);
  constructor(private readonly prisma: PrismaService, private readonly scopes: DataScopeService, private readonly audit: AuditService, private readonly calculation: AttendanceCalculationService,private readonly recalc:AttendanceRecalcService,private readonly standards:StandardWorkdayService,private readonly pii:PiiCipherService) {}
  private async selectionScope(user: AuthenticatedUser) {
    const [hr, custom, salary, groups] = await Promise.all([
      canReadTemplateHrFilters(this.scopes, user), canReadEmployeeCustomFields(this.scopes, user),
      canReadSalaryFieldFilters(this.scopes, user), currentViewerGroups(this.prisma, user)
    ]);
    return { hr, where: visibleAttendanceTemplates(user, hr, custom, salary, groups) };
  }

  // AT-71. A user preference is a hint, never a grant. Resolve it against the
  // same scope as the list, including templates beyond the first page.
  async navigation(user: AuthenticatedUser, month: string) {
    const accountId = user.account!.id;
    const [scope, preference] = await Promise.all([
      this.selectionScope(user),
      this.prisma.userPreference.findUnique({
        where: { accountId_scope: { accountId, scope: "attendance.timesheet.last-template" } },
        select: { value: true }
      })
    ]);
    const candidates = await this.prisma.attendanceTemplate.findMany({
      where: { AND: [scope.where, { active: true }] },
      select: {
        id: true, name: true, fromDay: true, toDay: true, endNextMonth: true,
        effectiveFrom: true, effectiveTo: true, criteriaGroups: !scope.hr
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }]
    });
    const items: { id: string; name: string }[] = [];
    for (const row of candidates) {
      if (!scope.hr && usesTemplateHrFilters(row.criteriaGroups)) continue;
      try {
        attendanceTemplateBounds(month, row);
      } catch (error) {
        if (error instanceof BadRequestException) continue;
        throw error;
      }
      items.push({ id: row.id, name: row.name });
    }
    const value = preference?.value;
    const lastId = value && typeof value === "object" && !Array.isArray(value) ? value.templateId : null;
    const chosen = items.find(item => item.id === lastId)
      ?? items.find(item => item.id === COMPANY_ATTENDANCE_TEMPLATE_ID)
      ?? items.find(item => item.name.trim().replace(/\s+/g, " ").normalize("NFC").toLocaleLowerCase("vi") === COMPANY_ATTENDANCE_TEMPLATE_NAME.toLocaleLowerCase("vi"))
      ?? items[0];
    return { templateId: chosen?.id ?? null, items };
  }

  async list(user: AuthenticatedUser, query: AttendanceTemplateQueryDto) {
    const scope = await this.selectionScope(user);
    const base: Prisma.AttendanceTemplateWhereInput = { AND: [scope.where, query.q ? {name:{contains:query.q,mode:"insensitive"}} : {}, query.subjectMode ? {subjectMode:query.subjectMode} : {}, ...(query.filter ? [templateTabWhere(query.filter)] : [])] };
    const where: Prisma.AttendanceTemplateWhereInput = { AND:[base,query.status && query.status !== "all" ? {active:query.status==="active"} : {}] };
    const {skip,take}=pageArgs(query);
    const [items,total,active,inactive] = await Promise.all([
      this.prisma.attendanceTemplate.findMany({where,skip,take,orderBy:[sortArgs(query,["name","subjectMode","fromDay","effectiveFrom","active","createdAt"] as const,"createdAt"),{id:"asc"}]}), this.prisma.attendanceTemplate.count({where}),
      this.prisma.attendanceTemplate.count({where:{AND:[base,{active:true}]}}),this.prisma.attendanceTemplate.count({where:{AND:[base,{active:false}]}})
    ]);
    const accounts = await this.prisma.userAccount.findMany({where:{id:{in:[...new Set(items.map(x=>x.createdById))]}},select:{id:true,employee:{select:{fullName:true}}}});
    const visible=await visibleStandardTargets(this.prisma,items);
    return {...paginated(visible.map(x=>({...readTemplateCells(x),criteriaGroups:readEmployeeFilterCriteria(x.criteriaGroups,this.pii) as Prisma.JsonValue,creatorName:x.id===COMPANY_ATTENDANCE_TEMPLATE_ID ? "Hệ thống" : accounts.find(a=>a.id===x.createdById)?.employee?.fullName ?? "—"})),total,query),counts:{active,inactive,all:active+inactive}};
  }
  async options(user: AuthenticatedUser) {
    const scope = await this.scopes.resolve(user,[ATTENDANCE_SETUP_PERMISSION]);
    const hrAccess=await canReadTemplateHrFilters(this.scopes,user);
    const rows=await this.prisma.employee.findMany({where:this.scopes.employeeWhere(scope),select:{...person,attendanceCode:true,status:true,employeeType:true,managerId:true,startDate:true,officialStartDate:true,endDate:true,createdAt:true,updatedAt:true,department:{select:{id:true,name:true,businessUnit:true,departmentType:true,businessUnitItem:{select:{name:true}},departmentTypeItem:{select:{name:true}}}},jobTitle:{select:{id:true,name:true,level:{select:{id:true,name:true}}}}},orderBy:{code:"asc"}});
    const [extraFacts,catalogs]=await Promise.all([loadTemplateFilterFacts(this.prisma,rows.map(row=>row.id),undefined,hrAccess),loadTemplateCatalogs(this.prisma,scope.level==="company",rows)]);
    const scopedPeople=new Map(rows.map(row=>[row.id,row]));
    const calendar=(date:Date|null|undefined)=>date?.toISOString().slice(0,10)??null;
    const timestamp=(date:Date|undefined)=>date?localDate(date.getTime(),"Asia/Ho_Chi_Minh"):null;
    const people=rows.map(row=>({id:row.id,code:row.code,fullName:row.fullName,department:{id:row.department.id,name:row.department.name},position:row.position,jobTitle:row.jobTitle?{id:row.jobTitle.id,name:row.jobTitle.name}:null,
      filterValues:{...extraFacts.get(row.id)?.values,attendanceCode:row.attendanceCode??null,status:extraFacts.get(row.id)?.values.status??row.status??null,employeeType:row.employeeType??null,manager:row.managerId&&scopedPeople.has(row.managerId)?row.managerId:null,businessUnit:row.department.businessUnit??null,departmentType:row.department.departmentType??null,jobLevel:row.jobTitle?.level?.id??null,startDate:calendar(row.startDate),workStartDate:calendar(row.startDate),officialStartDate:extraFacts.get(row.id)?.values.officialStartDate??calendar(row.officialStartDate),endDate:calendar(row.endDate),createdAt:timestamp(row.createdAt),updatedAt:timestamp(row.updatedAt)},
      filterLabels:{...extraFacts.get(row.id)?.labels,jobLevel:row.jobTitle?.level?.name??null,businessUnit:row.department.businessUnitItem?.name??null,departmentType:row.department.departmentTypeItem?.name??null,manager:row.managerId?scopedPeople.get(row.managerId)?.fullName??null:null}}));
    const viewerGroups=scope.level==="company"?viewerGroupCatalog(catalogs,await viewerRoles(this.prisma,user)):[];
    return {viewerGroups,columns:ATTENDANCE_TEMPLATE_COLUMNS,...await this.keywords(),scope:scope.level,people,catalogs,customFields:this.customFields&&await canReadEmployeeCustomFields(this.scopes,user)?await this.customFields.filterMetadata(user):[],filterFields:Object.keys(TEMPLATE_FILTER_FIELDS).filter(field=>field!=="customField"&&(hrAccess||!isTemplateHrField(field)))};
  }
  async previewPeople(user:AuthenticatedUser,input:import("./attendance-template.dto").AttendanceTemplatePeoplePreviewDto){
    const scope=await this.scopes.resolve(user,[ATTENDANCE_SETUP_PERMISSION]);
    if(input.criteriaGroups.some(group=>group.conditions.some(condition=>!validTemplateFilter(condition))))throw new BadRequestException("Điều kiện chưa đầy đủ hoặc không hợp lệ.");
    if(usesTemplateHrFilters(input.criteriaGroups)&&!await canReadTemplateHrFilters(this.scopes,user))throw new ForbiddenException("Cần quyền đọc hồ sơ nhân sự toàn công ty.");
    if(usesEmployeeFieldFilters(input.criteriaGroups)&&(!this.customFields||!await canReadEmployeeCustomFields(this.scopes,user)))throw new ForbiddenException("Cần quyền đọc nhân sự và hồ sơ nhạy cảm toàn công ty.");
    if(usesSalaryFieldFilters(input.criteriaGroups)&&!await canReadSalaryFieldFilters(this.scopes,user))throw new ForbiddenException("Điều kiện lương cần quyền xem lương toàn công ty.");
    const today=localDate(Date.now(),await this.calculation.timezone());
    const candidates=await this.prisma.employee.findMany({where:this.scopes.employeeWhere(scope),select:{id:true}});
    const subject={subjectMode:"criteria",matchMode:"and",employeeIds:[],departmentIds:[],positionIds:[],jobTitleIds:[],criteriaGroups:input.criteriaGroups,includeSecondary:input.includeSecondary??false};
    const where=await loadTemplateSubjects(this.prisma,subject,today,today,candidates.map(person=>person.id),this.customFields);
    const people=await this.prisma.employee.findMany({where:{AND:[this.scopes.employeeWhere(scope),where]},select:{id:true},orderBy:[{code:"asc"},{id:"asc"}]});
    return {ids:people.map(person=>person.id)};
  }
  async keywords(){
    const locations=await this.prisma.attendanceLocation?.findMany({where:{type:"gps",status:"active"},select:{id:true,name:true,code:true,number:true},orderBy:[{name:"asc"},{id:"asc"}]})??[];
    const types=await this.prisma.leaveType.findMany({select:{code:true,symbol:true,name:true},orderBy:{name:"asc"}});
    const components=await this.prisma.salaryComponent.findMany({where:{status:"active",kind:{in:["salary","allowance"]}},select:{code:true,kind:true,name:true},orderBy:[{createdAt:"asc"},{code:"asc"}]});
    // 1Office lists pay types as they were created, then allowances by name.
    const byName=(a:{name:string},b:{name:string})=>a.name.localeCompare(b.name,"vi");
    types.sort(byName);
    const known=new Set(TEMPLATE_SOURCE_KEYWORDS.map(item=>item.key));
    const componentKeywords=[...components.filter(item=>item.kind!=="allowance"),...components.filter(item=>item.kind==="allowance").sort(byName)].flatMap(component=>{
      const key=salaryComponentKey(component);
      if(known.has(key))return [];
      known.add(key);
      const item={key,label:component.name,scopes:["MONTH"] as const,targets:[]};
      if(component.kind!=="allowance")return [item];
      const dateKey=allowanceDateKey(key);
      known.add(dateKey);
      return [item,{...item,key:dateKey,label:"Ngày tính phụ cấp "+component.name}];
    });
    const leaveKeywords=types.flatMap(type=>{
      const key=leaveTypeKey(type),previous=previousLeaveTypeKey(type);
      const item={key,...(previous===key?{}:{alias:previous})};
      // 1Office puts the sign before the name in the monthly table only.
      return [{...item,targets:[],label:type.name,scopes:["SHIFTS","DATES"] as const,defaults:{DATES:`SUMIFS(SHIFTS!${key},SHIFTS!DATE,DATE,SHIFTS!IS_MAIN,1)`}},
        {...item,targets:formulaTargetScopes({key,scopes:["MONTH"]}),label:`[${leaveSymbol(type)}] ${type.name}`,scopes:["MONTH"] as const,defaults:{MONTH:`SUM(DATES!${key})`}}];
    });
    return {formulaKeywords:[...componentKeywords,...TEMPLATE_SOURCE_KEYWORDS.map(keyword=>({...keyword,targets:formulaTargetScopes(keyword)})),...leaveKeywords,...locations.map(place=>({key:locationKey(place),alias:gpsKey(place.id),label:place.name,scopes:["DATES"] as const,targets:[]}))]};
  }
  private async existing(user: AuthenticatedUser,id:string,write=false,shared=false) {
    const hrAccess=await canReadTemplateHrFilters(this.scopes,user);
    const groups=shared&&!write?(await sharedMembership(this.prisma,user))?.keys??[]:await currentViewerGroups(this.prisma,user);
    const row=await this.prisma.attendanceTemplate.findFirst({where:{AND:[{id},visibleAttendanceTemplates(user,hrAccess,await canReadEmployeeCustomFields(this.scopes,user),await canReadSalaryFieldFilters(this.scopes,user),groups)]}});
    if (!row||!hrAccess&&(row.hrFilters||usesTemplateHrFilters(row.criteriaGroups))) throw new NotFoundException("Không tìm thấy mẫu bảng công.");
    if (write && user.account?.adminRole!=="system_admin" && row.createdById!==user.account?.id) throw new ForbiddenException("Chỉ người tạo hoặc quản trị hệ thống được sửa mẫu.");
    return {...readTemplateCells(row),criteriaGroups:readEmployeeFilterCriteria(row.criteriaGroups,this.pii) as Prisma.JsonValue,description:cleanTemplateNote(row.description),reportNote:cleanTemplateNote(row.reportNote)};
  }
  private async validate(user:AuthenticatedUser,input:AttendanceTemplateDto) {
    const name=input.name.trim(),effectiveFrom=parseAutomaticDate(input.effectiveFrom),effectiveTo=parseAutomaticDate(input.effectiveTo);
    if (!name || !effectiveFrom || (effectiveTo&&effectiveTo<effectiveFrom) || (!input.endNextMonth&&input.toDay<input.fromDay)) throw new BadRequestException("Tên, chu kỳ hoặc thời gian hiệu lực không hợp lệ.");
    compileMealFormula(input.mealShiftFormula,"shift");
    compileMealFormula(input.mealOvertimeFormula,"overtime");
    const formulaRows=compileTemplateFormulas(input.formulaRows);
    if(requiresProtectedReport(formulaRows)&&!await canReadSalaryFieldFilters(this.scopes,user))
      throw new ForbiddenException("Công thức có dữ liệu hạn chế cần quyền xem lương toàn công ty.");
    const readsProfile=profileReferences(formulaRows).size>0;
    if(readsProfile&&!await canReadEmployeeCustomFields(this.scopes,user))
      throw new ForbiddenException("Công thức hồ sơ cần quyền xem nhân sự và dữ liệu nhạy cảm toàn công ty.");
    const standardRules=validateTemplateStandards(input.standardRules);
    const splitModes=templateSplitModes(input);
    const {scope,people,formulaKeywords,catalogs,filterFields,viewerGroups}=await this.options(user);
    const availableSalary=new Set(formulaKeywords.filter(item=>isSalaryKey(item.key)).map(item=>item.key));
    const referenced=monthReferences(formulaRows);
    if([...referenced].some(key=>key.startsWith("SALARY_ALLOW_SALARY_ALLOW_"))){
      const allowances=await this.prisma.salaryComponent.findMany({where:{kind:"allowance",status:"active"},select:{code:true,kind:true}});
      for(const item of allowances){const alias=previousAllowanceKey(item);if(alias)availableSalary.add(alias);}
    }
    for(const key of referenced)if(isSalaryKey(key)&&!availableSalary.has(key))
      throw new BadRequestException("Thành phần lương của từ khóa "+key+" không tồn tại.");
    for(const row of formulaRows)if(row.kind!=="formula"&&row.scope==="MONTH"&&isSalaryKey(row.key))throw new BadRequestException("Từ khóa đã được dành cho dữ liệu lương.");
    const places=formulaKeywords.filter(keyword=>isGpsKey(keyword.key)&&(keyword.scopes as readonly string[]).includes("DATES"));
    for(const row of formulaRows)if(row.scope==="DATES"&&places.some(place=>place.key===row.key))
      throw new BadRequestException(`Từ khóa ${row.key} đã được dùng cho một địa điểm chấm công.`);
    const availableGps=new Set(places.flatMap(place=>"alias" in place&&place.alias?[place.key,place.alias]:[place.key]));
    for(const key of detailSources(formulaRows).gps)if(!availableGps.has(key))
      throw new BadRequestException("Địa điểm chấm công của từ khóa "+key+" không tồn tại.");
    const dynamicKeys=new Set(formulaKeywords.filter(keyword=>keyword.key.startsWith("LEAVE_TYPE_")).flatMap(keyword=>"alias" in keyword&&keyword.alias?[keyword.key,keyword.alias]:[keyword.key]));
    for(const formula of formulaRows)if(formula.key.startsWith("LEAVE_TYPE_")){
      // A former name still reads the source, so it would miss this replacement.
      const type=formulaKeywords.find(keyword=>keyword.key===formula.key&&(keyword.scopes as readonly string[]).includes("MONTH"));
      if(!type)throw new BadRequestException(`Loại nghỉ của từ khóa ${formula.key} không tồn tại.`);
      const former="alias" in type?type.alias:undefined;
      if(former&&monthReferences(formulaRows).has(former))throw new BadRequestException(`Đổi từ khóa ${former} thành ${formula.key} trong các công thức trước khi ghi đè.`);
    }
    for(const formula of formulaRows)for(const key of [...formula.compiled.references,...formula.ranges.map(range=>range.key)])if(key.startsWith("LEAVE_TYPE_")&&!dynamicKeys.has(key))throw new BadRequestException(`Loại nghỉ của từ khóa ${key} không tồn tại.`);
    const ids=new Set(people.map(x=>x.id));
    const viewerRules=parseTemplateViewerRules(input.viewerRules);
    const viewerIds=[...new Set(input.viewerRules?viewerRules.map(rule=>rule.employeeId):input.viewerIds)];
    if(viewerRules.length!==new Set(viewerRules.map(rule=>rule.employeeId)).size)throw new BadRequestException("Mỗi người xem chỉ được khai báo một lần.");
    const groupIds=new Set(viewerGroups.map(group=>group.id));
    if (input.viewerRules && input.viewerRules.length!==viewerRules.length) throw new BadRequestException("Phạm vi xem không hợp lệ.");
    if (input.employeeIds.some(id=>!ids.has(id))||viewerIds.some(id=>!ids.has(id)&&(!input.viewerRules||(!groupIds.has(id)&&!positionAtDepartment(id,viewerGroups))))) throw new ForbiddenException("Nhân sự không thuộc phạm vi được phép.");
    if (input.subjectMode==="list" && !input.employeeIds.length) throw new BadRequestException("Chọn ít nhất một nhân sự.");
    if (input.subjectMode==="criteria" && scope!=="company") throw new ForbiddenException("Cấu hình đối tượng động cần quyền quản lý toàn công ty.");
    const catalogKey={department:"departments",position:"positions",jobTitle:"jobTitles"} as const;
    const allowed=(key:"department"|"position"|"jobTitle",values:string[]) => values.every(id=>catalogs?.[catalogKey[key]]?.some(reference=>reference.id===id)??people.some(x=>x[key]?.id===id));
    if (!allowed("department",input.departmentIds)||!allowed("position",input.positionIds)||!allowed("jobTitle",input.jobTitleIds)) throw new BadRequestException("Điều kiện không hợp lệ.");
    if(input.subjectMode==="criteria"&&input.criteriaGroups&&input.criteriaGroups.length===0&&!input.departmentIds.length&&!input.positionIds.length&&!input.jobTitleIds.length)throw new BadRequestException("Chọn ít nhất một điều kiện đối tượng áp dụng.");
    const criteriaGroups=(input.criteriaGroups??[]).map(group=>({conditions:group.conditions.map(condition=>({...condition,ids:TEMPLATE_FILTER_FIELDS[condition.field]==="catalog"?[...new Set(condition.ids)]:condition.ids.map(value=>value.trim())}))}));
    if(usesSalaryFieldFilters(criteriaGroups)&&!await canReadSalaryFieldFilters(this.scopes,user))throw new ForbiddenException("Điều kiện lương cần quyền xem lương toàn công ty.");
    if(usesEmployeeFieldFilters(criteriaGroups)){
      if(!this.customFields||!await canReadEmployeeCustomFields(this.scopes,user))throw new ForbiddenException("Điều kiện tùy chỉnh cần quyền đọc nhân sự và hồ sơ nhạy cảm toàn công ty.");
      await this.customFields.validateFilters(criteriaGroups.flatMap(group=>group.conditions));
    }
    if(usesTemplateHrFilters(criteriaGroups)&&!filterFields.some(isTemplateHrField))throw new ForbiddenException("Điều kiện hồ sơ cần quyền đọc nhân sự trên toàn công ty.");
    if(criteriaGroups.some(group=>!group.conditions.length||group.conditions.some(condition=>{
      if(!validTemplateFilter(condition))return true;
      if(TEMPLATE_FILTER_FIELDS[condition.field]!=="catalog"||condition.field==="status"||condition.field==="hrDigitalContract")return false;
      if(condition.field==="hrGender")return !condition.ids.every(id=>["female","male","other"].includes(id));
      if(condition.field==="managedDepartment")return !allowed("department",condition.ids);
      if(condition.field==="hrMinimumWageRegion")return !condition.ids.every(id=>catalogs?.minimumWageRegions.some(region=>region.id===id)||people.some(person=>{const values=person.filterValues.hrMinimumWageRegion;return Array.isArray(values)?values.includes(id):values===id;}));
      if(condition.field==="department"||condition.field==="position"||condition.field==="jobTitle")return !allowed(condition.field,condition.ids);
      // Catalog IDs must exist in the scoped options; text/date values are validated by their own operators.
      const field=condition.field as keyof (typeof people)[number]["filterValues"];
      return !condition.ids.every(id=>Object.hasOwn(fixedHrOptions[field]??{},id)||people.some(person=>{const value=person.filterValues[field];return Array.isArray(value)?value.includes(id):value===id;}));
    })))throw new BadRequestException("Nhóm điều kiện không hợp lệ.");
    if(standardRules.some(rule=>!allowed("department",rule.departmentIds)||!allowed("position",rule.positionIds)))throw new BadRequestException("Đối tượng công chuẩn không hợp lệ.");
    return {...input,literalCells:true,customFilters:readsProfile||input.subjectMode==="criteria"&&usesEmployeeFieldFilters(criteriaGroups),hrFilters:input.subjectMode==="criteria"&&usesTemplateHrFilters(criteriaGroups),description:cleanTemplateNote(input.description),reportNote:cleanTemplateNote(input.reportNote),name,effectiveFrom,effectiveTo,splitMode:splitModes[0]??(input.splitMode==="default"?"default":"none"),splitModes,criteriaGroups:(input.subjectMode==="criteria"?criteriaGroups:[]) as Prisma.InputJsonValue,employeeIds:input.subjectMode==="list"?[...new Set(input.employeeIds)]:[],departmentIds:input.subjectMode==="criteria"?[...new Set(input.departmentIds)]:[],positionIds:input.subjectMode==="criteria"?[...new Set(input.positionIds)]:[],jobTitleIds:input.subjectMode==="criteria"?[...new Set(input.jobTitleIds)]:[],viewerIds,viewerRules:viewerRules as Prisma.InputJsonValue,displayColumns:[...new Set(input.displayColumns??[])],includeSecondary:input.includeSecondary??false,calculationFrom:input.calculationFrom??null,formulaRows:(input.formulaRows??[]).map(row=>({...row})) as Prisma.InputJsonValue,standardRules:standardRules.map(rule=>({...rule})) as Prisma.InputJsonValue};
  }
  private auditData(user:AuthenticatedUser,action:string,id:string,before:unknown,after:unknown) {
    const json=(value:unknown)=>value==null?Prisma.DbNull:JSON.parse(JSON.stringify(redactEmployeeFilterCriteria(value))) as Prisma.InputJsonValue;
    return {...this.audit.contextFields(),actorId:user.account?.employeeId??null,action,entityType:"AttendanceTemplate",entityId:id,beforeValue:json(before),afterValue:json(after)};
  }
  async create(user:AuthenticatedUser,input:AttendanceTemplateDto) {
    const data=await this.validate(user,input);
    if(!user.account)throw new ForbiddenException();
    const saved=await this.prisma.$transaction(async tx=>{
      await this.customFields?.lockFilters(tx,input.criteriaGroups?.flatMap(group=>group.conditions)??[]);
      const row=await tx.attendanceTemplate.create({data:{...data,criteriaGroups:sealEmployeeFilterCriteria(data.criteriaGroups,this.pii),accessRestrictions:{create:usesSalaryFieldFilters(data.criteriaGroups)||requiresProtectedReport(compileTemplateFormulas(data.formulaRows))?[{kind:"salary"}]:[]},createdById:user.account!.id}});
      await tx.auditLog.create({data:this.auditData(user,"attendance_template.create",row.id,null,row)});
      return row;
    });
    await this.queueTemplateRecalc(user,saved);
    return {...saved,criteriaGroups:readEmployeeFilterCriteria(saved.criteriaGroups,this.pii) as Prisma.JsonValue};
  }
  async update(user:AuthenticatedUser,id:string,input:AttendanceTemplateDto) {
    const before=await this.existing(user,id,true);
    const standardRules=await standardTargetsForUpdate(this.prisma,before,input.standardRules);
    const data=await this.validate(user,{...input,splitMode:input.splitMode??(input.splitModes===undefined?before.splitMode:undefined),splitModes:input.splitModes??(input.splitMode===undefined?templateSplitModes(before):undefined),displayColumns:input.displayColumns??before.displayColumns,includeSecondary:input.includeSecondary??before.includeSecondary,calculationFrom:input.calculationFrom===undefined?before.calculationFrom:input.calculationFrom,formulaRows:input.formulaRows??before.formulaRows as unknown as AttendanceTemplateDto["formulaRows"],standardRules:standardRules as AttendanceTemplateDto["standardRules"],criteriaGroups:input.criteriaGroups??(Array.isArray(before.criteriaGroups)&&before.criteriaGroups.length?before.criteriaGroups as unknown as AttendanceTemplateDto["criteriaGroups"]:undefined),viewerRules:input.viewerRules??input.viewerIds.map(employeeId=>parseTemplateViewerRules(before.viewerRules).find(rule=>rule.employeeId===employeeId)??{employeeId,mode:"all"})});
    const saved=await this.prisma.$transaction(async tx=>{
      await this.assertConfigurationOpen(id,tx);
      await this.customFields?.lockFilters(tx,(data.criteriaGroups as unknown as {conditions:import("./attendance-template-filters").TemplateFilterCondition[]}[]).flatMap(group=>group.conditions));
      const row=await tx.attendanceTemplate.update({where:{id,updatedAt:before.updatedAt},data:{...data,criteriaGroups:sealEmployeeFilterCriteria(data.criteriaGroups,this.pii),accessRestrictions:{deleteMany:{kind:"salary"},create:usesSalaryFieldFilters(data.criteriaGroups)||requiresProtectedReport(compileTemplateFormulas(data.formulaRows))?[{kind:"salary"}]:[]}}});
      await tx.auditLog.create({data:this.auditData(user,"attendance_template.update",id,before,row)});
      return row;
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
    await this.queueTemplateRecalc(user,saved);
    return {...saved,criteriaGroups:readEmployeeFilterCriteria(saved.criteriaGroups,this.pii) as Prisma.JsonValue};
  }
  private async queueTemplateRecalc(user:AuthenticatedUser,template:Prisma.AttendanceTemplateGetPayload<Record<string,never>>){
    try{
    if(!template.active||!template.calculationFrom)return;
    const timezone=await this.calculation.timezone(),today=localDate(Date.now(),timezone);
    const from=[`${template.calculationFrom}-01`,template.effectiveFrom.toISOString().slice(0,10)].sort()[1];
    const to=[today,template.effectiveTo?.toISOString().slice(0,10)??today].sort()[0];
    if(from>to)return;
    const scope=await this.scopes.resolve(user,[ATTENDANCE_SETUP_PERMISSION]);
    const people=await this.prisma.employee.findMany({where:{AND:[this.scopes.employeeWhere(scope),await loadTemplateSubjects(this.prisma,template,from,to,undefined,this.customFields)]},select:{id:true}});
    if(!people.length)return;
    const locked=await this.prisma.attendancePeriod.findMany({where:{month:{gte:from.slice(0,7),lte:to.slice(0,7)},status:"locked"},select:{month:true}});
    const closed=new Set(locked.map(p=>p.month));
    const periods=closed.size?monthChunks(from,to).filter(p=>!closed.has(p.from.slice(0,7))):[{from,to}];
    const overtimeReportFormula=reportOvertimeFormula(template.formulaRows);
    for(const period of periods)await this.recalc.request({...period,employeeIds:people.map(p=>p.id),reason:"policy",overtimeReportFormula,requestedById:user.account?.id});
    }catch(error){this.logger.warn(`Template ${template.id} saved; recalculation could not start: ${error instanceof Error?error.message:error}`);}
  }
  async detail(user:AuthenticatedUser,id:string,shared=false){
    const row=await this.existing(user,id,false,shared);
    const [visible]=await visibleStandardTargets(this.prisma,[row]);
    return visible;
  }
  async setStatus(user:AuthenticatedUser,ids:string[],active:boolean){
    const rows=await Promise.all([...new Set(ids)].map(id=>this.existing(user,id,true)));
    return this.prisma.$transaction(async tx=>{
      const updated=[];
      for(const before of rows){
        await this.assertConfigurationOpen(before.id,tx);
        const after=await tx.attendanceTemplate.update({where:{id:before.id,updatedAt:before.updatedAt},data:{active}});
        await tx.auditLog.create({data:this.auditData(user,"attendance_template.status",before.id,before,after)});
        updated.push(readTemplateCells(after));
      }
      return updated;
    },{isolationLevel:Prisma.TransactionIsolationLevel.Serializable});
  }
  async recalculate(user:AuthenticatedUser,id:string,month:string,mode:"all"|"missing"){
    const template=await this.existing(user,id,true);
    const period=await this.prisma.attendanceTemplatePeriod.findUnique({where:{templateId_month:{templateId:id,month}},select:{lockedAt:true}});
    if(period?.lockedAt)throw new ConflictException("Bảng công này đã chốt. Mở chốt trước khi tính lại.");
    if(!template.active)throw new BadRequestException("Mẫu bảng công đã ngừng sử dụng.");
    const {from,to}=attendanceTemplateBounds(month,template);
    const [scope,readScope,departments,locked]=await Promise.all([
      this.scopes.resolve(user,[ATTENDANCE_SETUP_PERMISSION]),this.scopes.resolve(user,ATTENDANCE_READ_PERMISSIONS),
      this.prisma.department.findMany({select:{id:true,name:true,parentId:true,permissionStructure:true}}),
      this.prisma.attendancePeriod.findMany({where:{month:{gte:from.slice(0,7),lte:to.slice(0,7)},status:"locked"},select:{month:true}})
    ]);
    if(locked.length)throw new ConflictException(`Kỳ có tháng đã chốt: ${locked.map(row=>row.month).join(", ")}. Mở chốt trước khi tính lại.`);
    const viewerWhere=await attendanceTemplateViewerWhere(this.prisma,user,template,departments);
    const zone = await this.calculation.timezone();
    const today = localDate(Date.now(), zone);
    const last = to < today ? to : today;
    const people = last < from ? [] : await this.prisma.employee.findMany({
      where: { AND: [this.scopes.employeeWhere(scope), this.scopes.employeeWhere(readScope), viewerWhere,
        await loadTemplateSubjects(this.prisma,template,from,to,undefined,this.customFields),
        { startDate: { lt: new Date(zonedInstant(addDays(last, 1), 0, zone)) } },
        { OR: [{ endDate: null }, { endDate: { gte: new Date(zonedInstant(from, 0, zone)) } }] }
      ] },
      select: { id: true, startDate: true, endDate: true }
    });
    let ids = people.map(person => person.id);
    if (mode === "missing" && ids.length) {
      const present = await this.prisma.attendanceDay.findMany({
        where: { employeeId: { in: ids }, workDate: { gte: new Date(from), lte: new Date(last) } },
        select: { employeeId: true, workDate: true }
      });
      ids = [...coverage(people, present, from, last, zone)]
        .filter(([, window]) => window.computed < window.expected).map(([id]) => id);
    }
    const job=ids.length?await this.recalc.request({from,to,employeeIds:ids,reason:"manual",overtimeReportFormula:reportOvertimeFormula(template.formulaRows),requestedById:user.account?.id}):null;
    await this.prisma.auditLog.create({data:this.auditData(user,mode==="missing"?"attendance_template.add_people":"attendance_template.recalculate",id,null,{month,from,to,employeeIds:ids,jobId:job?.id??null})});
    return {count:ids.length,job};
  }
  async people(user:AuthenticatedUser,id:string,query:AttendanceTemplateReportDto){
    const template=await this.existing(user,id);
    const {from,to}=attendanceTemplateBounds(query.month,template);
    const scope=await this.scopes.resolve(user,ATTENDANCE_READ_PERMISSIONS);
    const departments=await this.prisma.department.findMany({select:{id:true,name:true,parentId:true,permissionStructure:true}});
    const viewerWhere=await attendanceTemplateViewerWhere(this.prisma,user,template,departments);
    const readable=this.scopes.employeeWhere(scope);
    const where:Prisma.EmployeeWhereInput={AND:[readable,viewerWhere,await loadTemplateSubjects(this.prisma,template,from,to,undefined,this.customFields),query.q?{OR:[{code:{contains:query.q,mode:"insensitive"}},{fullName:{contains:query.q,mode:"insensitive"}}]}:{}]};
    const {skip,take}=pageArgs(query);
    // Configuration membership does not depend on generated attendance days, employment dates, or active status.
    const [items,total,viewers,referencePeople]=await Promise.all([
      this.prisma.employee.findMany({where,select:person,skip,take,orderBy:[sortArgs(query,["code","fullName"] as const,"code"),{id:"asc"}]}),
      this.prisma.employee.count({where}),
      this.prisma.employee.findMany({where:{AND:[readable,{id:{in:template.viewerIds}}]},select:{id:true,fullName:true}}),
      this.prisma.employee.findMany({where:readable,select:{department:{select:{id:true,name:true}},position:{select:{id:true,name:true}}},distinct:["departmentId","positionId"]})
    ]);
    const catalogs=await loadTemplateCatalogs(this.prisma,scope.level==="company",referencePeople.map(row=>({...row,jobTitle:null})));
    const groups=scope.level==="company"&&template.viewerIds.some(key=>key.startsWith("@"))
      ? viewerGroupCatalog(catalogs,await viewerRoles(this.prisma,user)) : [];
    const selectedGroups=template.viewerIds.flatMap(key=>{
      const group=groups.find(entry=>entry.id===key)??positionAtDepartment(key,groups);
      return group?[{id:key,fullName:group.name+" ("+group.category+")"}]:[];
    });
    return {...paginated(items,total,query),viewers:[...viewers,...selectedGroups],references:{departments:catalogs.departments,positions:catalogs.positions}};
  }
  async history(user:AuthenticatedUser,id:string,month:string){
    await this.existing(user,id);
    if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))throw new BadRequestException("Tháng không hợp lệ.");
    const labels:Record<string,string>={"attendance_template.create":"đã tạo mẫu bảng chấm công","attendance_template.update":"đã cập nhật cấu hình mẫu","attendance_template.status":"đã đổi trạng thái mẫu","attendance_template.recalculate":"đã yêu cầu tính lại bảng công","attendance_template.add_people":"đã cập nhật nhân sự mới trong kỳ","attendance_template.lock":"đã chốt bảng công","attendance_template.unlock":"đã mở chốt bảng công","attendance_template.requests_lock":"đã chốt đơn từ của bảng công","attendance_template.requests_unlock":"đã mở chốt đơn từ của bảng công","attendance_template.import":"đã import dữ liệu công trong phạm vi mẫu"};
    const records=await this.prisma.auditLog.findMany({where:{entityType:"AttendanceTemplate",entityId:id,action:{in:Object.keys(labels)},OR:[{action:{in:["attendance_template.create","attendance_template.update","attendance_template.status"]}},{afterValue:{path:["month"],equals:month}}]},orderBy:[{createdAt:"desc"},{id:"desc"}],take:100,select:{id:true,action:true,createdAt:true,employee:{select:{fullName:true}}}});
    return {items:records.map(record=>({id:record.id,at:record.createdAt.toISOString(),actor:id===COMPANY_ATTENDANCE_TEMPLATE_ID && record.action==="attendance_template.create" ? "Hệ thống" : record.employee?.fullName??"Quản trị hệ thống",action:record.action,label:labels[record.action],detail:null,tone:"info" as const}))};
  }
  private async assertConfigurationOpen(id:string,tx:Pick<Prisma.TransactionClient,"attendanceTemplatePeriod">){
    if(await tx.attendanceTemplatePeriod.findFirst({where:{templateId:id,OR:[{lockedAt:{not:null}},{requestsLockedAt:{not:null}}]},select:{month:true}}))throw new ConflictException("Mẫu có kỳ đã chốt công hoặc chốt đơn. Mở chốt trước khi đổi cấu hình.");
  }
  async calculationFile(user:AuthenticatedUser,request:CalculationFileDto) {
    const {employeeId,month,templateId,segmentFrom}=request;
    const salary=await canReadSalaryFieldFilters(this.scopes,user);
    const keywords=(await this.keywords()).formulaKeywords.filter(k=>salary||!isSalaryKey(k.key));
    const files:ReturnType<typeof calculationWorkbook>[]=[];
    const data=await this.report(user,templateId??"system",{month,page:1,limit:1},true,false,{
      request,keywords,salary,
      capture:(trace,timezone)=>files.push(calculationWorkbook(trace,keywords,timezone))
    });
    const row=data.items.find(r=>r.employee.id===employeeId&&r.segment?.from===segmentFrom);
    if(!row||files.length!==1)throw new NotFoundException("Không có dòng chấm công phù hợp. Tải lại bảng công.");
    if(templateId){
      const period=await this.prisma.attendanceTemplatePeriod.findUnique({where:{templateId_month:{templateId,month}}});
      if(period?.lockedAt){
        // Historical snapshots do not contain every punch or input. Refuse to
        // substitute changed values for what was actually approved.
        const snapshot=period.snapshot&&openAttendanceReport<typeof data>(period.snapshot,this.pii,templateId,month);
        // Each export includes cycle totals. Check sibling segments of this employee too.
        const figures=(report:typeof data)=>JSON.parse(JSON.stringify(report.items.filter(r=>r.employee.id===employeeId)
          .map(r=>[r.segment?.from,r.segment?.to,r.totalUnits,r.segment?r.calculatedCore:null,
            r.formulaValues,r.formulaTotals,r.cells.map(c=>[c.date,c.result,c.formulaValues])])));
        if(!period.employeeIds.includes(employeeId)||!snapshot||!isDeepStrictEqual(figures(snapshot),figures(data))||!isDeepStrictEqual(snapshot.template.formulaRows,data.template.formulaRows))
          throw new ConflictException("Dữ liệu hiện tại khác bảng đã chốt. Không thể xuất file tính công.");
      }
    }
    const body=await files[0]();
    await this.prisma.auditLog.create({data:{...this.auditData(user,"attendance.calculation.export",employeeId,null,{month,templateId,segmentFrom}),entityType:"Employee"}});
    return {body,filename:calculationFilename(row.employee.code,row.employee.fullName)};
  }

  private async openingTarget(user:AuthenticatedUser,input:OpeningQuery){
    const template=input.templateId?await this.existing(user,input.templateId,true):null;
    if(template&&!template.active)throw new BadRequestException("Mẫu bảng công đã ngừng sử dụng.");
    const {from,to}=attendanceTemplateBounds(input.month,template??{fromDay:1,toDay:31,endNextMonth:false,effectiveFrom:new Date("1900-01-01"),effectiveTo:null});
    const timezone=await this.calculation.timezone();
    const scope=await this.scopes.resolve(user,["permission.attendance.manage"]);
    const read=await this.scopes.resolve(user,ATTENDANCE_READ_PERMISSIONS);
    const conditions:Prisma.EmployeeWhereInput[]=[
      this.scopes.employeeWhere(scope),this.scopes.employeeWhere(read),
      {startDate:{lt:new Date(zonedInstant(addDays(to,1),0,timezone))}},
      {OR:[{endDate:null},{endDate:{gte:new Date(zonedInstant(from,0,timezone))}}]}
    ];
    if(template){
      const departments=await this.prisma.department.findMany({select:{id:true,name:true,parentId:true,permissionStructure:true}});
      conditions.push(await attendanceTemplateViewerWhere(this.prisma,user,template,departments),
        await loadTemplateSubjects(this.prisma,template,from,to,undefined,this.customFields));
    }
    const people=await this.prisma.employee.findMany({where:{AND:conditions},select:{id:true,code:true,attendanceCode:true}});
    return {people,template,timezone};
  }

  async openingCount(user:AuthenticatedUser,input:OpeningQuery){
    const {people}=await this.openingTarget(user,input);
    const count=await this.prisma.overtimeOpening.count({where:{year:Number(input.year),employeeId:{in:people.map(p=>p.id)}}});
    return {count};
  }

  async openingImport(user:AuthenticatedUser,input:OpeningInput,file?:Express.Multer.File){
    const {people,template,timezone}=await this.openingTarget(user,input);
    const cutoff=input.action==="replace"?openingCutoff(input,template,localDate(Date.now(),timezone)):null;
    const rows=input.action==="clear"?new Map<string,number[]>():await openingRows(file,people,input.action==="remove");
    return saveOpening(this.prisma,input,people.map(p=>p.id),rows,cutoff,{
      ...this.audit.contextFields(),actorId:user.account?.employeeId??null,actorAccountId:user.account!.id,
      action:"attendance.overtime_opening."+input.action,entityType:"OvertimeOpening",entityId:input.templateId??input.year
    },template?.updatedAt);
  }

  private async reportScope(user: AuthenticatedUser, id: string, query: AttendanceTemplateReportDto, personal = false, file?: CalculationCapture) {
    if(personal&&!user.account?.employeeId)throw new ForbiddenException("Tài khoản chưa gắn với hồ sơ nhân sự.");
    const system=file&&!file.request.templateId;
    const stored=system?systemBoard(file.request.employeeId):personal?await this.prisma.attendanceTemplate.findFirst({where:{id,active:true}}):await this.existing(user,id,false,query.shared==="1");
    const template=stored&&readTemplateCells(stored);
    if(!template)throw new NotFoundException("Không tìm thấy mẫu bảng công.");
    if(!template.active)throw new BadRequestException("Mẫu bảng công đã ngừng sử dụng.");
    const {from,to}=attendanceTemplateBounds(query.month,template);
    const timezone=await this.calculation.timezone();
    const today=localDate(Date.now(),timezone), dates=datesBetween(from,to);
    const scope:ResolvedScope=personal?{level:"self",departmentIds:[],employeeIds:[user.account!.employeeId!]}:await this.scopes.resolve(user,ATTENDANCE_READ_PERMISSIONS);
    const departments=await this.prisma.department.findMany({select:{id:true,name:true,code:true,businessUnit:true,departmentType:true,parentId:true,permissionStructure:true,isManagementUnit:true,defaultShiftId:true}});
    const viewerWhere = personal||system ? {} : query.shared === "1"
      ? await sharedBoardScope(this.prisma, user, template, departments)
      : await attendanceTemplateViewerWhere(this.prisma, user, template, departments);
    const subjectWhere=system?{}:await loadTemplateSubjects(this.prisma,template,from,to,personal?[user.account!.employeeId!]:undefined,this.customFields);
    const membership:Prisma.EmployeeWhereInput[]=[this.scopes.employeeWhere(scope),viewerWhere,subjectWhere,
      {startDate:{lt:new Date(zonedInstant(addDays(to,1),0,timezone))}},
      {OR:[{endDate:null},{endDate:{gte:new Date(zonedInstant(from,0,timezone))}}]},
    ];
    const baseWhere:Prisma.EmployeeWhereInput={AND:[...membership,...(file?[{id:file.request.employeeId}]:[]),
      query.q?{OR:[{code:{contains:query.q,mode:"insensitive"}},{fullName:{contains:query.q,mode:"insensitive"}}]}:{},
      attendanceTabFilterWhere(parseAttendanceTabFilter(query.filter),departments)]};
    const {skip,take}=pageArgs(query);
    const policy=await this.calculation.getPolicy();
    const split=templateSplitModes(template,policy?.timesheetSplit);
    const where = await mealOrganizationScope(this.prisma,baseWhere,query,from,split.length ? (person,changes)=>{
      const states = templateEmploymentDays(dates,{department:person.department,position:person.position,jobTitle:null},changes);
      const start = localDate(person.startDate.getTime(),timezone);
      const end = person.endDate && localDate(person.endDate.getTime(),timezone);
      const active = dates.filter(date=>date>=start && (!end || date<=end));
      return (split.includes("organization") ? active : [active[0]??from]).map(date=>states.get(date)!);
    } : undefined);
    const orderBy: Prisma.EmployeeOrderByWithRelationInput[] = mealOrderBy(query) ?? [{code:"asc"},{id:"asc"}];
    return { template, from, to, timezone, today, dates, departments, membership, policy, split, page: { where, skip, take, orderBy } };
  }

  async reportVersion(user: AuthenticatedUser, id: string, query: AttendanceTemplateReportDto) {
    const { page, from, to, today } = await this.reportScope(user, id, query);
    const period = await this.prisma.attendanceTemplatePeriod.findUnique({
      where: { templateId_month: { templateId: id, month: query.month } }, select: { lockedAt: true }
    });
    if (period?.lockedAt) return { version: null };
    const people = await this.prisma.employee.findMany({ ...page, select: { id: true } });
    const totals = await this.prisma.attendanceDay.aggregate({
      where: { employeeId: { in: people.map(p => p.id) }, workDate: { gte: new Date(from), lte: new Date(to) } },
      _count: true, _sum: { punchCount: true }, _max: { calculatedAt: true }
    });
    return { version: punchVersion(today, people, totals._count, totals._sum.punchCount ?? 0, totals._max.calculatedAt?.getTime() ?? 0) };
  }

  async report(user:AuthenticatedUser,id:string,query:AttendanceTemplateReportDto,allFormulaColumns:boolean | "punctuality"=false,personal=false,file?:CalculationCapture) {
    const { template, from, to, timezone, today, dates, departments, membership, policy, split, page } =
      await this.reportScope(user, id, query, personal, file);
    const { where } = page;
    const [people,total]=await Promise.all([this.prisma.employee.findMany({...page,select:{...planPersonSelect,...person,standardWorkdays:split.includes("standard")||split.includes("job_standard"),profileData:split.includes("work_form"),department:{select:{id:true,name:true,defaultShiftId:true}}}}),this.prisma.employee.count({where})]);
    // Read the jobs before the results. If a worker finishes mid-report the
    // browser will fetch the new figures once more instead of keeping stale fines.
    const pendingJobs = await pendingBoardJobs(this.prisma, from, to < today ? to : today);
    const visibleIds = new Set(people.map(person => person.id));
    const recalculatingPunches = pendingJobs.some(job => job.reason === "hand_punch" &&
      Array.isArray(job.employeeIds) && job.employeeIds.some(id => typeof id === "string" && visibleIds.has(id)));
    const results=await this.prisma.attendanceDay.findMany({where:{employeeId:{in:people.map(x=>x.id)},workDate:{gte:new Date(from),lte:new Date(to)}},select:{id:true,employeeId:true,workDate:true,shiftId:true,policySnapshot:true,flags:true,workUnits:true,paidLeaveUnits:true,workedMinutes:true,overtimeMinutes:true,status:true,lateMinutes:true,earlyMinutes:true,nightMinutes:true,outsideShiftMinutes:true,punchCount:true,lastChangeSource:true,calculatedAt:true,holidayType:true,checkIn:true,checkOut:true,scheduledStart:true,scheduledEnd:true,otNormalDayMinutes:true,otNormalNightMinutes:true,otRestDayMinutes:true,otRestNightMinutes:true,otHolidayDayMinutes:true,otHolidayNightMinutes:true}});
    // Derive the baseline from exactly the rows used below. A separate read here
    // could miss a machine sync that commits while the formulas are being rendered.
    const version = punchVersion(today, people, results.length,
      results.reduce((n, day) => n + (day.punchCount ?? 0), 0),
      results.reduce((t, day) => Math.max(t, day.calculatedAt?.getTime() ?? 0), 0));
    const byDay=new Map(results.map(x=>[x.employeeId+":"+x.workDate.toISOString().slice(0,10),x]));
    const shiftFormula=compileMealFormula(template.mealShiftFormula,"shift"),overtimeFormula=compileMealFormula(template.mealOvertimeFormula,"overtime");
    const formulas=compileTemplateFormulas(template.formulaRows);
    const monthKeys=monthReferences(formulas);
    const fields=missionFields(formulas);
    const details=detailSources(formulas);
    if(file){
      if(!people.length)throw new NotFoundException("Không tìm thấy nhân sự trong bảng công.");
      Object.assign(details,{punches:true,leave:true,carry:true,outside:true,overtime:true});
      for(const key of ["FULL_CHECKINOUT","DATE_END_PROBATION",...furloughKeys])monthKeys.add(key);
      if(file.salary)for(const {key} of file.keywords)if(isSalaryKey(key))monthKeys.add(key);
      // Place counts are protected like pay, so fill those columns only for the same readers.
      if(file.salary)details.gps=[...new Set([...details.gps,...file.keywords.filter(k=>isGpsKey(k.key)&&k.scopes.includes("DATES")).map(k=>k.key)])];
    }
    const salaryNeeded=file?.salary||readsMonthKeys(formulas,salaryKeys), compensationNeeded=!!file||readsMonthKeys(formulas,compensationKeys);
    const profileKeys=profileReferences(formulas);
    if(profileKeys.size&&!personal&&!await canReadEmployeeCustomFields(this.scopes,user))
      throw new ForbiddenException("Không có quyền đọc dữ liệu hồ sơ nhân sự.");
    if((salaryNeeded||fields.size>0||profileKeys.size>0)&&!personal&&!await canReadSalaryFieldFilters(this.scopes,user))throw new ForbiddenException("Không có quyền xem lương.");
    const extraScopes = new Set<ExtraTemplateScope | "CORRECTIONS">(EXTRA_TEMPLATE_SCOPES.filter(scope =>
      formulas.some(row => row.scope === scope || row.ranges.some(range => range.scope === scope))));
    // Even an empty formula grid shows approved trips and includes their
    // built-in credits. No financial fields are requested by default.
    extraScopes.add("MISSIONS");
    // Count approved forgotten punches even on a plain board, without fetching device logs.
    extraScopes.add("CORRECTIONS");
    if(file)extraScopes.add("MEETINGS");
    if(details.punches)extraScopes.add("CHECKINOUTS");
    // The punctuality reports need only the fine amounts for the authorized
    // days. A template can hide those columns on both attendance boards.
    const formulaColumns=formulas.filter(row=>allFormulaColumns === "punctuality"
      ? (row.scope === "DATES" || row.scope === "SHIFTS") &&
        (row.key === "CAL_FINE_LATE" || row.key === "CAL_FINE_SOON")
      : allFormulaColumns || (personal ? row.personal : row.company)
    ).map(({scope,kind,key,label,result,description,displayLabel})=>({scope,kind,key,label:displayLabel?.trim()||label,result,description}));
    const standardRules=validateTemplateStandards(template.standardRules);
    const standardOf=await this.standards.resolverFor(query.month);
    const display=templateDisplay(template.displayMode,policy?.timesheetDisplay);
    const personalDisplay=templateDisplay(!template.displayMode||template.displayMode==="default"?"hours_shift":template.displayMode,policy?.timesheetDisplay);
    const ids=people.map(p=>p.id);
    const columns=template.displayColumns??[];
    const hasOvertime=results.some(hasTemplateOvertime);
    // Scoped groups can leave people unmatched even when no formula reads TOTAL_SHIFT.
    // Closing a period (all columns) keeps the figures the employee will read later.
    const withStatistics=personal||allFormulaColumns===true;
    const needsSchedule=!!file||withStatistics||hasOvertime||split.includes("shift_type")||formulas.length>0||columns.includes("scheduledShiftCount")
      ||!standardRules.some(rule=>!rule.departmentIds.length&&!rule.positionIds.length)
      ||standardRules.some(rule=>rule.mode==="scheduled_shifts"||/\bTOTAL_SHIFT\b/i.test(rule.expression));
    const needsLeave=!!file||hasOvertime||columns.includes("daysOff")||columns.includes("dates")||columns.includes("annualLeaveUnits")||columns.includes("compensatoryUnits")||formulas.length>0;
    const annualNeeded=furloughKeys.some(key=>monthKeys.has(key));
    const needsWorkplaces=ids.length&&monthKeys.has("WORK_PLACE_ALL")&&!formulas.some(f=>f.scope==="MONTH"&&f.key==="WORK_PLACE_ALL");
    const [extraShifts,counts,profiles,postings,annualConfig,leaveData,compPolicy,contracts]=await Promise.all([
      file||readsShiftMore(details.refs)?shiftMoreInputs(this.prisma,ids,from,to).then(rows=>shiftMoreRows(rows,from,to)):null,
      needsWorkplaces?this.prisma.employee.findMany({where:{AND:membership},select:{id:true}})
        .then(all=>workplaceInputs(this.prisma,all.map(e=>e.id),from,to)).then(workplaceHeadcounts):null,
      loadProfileInputs(this.prisma,ids,profileKeys,from,to,{month:query.month,pii:this.pii}),
      readPostings(this.prisma,ids,profileKeys,this.pii),
      annualNeeded&&ids.length?furloughSettings(this.prisma):null,
      (needsLeave||withStatistics)&&ids.length?loadTimesheetLeave(this.prisma,ids,from,to,timezone,true,annualNeeded,details.leave):null,
      columns.includes("compensatoryUnits")||compensationNeeded?readOvertimePolicy(this.prisma):null,
      (annualNeeded||file||columns.includes("workplace")||formulas.length>0)&&ids.length?this.prisma.contract.findMany({where:{employeeId:{in:ids},status:{in:["active","superseded","terminated"]},startDate:{lte:new Date(to)},AND:[{OR:[{endDate:null},{endDate:{gte:new Date(from)}}]},{OR:[{terminatedAt:null},{terminatedAt:{gte:new Date(from)}}]}]},select:{id:true,code:true,type:true,contractTypeId:true,contractType:{select:{name:true,durationMonths:true,isProbation:true}},workingHours:true,signedDate:true,workMode:true,employeeId:true,startDate:true,endDate:true,terminatedAt:true,workplaceId:true,appendices:{where:{effectiveFrom:{lte:new Date(to)}},select:{code:true,effectiveFrom:true,effectiveTo:true,changes:true},orderBy:[{effectiveFrom:"desc"},{id:"asc"}]}},orderBy:[{startDate:"desc"},{id:"asc"}]}):[]
    ]);
    const leave=needsLeave?leaveData:null;
    const [autoRules,decisionRows,probationRows]=await Promise.all([
      monthKeys.has("FULL_CHECKINOUT")?templateAutomaticRules(this.prisma,ids,from,to):[],
      decisionFacts(this.prisma,ids,from,to,monthKeys),
      monthKeys.has("DATE_END_PROBATION")?employeeProbationExpiries(this.prisma,ids):[]
    ]);
    const autoPeople=fullyAutomaticPeople(autoRules,from,to);
    const decisions=decisionValues(decisionRows,this.pii,monthKeys);
    const probationEnds=new Map(probationRows.map(row=>[row.employeeId,row.endDate?.toISOString().slice(0,10)??""]));
    const movements=(compensationNeeded||columns.includes("compensatoryUnits"))&&compPolicy&&ids.length?await loadCompensation(this.prisma,ids,compPolicy,from,to,timezone):null;
    const compType=compPolicy?await this.prisma.leaveType.findUnique({where:{id:compPolicy.leaveTypeId},select:{code:true}}):null;
    const workplaceIds=[...new Set(contracts.flatMap(c=>[c.workplaceId,...c.appendices.map(a=>{const v=(a.changes as {workplaceId?:unknown}|null)?.workplaceId;return typeof v==="string"?v:null;})].filter((id):id is string=>Boolean(id))))];
    const workplaceNames=new Map((workplaceIds.length?await this.prisma.workplace.findMany({where:{id:{in:workplaceIds}},select:{id:true,name:true}}):[]).map(w=>[w.id,w.name]));
    const limits=!!file||readsOvertimeLimits(formulas);
    const priorFrom=limits?overtimeHistoryFrom(from,template):details.carry?addDays(from,-1):from;
    const gapsEnabled=details.outside&&Boolean(policy?.outsidePunchGaps);
    const detail=await loadDetails(this.prisma,ids,from,to<today?to:today,timezone,details,gapsEnabled);
    const [historyRows,shiftRows,annualRows,splitContracts,payProfiles,jobTitles,priorOvertime]=await Promise.all([
      split.length&&ids.length?this.prisma.employeeWorkHistory.findMany({where:{employeeId:{in:ids},effectiveDate:{gt:new Date(from)}},orderBy:[{effectiveDate:"asc"},{createdAt:"asc"}],select:{employeeId:true,kind:true,effectiveDate:true,before:true,after:true}}):[],
      (needsSchedule||display==="work_total"||columns.includes("overtimeUnits")||template.overtimeDailyLimit&&template.overtimeDailyLimit!=="default")&&ids.length?this.prisma.shift.findMany():[],
      template.overtimeAnnualLimit&&ids.length&&from<=today?this.prisma.attendanceDay.findMany({where:{employeeId:{in:ids},workDate:{gte:new Date(from.slice(0,4)+"-01-01"),lte:new Date(to<today?to:today)},overtimeMinutes:{gt:0}},select:{employeeId:true,workDate:true,overtimeMinutes:true}}):[],
      ids.length&&split.some(mode=>mode==="contract"||mode==="work_form")?this.prisma.contract.findMany({where:{employeeId:{in:ids},startDate:{lte:new Date(to)},status:{in:["active","superseded","terminated"]}},select:{id:true,type:true,contractTypeId:true,employeeId:true,startDate:true,endDate:true,terminatedAt:true,workMode:true,appendices:{select:{effectiveFrom:true,effectiveTo:true,changes:true}}}}):[],
      ids.length&&(salaryNeeded||split.some(mode=>mode==="position_salary"||mode==="allowance"))?this.prisma.salaryProfile.findMany({where:{employeeId:{in:ids},effectiveFrom:{lte:new Date(to)},OR:[{effectiveTo:null},{effectiveTo:{gte:new Date(from)}}]},select:{employeeId:true,sourceType:true,sourceId:true,effectiveFrom:true,effectiveTo:true,insuranceSalary:salaryNeeded,lines:{select:{amount:true,component:{select:{id:true,kind:true,code:true,taxable:true}}}}},orderBy:[{effectiveFrom:"desc"},{createdAt:"desc"},{id:"desc"}]}):[],
      (file||split.includes("level")||formulas.length>0)?this.prisma.jobTitle.findMany({select:{id:true,levelId:true,level:{select:{name:true}}}}):[],
      priorFrom<from&&ids.length&&priorFrom<=today?this.prisma.attendanceDay.findMany({
        where:{employeeId:{in:ids},workDate:{gte:new Date(priorFrom),lt:new Date(from),lte:new Date(today)},overtimeMinutes:{gt:0}},
        select:{employeeId:true,workDate:true,shiftId:true,policySnapshot:true,overtimeMinutes:true,otNormalDayMinutes:true,otNormalNightMinutes:true,otRestDayMinutes:true,otRestNightMinutes:true,otHolidayDayMinutes:true,otHolidayNightMinutes:true}
      }):[]
    ]);
    const salaryRows = await contractPayPeriods(this.prisma, payProfiles, new Date(from));
    const history=new Map<string,SplitChange[]>();
    for(const row of historyRows)history.set(row.employeeId,[...(history.get(row.employeeId)??[]),{date:row.effectiveDate.toISOString().slice(0,10),kind:row.kind,before:row.before as SplitChange["before"],after:row.after as SplitChange["after"]}]);
    const shifts=new Map(shiftRows.map(shift=>[shift.id,{...shift,workUnits:shift.sourceWorkUnits ?? shift.workUnits}]));
    const employment=new Map(people.map(person=>[person.id,{
      start:localDate(person.startDate.getTime(),timezone),
      end:person.endDate?localDate(person.endDate.getTime(),timezone):null
    }]));
    const markers=new Set<string>();
    const extraRows=await loadTemplateExtraSources(this.prisma,ids,from,to,today,timezone,extraScopes,
      templateRequestWindows(results,shifts),templateMissionCredits(results),{fields,employment,markers,gps:details.gps});
    const openings=new Map<string,{cutoff:string;hours:number[]}>();
    const annual=new Map<string,number>();
    if((limits||template.overtimeAnnualLimit)&&ids.length){
      const saved=await this.prisma.overtimeOpening.findMany({
        where:{employeeId:{in:ids},year:Number(from.slice(0,4)),cutoff:{lt:new Date(from)}}
      });
      for(const opening of saved){
        const key=opening.employeeId+":"+opening.year;
        openings.set(key,{cutoff:opening.cutoff.toISOString().slice(0,10),hours:opening.hours});
        annual.set(key,opening.hours.reduce((total,value)=>total+value,0)*60);
      }
    }
    for(const row of annualRows){const key=row.employeeId+":"+row.workDate.getUTCFullYear();if(row.workDate.toISOString().slice(0,10)>(openings.get(key)?.cutoff??""))annual.set(key,(annual.get(key)??0)+row.overtimeMinutes);}
    const dayShiftInfo=(row:Pick<(typeof results)[number],"policySnapshot"|"shiftId">)=>{
      const snapshot=row.policySnapshot as {shiftParts?:{shiftId:string}[]}|null;
      const partIds=snapshot?.shiftParts?.length?snapshot.shiftParts.map(part=>part.shiftId):row.shiftId?[row.shiftId]:[];
      const resolved=partIds.map(id=>shifts.get(id));
      if(!partIds.length||resolved.some(shift=>!shift))return null;
      return {minutes:resolved.reduce((sum,shift)=>sum+requiredMinutesFor(shift!),0),units:resolved.reduce((sum,shift)=>sum+Number(shift!.workUnits),0)};
    };
    const [assignments,holidays,plans]=needsSchedule?await Promise.all([
      this.prisma.shiftAssignment.findMany({where:{employeeId:{in:people.map(p=>p.id)},date:{gte:new Date(from),lte:new Date(to)}},select:{id:true,employeeId:true,date:true,shiftId:true,note:true,updatedAt:true}}),
      calendarRows(this.prisma,from,to),loadAssignmentPlans(this.prisma,from,to)
    ]):[[],[],[]];
    const factsForPlan=assignmentFacts(plans);
    const byAssignment=new Map(assignments.map(a=>[a.employeeId+":"+a.date.toISOString().slice(0,10),a]));

    const paidByEmployee=new Map<string,Parameters<typeof overtimeLedger>[0]>();
    if(limits||details.carry)for(const row of [...priorOvertime,...results]){
      const date=row.workDate.toISOString().slice(0,10);
      if(!hasTemplateOvertime(row)||date>today)continue;
      const datesForPerson=paidByEmployee.get(row.employeeId)??[];
      datesForPerson.push({date,planned:dayShiftInfo(row)?.minutes??0,parts:paidParts(row,null,{},timezone)});
      paidByEmployee.set(row.employeeId,datesForPerson);
    }
    const rows=people.flatMap(employee=>{
      const ledger=limits?overtimeLedger(paidByEmployee.get(employee.id)??[],template.overtimeDailyLimit,template.overtimeAnnualLimit,from,openings.get(employee.id+":"+from.slice(0,4))):undefined;
      const states=templateEmploymentDays(dates,{...attendanceTerms(employee),department:employee.department,position:employee.position,jobTitle:employee.jobTitle},history.get(employee.id)??[]);
      const employeePay=salaryRows.filter(row=>row.employeeId===employee.id);
      const salaryAt=templateSalaryFacts(split.some(mode=>mode==="position_salary"||mode==="allowance")?employeePay:[],value=>String(this.pii.decryptAmount(value,{table:"SalaryProfileLine",column:"amount"})));
      const byHoliday=new Map(dates.map(date=>{
        const state=states.get(date)!;
        return [date,dayMap(holidays,{departmentId:state.department.id,positionId:state.position?.id,jobTitleId:state.jobTitle?.id}).get(date)];
      }));
      const planValues=new Map<string,ReturnType<typeof factsForPlan>>();
      let assignedCount=0,assignedMinutes:number|null=0;
      const scheduledByDate=new Map(dates.map(date=>{
        if(!needsSchedule||!policy||date<localDate(employee.startDate.getTime(),timezone)||(employee.endDate&&date>localDate(employee.endDate.getTime(),timezone)))return [date,[] as string[]] as const;
        const state=states.get(date)!;
        const assignment=byAssignment.get(employee.id+":"+date),plan=effectivePlanDay(plans,{...employee,departmentId:state.department.id,positionId:state.position?.id??null,jobTitleId:state.jobTitle?.id??null},date,today,assignment,timezone);
        const resolved=resolveDayShift({date,assignment:plan?{shiftId:plan.shiftIds[0]??null}:assignment,departmentDefaultShiftId:state.department.id===employee.department.id?employee.department.defaultShiftId:departments.find(d=>d.id===state.department.id)?.defaultShiftId??null,companyDefaultShiftId:policy.defaultShiftId,workWeekdays:policy.workWeekdays,holiday:byHoliday.get(date)});
        planValues.set(date,factsForPlan(plan?.planId,Boolean(resolved.shiftId)));
        const shiftIds=resolved.shiftId?(plan?.shiftIds??[resolved.shiftId]):[];
        if(resolved.source==="assignment"&&standardRules.length){
          assignedCount+=shiftIds.length;
          for(const id of shiftIds){
            const shift=shifts.get(id);
            assignedMinutes=shift&&assignedMinutes!==null?assignedMinutes+requiredMinutesFor(shift):null;
          }
        }
        return [date,shiftIds] as const;
      }));
      const fullScheduled=[...scheduledByDate.values()].flat();
      const fullSchedule={units:fullScheduled.reduce((sum,id)=>sum+Number(shifts.get(id)?.workUnits??0),0),minutes:fullScheduled.reduce((sum,id)=>sum+(shifts.has(id)?requiredMinutesFor(shifts.get(id)!):0),0)};
      const standardAt=(state:{department:{id:string};position:{id:string}|null;standardWorkdays?:number|null})=>{
        const target={departmentId:state.department.id,positionId:state.position?.id??null};
        const configured=templateStandardFor(standardRules,target,dates,policy?.workWeekdays??[],fullScheduled.length);
        // Trial 594: outside all configured groups, count only assigned slots,
        // including plans. Default shifts still drive attendance on these days.
        if(!configured&&standardRules.length){
          return {value:{units:assignedCount,issue:null},hours:assignedMinutes===null?null:Math.round(assignedMinutes/60*10000)/10000};
        }
        const common=standardOf(target,fullSchedule);
        if(!configured&&!common.ruleId&&(split.includes("standard")||split.includes("job_standard"))&&state.standardWorkdays!=null){
          const ratio=common.units>0?common.hours/common.units:8;
          return {value:{units:state.standardWorkdays,issue:null},hours:Math.round(state.standardWorkdays*ratio*10000)/10000};
        }
        const value=configured??(common.mode==="schedule"&&fullScheduled.some(id=>!shifts.has(id))?{units:null,issue:"Thiếu thông tin ca để tính công chuẩn."}:{units:common.units,issue:null});
        return {value,hours:value.units!=null&&common.units>0&&Number.isFinite(common.hours)?Math.round(value.units*common.hours/common.units*10000)/10000:null};
      };
      // Trial 565: the first effective allowance on the hire date is
      // opening data, not a separate empty row before employment.
      const active=employment.get(employee.id)!;
      const activeDates=dates.filter(date=>date>=active.start && (!active.end||date<=active.end));
      const shiftTypes=split.includes("shift_type")?shiftTypeTimeline(activeDates,date=>
        planValues.get(date)?.SHIFT_TYPE?[planValues.get(date)!.SHIFT_TYPE]:[]):undefined;
      const segments=templateSegments(activeDates,states,split,(date,state)=>({shift_type:shiftTypes?.get(date),standard:String(standardAt(state).value.units),salary:salaryAt(date).salary,allowance:salaryAt(date).allowance,...templateContractFacts(splitContracts.filter(row=>row.employeeId===employee.id),date,state.workMode,from),level:jobTitles.find(title=>title.id===state.jobTitle?.id)?.levelId??""}));
      // Trial 583 keeps CAL_* local to the segment, and supplies TOTAL_CAL_* as
      // cycle-wide inputs in every MONTH sheet. Only gather them when requested.
      const needsCycle=segments.length>1&&(!!file||monthKeys.has("TOTAL_CAL_WORKDAY")||monthKeys.has("TOTAL_CAL_WORKHOUR"));
      const prepared=(segments.length>1?segments:[null]).map(segment=>{
      const rowDates=segment?dates.filter(date=>date>=segment.from&&date<=segment.to):dates;
      const initialState=split.length?states.get(activeDates[0]??from)!:employee;
      const rowDepartment=segment?.department??initialState.department,rowPosition=segment?segment.position:initialState.position,rowJobTitle=segment?segment.jobTitle:initialState.jobTitle;
      const reportedUnits = (row:typeof results[number]) => {
        const shift=row.shiftId?shifts.get(row.shiftId):null;
        return automaticReportUnits(row,shift?{requiredMinutes:requiredMinutesFor(shift),workUnits:Number(shift.workUnits)}:null);
      };
      const cells=rowDates.map(date=>{
        const row=byDay.get(employee.id+":"+date);
        if(!row||date>today)return {date,result:null,meal:null,mealCount:null};
        const {policySnapshot,flags,...data}=row;
        const result={...data,flags,shift:row.shiftId&&shifts.has(row.shiftId)?{requiredMinutes:requiredMinutesFor(shifts.get(row.shiftId)!),workUnits:Number(shifts.get(row.shiftId)!.workUnits)}:null,workUnits:reportedUnits(row),paidLeaveUnits:Number(row.paidLeaveUnits)};
        return {date,result,leave:leave?.byDay.get(employee.id+":"+date)??[],meal:mealForAttendanceDay({...result,policySnapshot,flags},shiftFormula,overtimeFormula),mealCount:mealAttendanceCount({...result,policySnapshot})};
      });
      const scheduled=rowDates.flatMap(date=>scheduledByDate.get(date)??[]);
      const shiftCount=scheduled.length;
      // The standard is a full-cycle basis for this group's work terms. Splitting
      // attendance rows changes the source days, not the configured denominator.
      const rowStandard=standardAt({department:rowDepartment,position:rowPosition,standardWorkdays:states.get(segment?.from??activeDates[0]??from)?.standardWorkdays});
      const standard=rowStandard.value;
      const rowPath=templateDepartmentPath(rowDepartment.id,departments);
      const branch=[...rowPath].reverse().find(department=>department.permissionStructure==="branch");
      const company=rowPath.find(department=>department.permissionStructure==="company");
      const division=[...rowPath].reverse().map(unit=>departments.find(d=>d.id===unit.id)).find(d=>d?.departmentType==="division");
      const rowAliases=Array.from({length:7},(_,index)=>["DEPARTMENT_DEEP","DEPART_DEEP"].map(prefix=>[prefix+index,rowPath[index]?.name??""])).flat();
      const orgValues={FULL_CHECKINOUT:autoPeople.has(employee.id)?1:0,DEPARTMENT_MAIN:rowPath.at(-2)?.name??"",DATE_END_PROBATION:probationEnds.get(employee.id)??"",POSITION_ROOT_ID:employee.position?.id??"",POSITION_ROOT_TITLE:employee.position?.name??"",DEPARTMENT_ROOT_ID:employee.department.id,DEPARTMENT_ROOT_NAME:employee.department.name,DEPARTMENT_FULLNAME:rowPath.map(department=>department.name).join(" / "),BRANCH_ID:branch?.id??"",BRANCH_NAME:branch?.name??"",COMPANY_ID:company?.id??"",COMPANY_CODE:departments.find(department=>department.id===company?.id)?.code??"",COMPANY_NAME:company?.name??"",DEPART_BUSINESS:departments.find(department=>department.id===rowDepartment.id)?.businessUnit??"",...Object.fromEntries(rowAliases)};
      const comp = movements ? compensationPeriod(movements.get(employee.id) ?? [], segment?.from ?? from, segment?.to ?? to, today) : null;
      const employeeExtras=extraRows.get(employee.id);
      // Show IO on the physical exit date too (Trial 332), without adding
      // a second correction to the formulas, source flags or payroll totals.
      const overnightExits = new Set<string>();
      for (const [workDate, extras] of employeeExtras ?? []) {
        for (const punch of extras.corrections ?? []) {
          if (punch.edge !== "checkOut") continue;
          const date = localDate(punch.time, timezone);
          if (date > workDate) overnightExits.add(date);
        }
      }
      const previous=new Map((paidByEmployee.get(employee.id)??[]).map(entry=>[addDays(entry.date,1),entry.parts]));
      const rowExtras=missionRequestRows(segment ? segmentMissionRows(employeeExtras,rowDates) : employeeExtras);
      // Keep legacy totals on unrelated rows. Template-only days have no
      // AttendanceAdjustment, so a default board also needs built-in formulas.
      const useCalculated=!!file||formulas.length>0 || cells.some(cell=>cell.result && hasTemplateOvertime(byDay.get(employee.id+":"+cell.date))) || rowDates.some(date=>
        employeeExtras?.get(date)?.MISSIONS?.some(trip=>trip.TIMED_WITHOUT_SHIFT===1));
      const inputsFor=(enrich:boolean)=>rowDates.map(date=>{
        const raw=date<=today?byDay.get(employee.id+":"+date):null;
        const mission = missionDayValues(employeeExtras?.get(date)?.MISSIONS);
        const values={...mission,
          ...(details.punches?clockDetails(employeeExtras?.get(date)?.CHECKINOUTS??[],date,details.gps):{}),
          ...(details.carry&&date<=today?carriedOvertime(previous.get(date)??[],date,timezone):{}),...(planValues.get(date)??factsForPlan(undefined,false)),...ledger?.yesterday(date),...templateCalendarValues(date,byHoliday.get(date),policy?.workWeekdays??[]),NOTES:byAssignment.get(employee.id+":"+date)?.note??"",ASSIGN_ID:byAssignment.get(employee.id+":"+date)?.id??"",...templateContractValues(contracts.filter(contract=>contract.employeeId===employee.id),date,workplaceNames),JOB_STATUS:templateDayJobStatus(date,active,leave?.byDay.get(employee.id+":"+date))};
        const source=raw?{...raw,workUnits:reportedUnits(raw),paidLeaveUnits:Number(raw.paidLeaveUnits)}:null;
        if(source && raw && source.workUnits!==Number(raw.workUnits)){
          const snapshot=raw.policySnapshot as {shiftParts?:Record<string,Prisma.JsonValue>[]};
          if(snapshot.shiftParts?.length===1)source.policySnapshot={...snapshot,shiftParts:[{...snapshot.shiftParts[0],workUnits:source.workUnits}]};
        }
        const extensions=date<=today?extraShifts?.get(employee.id+":"+date):undefined;
        if(!source||!enrich)return {date,values,source,extensions};
        const enriched=templateSourceDay(source,date,shifts,leaveData?.byDay.get(employee.id+":"+date)??[],values,timezone,leaveData?.reasons,ledger);
        enriched.overtimeParts=overtimeDetails(enriched.overtimeParts,date,timezone,detail.ranges.get(employee.id+":"+date)??[],
          gapsEnabled?netPunchGaps(detail.gaps.get(employee.id)??[],detail.excluded.get(employee.id)??[],
            source.scheduledEnd?.getTime(),shifts.get(source.shiftId??"")?.punchWindowAfterMinutes??policy?.punchWindowAfterMinutes):null);
        return {date,values,source:enriched,extensions};
      });
      const monthInputs={...orgValues, ...profiles.get(employee.id),
        ...postingTotals(postings.get(employee.id),profileKeys,query.month,from,to,segment,{
          // monthInputReader distinguishes an unlinked, empty input from a numeric zero.
          receiptOnlyAdvances:profiles.get(employee.id)?.FINANCE_ADVANCE_MONEY===""
        }),
        ...monthlyTaxRelief(query.month),STATE_ID:division?.id??"",STATE_NAME:division?.name??"",STATE_CODE:division?.code??"",
        WORK_PLACE_ALL:counts?.(employee.id,segment?.to??to)??0,
        ...ledger?.period(segment?.from??from,segment?.to??to),
        SHIFT_CODE:[...new Set(scheduled.map(id=>shifts.get(id)?.code).filter(Boolean))].join(", "),
        ...(salaryNeeded?salaryMonth(employeePay,segment?.to??to,this.pii,monthKeys,segment?.from??from):{}),
        ...decisions(employee.id,segment?.from??from,segment?.to??to),
        ...(annualConfig&&leave?furloughValues(leave,annualConfig,{
          contracts:contracts.filter(c=>c.employeeId===employee.id).map(c=>({
            type:c.type,typeId:c.contractTypeId,probation:c.contractType?.isProbation??false,
            start:c.startDate.toISOString().slice(0,10),
            end:(c.terminatedAt??c.endDate)?.toISOString().slice(0,10)??null,
          })),
          id:employee.id,departmentIds:rowPath.map(d=>d.id),positionId:rowPosition?.id??null,
          titleId:rowJobTitle?.id??null,levelId:jobTitles.find(title=>title.id===rowJobTitle?.id)?.levelId??null
        },segment?.from??from,segment?.to??to):{}),
        ...(compensationNeeded ? comp ?? compensationPeriod([], from, to, today) : {}),
        ...templateMonthValues({...employee,department:rowDepartment,position:rowPosition,jobTitle:rowJobTitle},segment?.from??from,segment?.to??to),...templateContractValues(contracts.filter(contract=>contract.employeeId===employee.id),segment?.to??to,workplaceNames,split.includes("work_form")?from:undefined),
        // Trial 564 keeps calendar boundaries and TOTAL_DAY at full cycle.
        JOB_DATE_WORK:beforeHire(dates,employee.startDate),
        ...(details.dependents?{NUMBER_DEPENDENT:detail.dependents(employee.id,to)}:{}),
        DATE_START:from,DATE_END:to,PERSONNEL_LEVEL:jobTitles.find(title=>title.id===rowJobTitle?.id)?.level?.name??"",STANDARD_WORKDAY:standard?.units??null,DEPARTMENT_CODE:departments.find(department=>department.id===rowDepartment.id)?.code??"",UNIT_BLOCK:template.roundingStep??0};
      const inputs=inputsFor(useCalculated);
      const evaluate=(cycle:Record<string,number|null>,capture:boolean,source=inputs)=>evaluateTemplateFormulas(
        formulas,source,dates,{shift:shiftFormula,overtime:overtimeFormula},{...monthInputs,...cycle},rowExtras,
        capture&&file&&segment?.from===file.request.segmentFrom?trace=>file.capture(trace,timezone):undefined);
      const initial=needsCycle?evaluate({},false).month:undefined;
      return {initial,finish:(cycle:Record<string,number|null>)=>{
      const calculated=evaluate(cycle,true);
      if(standard?.issue)calculated.issues.push(standard.issue);
      const overtimeIssues:string[]=[];
      const correctedHours = new Map<string, number>();
      const displayedCells=cells.map(cell=>{
        const output=calculated.days.find(day=>day.date===cell.date);
        const visibleValues=Object.fromEntries(formulaColumns.filter(column=>column.scope!=="MONTH").map(column=>[column.scope+"!"+column.key,output?.columns?.[column.scope+"!"+column.key]??null]));
        const source=byDay.get(employee.id+":"+cell.date);
        const info=source&&cell.result?dayShiftInfo(source):null;
        const approved=cell.result?.overtimeMinutes??0;
        const customWork=useCalculated;
        // A default board otherwise reads hundredths from AttendanceDay. Only
        // project an explained shift on the display path, after formulas ran.
        const corrected = !customWork && source && cell.result ? explainedShiftFigures(source) : undefined;
        if (corrected) correctedHours.set(cell.date, corrected.hours);
        const result = corrected && cell.result ? { ...cell.result, workUnits: corrected.units } : cell.result;
        const computed=(key:string)=>typeof output?.values?.[key]==="number"?output.values[key] as number:null;
        const computedOvertime=computed("CAL_WORKDAY_OVERTIME");
        const computedWork=computed("CAL_WORKDAY");
        const units=customWork?(computedWork===null||computedOvertime===null?null:computedWork-computedOvertime):result?result.workUnits+result.paidLeaveUnits:null;
        const overtimeUnits=customWork?computedOvertime:0;
        const limit=dailyOvertimeLimit(template.overtimeDailyLimit,info?.minutes??0);
        if(approved>0&&template.overtimeDailyLimit&&template.overtimeDailyLimit!=="default"){
          if(limit===null)overtimeIssues.push(cell.date+": chưa đủ dữ liệu ca để đối chiếu hạn mức tăng ca.");
          else if(approved>limit)overtimeIssues.push(cell.date+": "+approved+" phút tăng ca, vượt ngưỡng "+limit+" phút.");
        }
        const unit=display.startsWith("hours")?"WORKHOUR":"WORKMINUTE",scale=display.startsWith("hours")?60:1;
        const calculatedTime=computed("CAL_"+unit),calculatedOvertime=computed("CAL_"+unit+"_OVERTIME");
        const minutes=customWork?calculatedTime===null||calculatedOvertime===null?null:(calculatedTime-calculatedOvertime)*scale:cell.result?.workedMinutes??0;
        const overtimeMinutes=customWork?calculatedOvertime===null?null:calculatedOvertime*scale:approved;
        const renderValue = (mode: typeof display) => corrected && mode.startsWith("hours")
          ? corrected.hours : templateDisplayCell(mode, units, minutes ?? 0, overtimeMinutes ?? 0, overtimeUnits);
        const displayValue=cell.result&&(!customWork||display.startsWith("work")||minutes!==null&&overtimeMinutes!==null)?renderValue(display):null;
        const personalDisplayValue=cell.result?renderValue(personalDisplay):null;
        const penalties = cell.result && !allFormulaColumns && query.shared !== "1"
          ? dayPenalties(output?.columns) : undefined;
        // Keep the shift figures distinct from the day totals. A formula may include
        // overtime, holidays or missions, even when the selected display omits them.
        const shiftFigures = cell.result && !allFormulaColumns && query.shared !== "1"
          ? customWork ? { units: computed("CAL_WORKDAY_SHIFT"), hours: computed("CAL_WORKHOUR_SHIFT") } : corrected
          : undefined;
        return {...cell,result,shiftFigures,penalties,...(overnightExits.has(cell.date)?{overnightCheckOut:true}:{}),...(markers.has(employee.id+":"+cell.date)?{mission:true}:{}),calculatedCore:{...templateCalculatedCore(output?.values),...(corrected ? { CAL_WORKHOUR: corrected.hours } : {}),CAL_WORKDAY:customWork?computedWork:units},displayValue,personalDisplayValue,overtimeUnits,formulaValues:output?.values?{...visibleValues,...(customWork?{CAL_WORKDAY:output.values.CAL_WORKDAY}:{} )}:null,...(customWork&&output?.meal?{meal:{...output.meal,issue:output.meal.total===null?"Thiếu dữ liệu hoặc lỗi công thức công ăn.":null}}:{})};
      });
      const sum=(get:(cell:typeof displayedCells[number])=>number)=>Math.round(displayedCells.reduce((value,cell)=>value+get(cell),0)*100)/100;
      const path=templateDepartmentPath(rowDepartment.id,departments);
      const workplaceDate=segment?.to??to;
      const contract=contracts.find(c=>c.employeeId===employee.id&&c.startDate.toISOString().slice(0,10)<=workplaceDate&&(!c.endDate||c.endDate.toISOString().slice(0,10)>=workplaceDate)&&(!c.terminatedAt||c.terminatedAt.toISOString().slice(0,10)>=workplaceDate));
      const workplaceId=contract?workplaceOn(contract,workplaceDate):null;
      const leaveUnits=(code:string)=>Number(rowDates.reduce((sum,date)=>sum+(leave?.byDay.get(employee.id+":"+date)??[]).filter(item=>item.code===code).reduce((s,item)=>s+item.units,0),0).toFixed(2));
      const aggregates={scheduledShiftCount:columns.includes("scheduledShiftCount")?shiftCount:null,annualLeaveUnits:leave?leaveUnits("annual"):null,compensatoryUnits:leave&&compType?leaveUnits(compType.code):null,overtimeUnits:displayedCells.some(cell=>cell.result&&cell.overtimeUnits===null)?null:sum(cell=>cell.overtimeUnits??0),standardUnits:standard?.units??null,standardHours:rowStandard.hours,lateDays:sum(cell=>cell.result?.lateMinutes?1:0),earlyDays:sum(cell=>cell.result?.earlyMinutes?1:0),missingDays:typeof calculated.month.NO_CHECKINOUT==="number"?calculated.month.NO_CHECKINOUT:null,absentDays:sum(cell=>cell.result?.status==="absent"?1:0),daysOff:sum(cell=>cell.result?.status==="day_off"?1:0),workUnits:sum(cell=>cell.result?.workUnits??0),actualUnits:sum(cell=>cell.result?.workUnits??0),workedHours:sum(cell=>(cell.result?.workedMinutes??0)/60),overtimeHours:sum(cell=>(cell.result?.overtimeMinutes??0)/60),mealUnits:displayedCells.some(cell=>cell.meal&&cell.meal.total===null)?null:sum(cell=>cell.meal?.total??0)};
      if(useCalculated){
        const monthNumber=(key:string)=>typeof calculated.month[key]==="number"?calculated.month[key] as number:null;
        Object.assign(aggregates,{workUnits:monthlyWorkUnits(calculated.month,"SHIFT"),workedHours:monthNumber("CAL_WORKHOUR"),overtimeHours:monthNumber("CAL_WORKHOUR_OVERTIME"),overtimeUnits:monthNumber("CAL_WORKDAY_OVERTIME"),mealUnits:monthNumber("CAL_MEALDAY")});
      }
      if (correctedHours.size) {
        const units = templateRound(displayedCells.reduce((sum, cell) => sum + (cell.result?.workUnits ?? 0), 0));
        const hours = displayedCells.reduce((sum, cell) => sum + (correctedHours.get(cell.date) ?? (cell.result?.workedMinutes ?? 0) / 60), 0);
        Object.assign(aggregates, { workUnits: units, actualUnits: units, workedHours: Number(hours.toFixed(4)) });
      }
      const mealTotals={shift:displayedCells.some(cell=>cell.meal&&cell.meal.shift===null)?null:sum(cell=>cell.meal?.shift??0),overtime:displayedCells.some(cell=>cell.meal&&cell.meal.overtime===null)?null:sum(cell=>cell.meal?.overtime??0),total:aggregates.mealUnits};
      const formulaValues=Object.fromEntries(formulaColumns.filter(column=>column.scope==="MONTH").map(column=>[column.key,calculated.month[column.key]??null]));
      const formulaTotals=Object.fromEntries(formulaColumns.map(column=>[column.scope+"!"+column.key,calculated.columnTotals[column.scope+"!"+column.key]??null]));
      if(template.overtimeAnnualLimit&&(!segment||segment===segments[0]))for(const year of new Set(dates.map(date=>date.slice(0,4)))){
        const minutes=annual.get(employee.id+":"+year)??0;
        if(minutes>template.overtimeAnnualLimit*60)overtimeIssues.push(year+": "+Number((minutes/60).toFixed(2))+" giờ tăng ca đã tính đến kỳ, vượt ngưỡng "+template.overtimeAnnualLimit+" giờ.");
      }
      const totalUnits=useCalculated?typeof calculated.month.CAL_WORKDAY==="number"?calculated.month.CAL_WORKDAY:null:templateRound(displayedCells.reduce((sum,x)=>sum+(x.result?x.result.workUnits+x.result.paidLeaveUnits:0),0));
      // A board without formulas shows the recorded totals, so its list starts from the same two.
      const figure=!withStatistics?undefined:useCalculated?calculated.figure:evaluate(cycle,false,inputsFor(true)).figure;
      const recorded:Record<string,number|null>=useCalculated?{}:{CAL_WORKDAY:totalUnits,CAL_WORKHOUR:aggregates.workedHours};
      const statistics=figure&&personalStatistics(key=>Object.hasOwn(recorded,key)?recorded[key]:figure(key));
      const summary = templateSummary(columns, displayedCells.map(cell => cell.result),
        { ...aggregates, totalUnits: totalUnits === null ? null : templateRound(totalUnits) },
        calculated.month, calculated.columnTotals, comp,
        segment ? leave?.periodFor(employee.id, segment.from, segment.to) : leave?.periods.get(employee.id),
        columns.includes("daysOff") ? (leave?.reasons ?? []).map(reason => ({ label: reason.symbol, value: leaveUnits(reason.code) })) : []);
      return {segment,summary,statistics,calculatedCore:{...templateCalculatedCore(calculated.month),...(correctedHours.size ? { CAL_WORKHOUR: aggregates.workedHours } : {}),CAL_WORKDAY:totalUnits===null?null:templateRound(totalUnits)},employee:{id:employee.id,code:employee.code,fullName:employee.fullName,department:{id:rowDepartment.id,name:rowDepartment.name},position:rowPosition,jobTitle:rowJobTitle},departmentDetail:[departments.find(d=>d.id===rowDepartment.id)?.code,rowDepartment.name].filter(Boolean).join(" · "),company:path.find(d=>d.permissionStructure==="company")?.name??null,branch:[...path].reverse().find(d=>d.permissionStructure==="branch")?.name??null,workplace:workplaceId?workplaceNames.get(workplaceId)??null:null,departmentParent:path.length>1?path[path.length-2].name:"",departmentFull:path.map(department=>department.name).join(" / "),cells:displayedCells,aggregates,mealTotals,formulaValues,formulaTotals,formulaIssues:calculated.issues,overtimeIssues,totalUnits:totalUnits===null?null:templateRound(totalUnits)};
      }};
      });
      const cycle:Record<string,number|null>={};
      if(needsCycle)for(const key of ["CAL_WORKDAY","CAL_WORKHOUR"]){
        const values=prepared.map(part=>part.initial?.[key]);
        cycle["TOTAL_"+key]=values.every((v):v is number=>typeof v==="number")
          ?templateRound(values.reduce((sum,v)=>sum+v,0)):null;
      }
      return prepared.map(part=>part.finish(cycle));
    });
    const progress = await boardProgress(this.prisma, where, from, to, today, timezone,
      people.length === total ? { people, days: results } : undefined, pendingJobs);
    const [visibleTemplate]=await visibleStandardTargets(this.prisma,[template]);
    return {...paginated(rows.filter(row=>matchesMealFilter(row.employee,query)),total,query),template:{...visibleTemplate,criteriaGroups:[]},display,personalDisplay,formulaColumns,from,to,today,dates,progress,recalculatingPunches,punchVersion:version};
  }
}
