import {canReadSalaryFieldFilters} from "../employee-fields/employee-salary-filter-access";
import {canReadEmployeeCustomFields} from "../employee-fields/employee-field-access";
import {Inject,Optional} from "@nestjs/common";
import {EmployeeFieldsService} from "../employee-fields/employee-fields.service";
import {canReadTemplateHrFilters} from "./attendance-template-hr-filters";
import {loadTemplateSubjects} from "./attendance-template-filter-facts";
import {BadRequestException,ConflictException,ForbiddenException,Injectable,OnApplicationBootstrap} from "@nestjs/common";
import {PrismaService} from "../../common/prisma/prisma.service";
import {DataScopeService} from "../../common/data-scope/data-scope.service";
import {ImportExportRegistry} from "../../common/import-export/import-export.registry";
import type {ImportHandler,TransferContext} from "../../common/import-export/import-export.types";
import type {AuthenticatedUser} from "../auth/auth.types";
import {AttendanceWorkdayImportHandler,WORKDAY_IMPORT_PERMISSIONS} from "./attendance-workday-import.handler";
import {AttendanceOvertimeImportHandler} from "./attendance-overtime-import.handler";
import {AttendanceDayFieldsImportHandler} from "./attendance-day-fields-import.handler";
import {AttendancePunchGridImportHandler,AttendancePunchLogImportHandler} from "./attendance-punch-import.handler";
import {attendanceTemplateBounds} from "./attendance-template-rules";
import {attendanceTemplateViewerWhere,visibleAttendanceTemplates} from "./attendance-template-access";
import {ATTENDANCE_READ_PERMISSIONS} from "./automatic-attendance.permissions";

type Target={templateId:string;month:string;version:string;employeeIds:string[]};
type RecordRow={employeeId?:unknown;date?:unknown;days?:{date?:unknown}[]};
export function templateImportDates(value:unknown):string[]{
 const row=value as RecordRow;
 const dates=Array.isArray(row?.days)?row.days.map(day=>day.date):[row?.date];
 if(!dates.length||dates.some(date=>typeof date!=="string"||!/^20\d{2}-\d{2}-\d{2}$/.test(date)))throw new BadRequestException("Dòng import không có ngày công hợp lệ.");
 return dates as string[];
}

