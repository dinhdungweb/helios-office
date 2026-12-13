import type {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {openAttendanceReport} from "../attendance/attendance-template-finance";
import {canReadSalaryFieldFilters} from "../employee-fields/employee-salary-filter-access";
import {canReadEmployeeCustomFields} from "../employee-fields/employee-field-access";
import {canReadTemplateHrFilters} from "../attendance/attendance-template-hr-filters";
import {BadRequestException,ConflictException,ForbiddenException,NotFoundException} from "@nestjs/common";
import {Prisma} from "@prisma/client";
import type {PrismaService} from "../../common/prisma/prisma.service";
import type {DataScopeService} from "../../common/data-scope/data-scope.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {ATTENDANCE_READ_PERMISSIONS} from "../attendance/automatic-attendance.permissions";
import {visibleAttendanceTemplates,attendanceTemplateViewerWhere} from "../attendance/attendance-template-access";
import type {AttendanceTemplateService} from "../attendance/attendance-template.service";
import {PayrollDecimal} from "./payroll-expression";

type TemplateReport=Awaited<ReturnType<AttendanceTemplateService["report"]>>;
export type PayrollTemplateSourceDay={date:string;workUnits:number;paidLeaveUnits:number;overtimeMinutes:number;workedMinutes:number;status:string;holidayType:string|null;computed:Record<string,number|null>};
export type PayrollTemplateSourceRow={employeeId:string;from:string;to:string;standardUnits:number|null;computed:Record<string,number|null>;days:PayrollTemplateSourceDay[]};
export type PayrollTemplateSource={version:1;templateId:string;name:string;month:string;lockedAt:string;from:string;to:string;rows:PayrollTemplateSourceRow[]};

async function requireAttendanceRead(scopes:DataScopeService,user:AuthenticatedUser){
  if(user.account?.adminRole==="system_admin")return;
  if(!user.account?.id||!(await scopes.grantsFor(user.account.id,ATTENDANCE_READ_PERMISSIONS)).length)throw new ForbiddenException("Cần quyền đọc chấm công để chọn mẫu làm nguồn lương.");
}
export async function payrollAttendanceTemplateOptions(prisma:PrismaService,scopes:DataScopeService,user:AuthenticatedUser){
  try{await requireAttendanceRead(scopes,user);}catch(error){if(error instanceof ForbiddenException)return [];throw error;}
  return prisma.attendanceTemplate.findMany({where:{AND:[{active:true},visibleAttendanceTemplates(user,await canReadTemplateHrFilters(scopes,user),await canReadEmployeeCustomFields(scopes,user),await canReadSalaryFieldFilters(scopes,user))]},select:{id:true,name:true},orderBy:[{name:"asc"},{id:"asc"}]});
}
export async function assertPayrollAttendanceTemplate(tx:Prisma.TransactionClient,scopes:DataScopeService,user:AuthenticatedUser,id:string){
  await requireAttendanceRead(scopes,user);
  const template=await tx.attendanceTemplate.findFirst({where:{AND:[{id,active:true},visibleAttendanceTemplates(user,await canReadTemplateHrFilters(scopes,user),await canReadEmployeeCustomFields(scopes,user),await canReadSalaryFieldFilters(scopes,user))]},select:{id:true,name:true,createdById:true,viewerRules:true}});
  if(!template)throw new NotFoundException("Không tìm thấy mẫu bảng công trong phạm vi được phép.");
  return template;
}
export async function capturePayrollTemplateSource(tx:Prisma.TransactionClient,scopes:DataScopeService,user:AuthenticatedUser,id:string,month:string,pii?:PiiCipherService):Promise<PayrollTemplateSource>{
  const template=await assertPayrollAttendanceTemplate(tx,scopes,user,id);
  // The closed report remains stable until the cycle and its copied source commit.
  await tx.$queryRaw`SELECT "templateId" FROM "AttendanceTemplatePeriod" WHERE "templateId" = ${id} AND "month" = ${month} FOR SHARE`;
  const period=await tx.attendanceTemplatePeriod.findUnique({where:{templateId_month:{templateId:id,month}}});
  if(!period?.lockedAt||!period.snapshot)throw new ConflictException("Cần chốt đúng kỳ của mẫu bảng công đã chọn trước khi lấy sang lương.");
  const snapshot=openAttendanceReport<TemplateReport>(period.snapshot,pii,id,month);
  if(!Array.isArray(snapshot.items)||snapshot.from!==period.from.toISOString().slice(0,10)||snapshot.to!==period.to.toISOString().slice(0,10))throw new ConflictException("Nguồn mẫu bảng công đã chốt không hợp lệ.");
  const scope=await scopes.resolve(user,ATTENDANCE_READ_PERMISSIONS);
  const departments=await tx.department.findMany({select:{id:true,name:true,parentId:true,permissionStructure:true}});
  const viewer=await attendanceTemplateViewerWhere(tx,user,template,departments);
  const people=await tx.employee.findMany({where:{AND:[{id:{in:period.employeeIds}},scopes.employeeWhere(scope),viewer]},select:{id:true}});
  const allowed=new Set(people.map(person=>person.id));
  const rows=snapshot.items.filter(row=>allowed.has(row.employee.id)).map(row=>({employeeId:row.employee.id,from:row.segment?.from??snapshot.from,to:row.segment?.to??snapshot.to,standardUnits:row.aggregates.standardUnits,computed:row.calculatedCore??{},days:row.cells.flatMap(cell=>cell.result?[{date:cell.date,workUnits:cell.result.workUnits,paidLeaveUnits:cell.result.paidLeaveUnits,overtimeMinutes:cell.result.overtimeMinutes,workedMinutes:cell.result.workedMinutes,status:cell.result.status,holidayType:cell.result.holidayType??null,computed:cell.calculatedCore??{}}]:[])}));
  if(!rows.length)throw new BadRequestException("Mẫu bảng công đã chốt không có nhân sự trong phạm vi đọc của tài khoản.");
  return {version:1,templateId:id,name:template.name,month,lockedAt:period.lockedAt.toISOString(),from:snapshot.from,to:snapshot.to,rows};
}
export function payrollTemplateSource(application:unknown):PayrollTemplateSource|null{
  const source=(application as {attendanceTemplate?:PayrollTemplateSource}|null)?.attendanceTemplate;
  if(source===undefined)return null;
  if(!source||source.version!==1||!Array.isArray(source.rows)||!source.from||!source.to)throw new ConflictException("Nguồn bảng công của kỳ lương không hợp lệ.");
  return source;
}
export function payrollTemplateSourceDays(source:PayrollTemplateSource,employeeId:string,from:string,to:string){
  const dates=source.rows.filter(row=>row.employeeId===employeeId).flatMap(row=>row.days.filter(day=>day.date>=from&&day.date<=to));
  const byDate=new Map(dates.map(day=>[day.date,day]));
  if(byDate.size!==dates.length)throw new ConflictException("Nguồn bảng công có ngày trùng giữa các dòng tách.");
  const expected=(Date.parse(to)-Date.parse(from))/86400000+1;
  if(byDate.size!==expected)throw new ConflictException("Nguồn bảng công đã chốt còn thiếu ngày của nhân sự trong kỳ lương.");
  return [...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
const payrollKeys=new Set(["CAL_WORKDAY","NUMBER_WORKDAY","PAID_LEAVE_UNITS","OVERTIME_MINUTES","WORKDAY_ON","CAL_HOUR_OVERTIME_SHIFTDAY","CAL_HOUR_OVERTIME_LEAVEDAY","CAL_HOUR_OVERTIME_HOLIDAY"]);
// Every salary interval is intersected with the actual template intervals; no prorating month formulas.
export function payrollTemplateSourceSegments<T extends {from:string;to:string}>(source:PayrollTemplateSource,employeeId:string,segments:T[]):T[]{
  return segments.flatMap(segment=>source.rows.filter(row=>row.employeeId===employeeId&&row.from<=segment.to&&row.to>=segment.from).map(row=>({...segment,from:row.from>segment.from?row.from:segment.from,to:row.to<segment.to?row.to:segment.to})));
}
export function payrollTemplateSourceValues(source:PayrollTemplateSource,employeeId:string,from:string,to:string,requested:Set<string>):Record<string,string>{
  const rows=source.rows.filter(row=>row.employeeId===employeeId&&row.from<=to&&row.to>=from);
  if(!rows.length)throw new ConflictException("Nhân sự không thuộc nguồn bảng công đã chọn.");
  const days=payrollTemplateSourceDays(source,employeeId,from,to),values:Record<string,string>={};
  const sum=(numbers:(number|null|undefined)[],key:string)=>{
    if(numbers.some(value=>typeof value!=="number"||!Number.isFinite(value)))throw new ConflictException(`Nguồn bảng công thiếu kết quả ${key}. Mở và chốt lại mẫu sau khi tính đầy đủ.`);
    return numbers.reduce((total,value)=>total.plus(value!),new PayrollDecimal(0)).toFixed();
  };
  for(const key of requested){
    if(!payrollKeys.has(key))continue;
    if(key==="NUMBER_WORKDAY"){
      const standards=new Set(rows.map(row=>row.standardUnits));
      if(standards.size!==1||standards.has(null))throw new ConflictException("Khoảng lương có nhiều công chuẩn. Tách theo dòng mẫu bảng công để tính.");
      values[key]=String(rows[0].standardUnits);continue;
    }
    if(key==="PAID_LEAVE_UNITS"){values[key]=sum(days.map(day=>day.paidLeaveUnits),key);continue;}
    if(key==="WORKDAY_ON"){values[key]=String(days.filter(day=>day.workedMinutes>0).length);continue;}
    const computedKey=key==="OVERTIME_MINUTES"?"CAL_WORKMINUTE_OVERTIME":key;
    const dayKey=key.startsWith("CAL_HOUR_OVERTIME_")?key.replace("CAL_HOUR_","HOUR_"):computedKey;
    const totals=rows.map(row=>{
      if(row.from>=from&&row.to<=to)return row.computed[computedKey];
      const all=row.days.map(day=>day.computed[dayKey]);
      const total=sum(all,computedKey);
      if(row.computed[computedKey]===null||row.computed[computedKey]===undefined||!new PayrollDecimal(total).minus(row.computed[computedKey]).abs().lte("0.00001"))throw new ConflictException(`Không thể phân bổ công thức tháng ${computedKey} qua mốc lương ${from}. Cấu hình tính theo ngày hoặc ca trước khi chốt mẫu.`);
      return Number(sum(row.days.filter(day=>day.date>=from&&day.date<=to).map(day=>day.computed[dayKey]),computedKey));
    });
    values[key]=sum(totals,computedKey);
  }
  return values;
}
