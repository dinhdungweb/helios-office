import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {openAttendanceReport} from "./attendance-template-finance";
import {Inject,Optional} from "@nestjs/common";
import {EmployeeFieldsService} from "../employee-fields/employee-fields.service";
import {BadRequestException,ForbiddenException,Injectable,NotFoundException} from "@nestjs/common";
import {PrismaService} from "../../common/prisma/prisma.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {AttendanceTemplateService} from "./attendance-template.service";
import {AttendanceCalculationService} from "./attendance-calculation.service";
import {attendanceTemplateBounds} from "./attendance-template-rules";
import {loadTemplateSubjects} from "./attendance-template-filter-facts";
import {compileTemplateFormulas} from "./attendance-template-formulas";
import {personalMonthViewable} from "./personal-timesheet-access";
import {isPersonalStatistic,personalStatisticRows} from "./attendance-personal-statistics";
import {localDate} from "./engine/zoned-time";
import {dayPenalties} from "./attendance-day-penalties";

type Report=Awaited<ReturnType<AttendanceTemplateService["report"]>>;
export function projectPersonalTemplate(report:Report,employeeId:string,lockedAt:Date|null){
 const own=report.items.filter(row=>row.employee.id===employeeId);
 const statistics=personalStatisticRows(own);
 const columns=compileTemplateFormulas(report.template.formulaRows).filter(column=>column.personal&&!(statistics.length&&isPersonalStatistic(column.scope,column.key))).map(({scope,key,label,displayLabel,result})=>({scope,key,label:displayLabel?.trim()||label,result}));
 const keys=new Set(columns.map(column=>column.scope+"!"+column.key));
 const values=(raw:Record<string,number|string|null>|null|undefined,prefix:string)=>Object.fromEntries(Object.entries(raw??{}).filter(([key])=>keys.has(prefix+key)));
 return {id:report.template.id,name:report.template.name,from:report.from,to:report.to,dates:report.dates,display:report.personalDisplay??report.display,lockedAt:lockedAt?.toISOString()??null,statistics,columns,
  rows:own.map(row=>({segment:row.segment,totalUnits:row.totalUnits,aggregates:row.aggregates,formulaValues:values(row.formulaValues,"MONTH!"),formulaTotals:values(row.formulaTotals,""),formulaIssues:row.formulaIssues,
   cells:row.cells.map(({date,result,leave,displayValue,personalDisplayValue,formulaValues,penalties,shiftFigures,calculatedCore})=>({date,
    // A closed period keeps every formula output, so its fines are read from there.
    penalties:result?penalties??dayPenalties(formulaValues)??[]:[],shiftFigures:shiftFigures??null,
    dayFigures:result&&calculatedCore?{units:calculatedCore.CAL_WORKDAY??null,hours:(calculatedCore as Record<string,number|null>).CAL_WORKHOUR??null}:null,
    result:result?{...result,workDate:date,leave}:null,leave,displayValue:personalDisplayValue===undefined?displayValue:personalDisplayValue,formulaValues:values(formulaValues,"")}))}))};
}

@Injectable()
export class AttendanceTemplatePersonalService{
 @Inject(PiiCipherService) private readonly pii!:PiiCipherService;
 @Optional() @Inject(EmployeeFieldsService) private readonly customFields?:EmployeeFieldsService;
 constructor(private readonly prisma:PrismaService,private readonly templates:AttendanceTemplateService,private readonly calculation:AttendanceCalculationService){}
 private async context(month:string){
  if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))throw new BadRequestException("Tháng không hợp lệ.");
  const policy=await this.calculation.getPolicy();
  return {limit:policy.personalTimesheetMonths,currentMonth:localDate(Date.now(),policy.timezone).slice(0,7)};
 }
 async list(user:AuthenticatedUser,month:string){
  const context=await this.context(month),employeeId=user.account?.employeeId;
  if(!employeeId)return {items:[]};
  const candidates=await this.prisma.attendanceTemplate.findMany({where:{active:true},orderBy:[{createdAt:"asc"},{id:"asc"}]});
  const periods=await this.prisma.attendanceTemplatePeriod.findMany({where:{month,templateId:{in:candidates.map(row=>row.id)}},select:{templateId:true,lockedAt:true,employeeIds:true}});
  const items:{id:string;name:string;from:string;to:string}[]=[];
  for(const template of candidates){
   let bounds:{from:string;to:string};try{bounds=attendanceTemplateBounds(month,template);}catch{continue;}
   const period=periods.find(row=>row.templateId===template.id);
   if(!personalMonthViewable(month,context.currentMonth,context.limit,Boolean(period?.lockedAt)))continue;
   const member=period?.lockedAt?period.employeeIds.includes(employeeId):Boolean(await this.prisma.employee.count({where:{AND:[{id:employeeId},await loadTemplateSubjects(this.prisma,template,bounds.from,bounds.to,[employeeId],this.customFields)]}}));
   if(member)items.push({id:template.id,name:template.name,...bounds});
  }
  return {items};
 }
 async report(user:AuthenticatedUser,id:string,month:string){
  const employeeId=user.account?.employeeId;
  if(!employeeId)throw new ForbiddenException("Tài khoản chưa gắn với hồ sơ nhân sự.");
  const context=await this.context(month);
  const template=await this.prisma.attendanceTemplate.findFirst({where:{id,active:true}});
  if(!template)throw new NotFoundException("Không tìm thấy bảng công cá nhân.");
  const {from,to}=attendanceTemplateBounds(month,template);
  const period=await this.prisma.attendanceTemplatePeriod.findUnique({where:{templateId_month:{templateId:id,month}}});
  const member=period?.lockedAt?period.employeeIds.includes(employeeId):Boolean(await this.prisma.employee.count({where:{AND:[{id:employeeId},await loadTemplateSubjects(this.prisma,template,from,to,[employeeId],this.customFields)]}}));
  if(!member)throw new NotFoundException("Không tìm thấy bảng công cá nhân.");
  if(!personalMonthViewable(month,context.currentMonth,context.limit,Boolean(period?.lockedAt)))throw new ForbiddenException(`Bạn chỉ được xem bảng chấm công cá nhân đã chốt của ${context.limit} tháng gần nhất trước tháng hiện tại.`);
  if(period?.lockedAt){
   if(!period.snapshot)throw new BadRequestException("Kỳ đã chốt chưa có kết quả lưu. Liên hệ người quản lý bảng công.");
   return projectPersonalTemplate(openAttendanceReport<Report>(period.snapshot,this.pii,id,month),employeeId,period.lockedAt);
  }
  const report=await this.templates.report(user,id,{month,limit:1,page:1},false,true);
  return projectPersonalTemplate(report,employeeId,null);
 }
}