// Decorate the existing five types after all handlers register. A job without a
// template keeps its existing format; template jobs retain scope/cycle context
// through validation and worker commit, rather than trusting a browser filter.
@Injectable()
export class AttendanceTemplateImports implements OnApplicationBootstrap{
 @Optional() @Inject(EmployeeFieldsService) private readonly customFields?:EmployeeFieldsService;
 constructor(private readonly prisma:PrismaService,private readonly scopes:DataScopeService,private readonly registry:ImportExportRegistry,
  private readonly workdays:AttendanceWorkdayImportHandler,private readonly overtime:AttendanceOvertimeImportHandler,private readonly fields:AttendanceDayFieldsImportHandler,
  private readonly punches:AttendancePunchGridImportHandler,private readonly logs:AttendancePunchLogImportHandler){}
 onApplicationBootstrap(){
  for(const base of [this.workdays,this.overtime,this.fields,this.punches,this.logs])this.registry.registerImport(this.decorate(base));
 }
 private decorate(base:ImportHandler):ImportHandler{
  return {
   type:base.type,title:base.title,permissionKeys:base.permissionKeys,columns:base.columns,mappingFields:base.mappingFields,
   prepareOptions:async(raw,user,mapping)=>{
    const input=raw as {templateId?:unknown;month?:unknown}|null;
    if(!input?.templateId){if(raw&&!mapping)throw new BadRequestException("Kiểu import này không nhận tùy chọn bổ sung.");return mapping?{...mapping}:null;}
    const target=await this.check(String(input.templateId),String(input.month),user.account!.id);
    return {...mapping,attendanceTemplate:{templateId:target.template.id,month:String(input.month),version:target.template.updatedAt.toISOString(),employeeIds:target.ids}};
   },
   validate:async(rows,context)=>{
    const target=this.target(context);
    if(!target)return base.validate(rows,context);
    const checked=await this.check(target.templateId,target.month,context.accountId,target);
    const result=await base.validate(rows,this.context(context,checked));
    return result.map(row=>{
     if(row.errors?.length||!row.data)return row;
     try{this.assertRow(row.data,checked);return row;}catch(error){return {row:row.row,errors:[{message:error instanceof Error?error.message:"Dòng ngoài phạm vi mẫu."}]};}
    });
   },
   commit:async(rows,context)=>{
    const target=this.target(context);
    if(!target)return base.commit(rows,context);
    const checked=await this.check(target.templateId,target.month,context.accountId,target);
    for(const row of rows)this.assertRow(row.data,checked);
    const result=await base.commit(rows,this.context(context,checked));
    await this.prisma.auditLog.create({data:{actorAccountId:context.accountId,actorId:checked.actor.account?.employeeId??null,action:"attendance_template.import",entityType:"AttendanceTemplate",entityId:target.templateId,afterValue:{month:target.month,type:base.type,rows:rows.length,jobId:context.jobId??null}}});
    return result;
   }
  };
 }
 private target(context:TransferContext):Target|null{
  const value=context.options?.attendanceTemplate as Target|undefined;
  if(!value)return null;
  if(typeof value.templateId!=="string"||typeof value.month!=="string"||typeof value.version!=="string"||!Array.isArray(value.employeeIds)||value.employeeIds.some(id=>typeof id!=="string"))throw new BadRequestException("Ngữ cảnh mẫu của tác vụ import không hợp lệ.");
  return value;
 }
 private async check(id:string,month:string,accountId:string,original?:Target){
  if(!/^[0-9a-f-]{36}$/i.test(id)||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month))throw new BadRequestException("Mẫu hoặc kỳ import không hợp lệ.");
  const account=await this.prisma.userAccount.findUnique({where:{id:accountId},select:{id:true,employee:{select:{id:true}},adminRole:true,accountStatus:true}});
  const grants=await this.scopes.grantsFor(accountId,WORKDAY_IMPORT_PERMISSIONS);
  if(!account||account.accountStatus!=="active"||!grants.length)throw new ForbiddenException("Tài khoản không còn quyền import công.");
  const actor={sub:account.id,roles:[],claims:{},account:{...account,employeeId:account.employee?.id??null,email:"",displayName:"",effectivePermissionKeys:grants.map(grant=>grant.key)}} satisfies AuthenticatedUser;
  const template=await this.prisma.attendanceTemplate.findFirst({where:{AND:[{id,active:true},visibleAttendanceTemplates(actor,await canReadTemplateHrFilters(this.scopes,actor),await canReadEmployeeCustomFields(this.scopes,actor),await canReadSalaryFieldFilters(this.scopes,actor))]}});
  if(!template||account.adminRole!=="system_admin"&&template.createdById!==account.id)throw new ForbiddenException("Không có quyền import vào mẫu bảng công này.");
  if(original&&template.updatedAt.toISOString()!==original.version)throw new ConflictException("Cấu hình mẫu vừa thay đổi. Kiểm tra lại file trước khi import.");
  const {from,to}=attendanceTemplateBounds(month,template);
  if(await this.prisma.attendanceTemplatePeriod.findFirst({where:{templateId:id,month,lockedAt:{not:null}},select:{month:true}}))throw new ConflictException("Bảng công đã chốt, không import được.");
  const [scope,readScope,departments]=await Promise.all([this.scopes.resolve(actor,WORKDAY_IMPORT_PERMISSIONS),this.scopes.resolve(actor,ATTENDANCE_READ_PERMISSIONS),this.prisma.department.findMany({select:{id:true,name:true,parentId:true,permissionStructure:true}})]);
  const viewer=await attendanceTemplateViewerWhere(this.prisma,actor,template,departments);
  const people=await this.prisma.employee.findMany({where:{AND:[await loadTemplateSubjects(this.prisma,template,from,to,undefined,this.customFields),this.scopes.employeeWhere(scope),this.scopes.employeeWhere(readScope),viewer,...(original?[{id:{in:original.employeeIds}}]:[])]},select:{id:true}});
  return {template,actor,from,to,ids:people.map(person=>person.id)};
 }
 private context(context:TransferContext,checked:Awaited<ReturnType<AttendanceTemplateImports["check"]>>):TransferContext{
  return {...context,employeeId:checked.actor.account.employeeId,scope:{level:"self",departmentIds:[],employeeIds:checked.ids},attendanceRange:{from:checked.from,to:checked.to}};
 }
 private assertRow(value:unknown,checked:Awaited<ReturnType<AttendanceTemplateImports["check"]>>){
  const row=value as RecordRow;
  if(typeof row?.employeeId!=="string"||!checked.ids.includes(row.employeeId))throw new ForbiddenException("Nhân sự ngoài đối tượng mẫu hoặc phạm vi được sửa.");
  if(templateImportDates(value).some(date=>date<checked.from||date>checked.to))throw new BadRequestException(`Ngày import phải thuộc chu kỳ ${checked.from} – ${checked.to}.`);
 }
}
