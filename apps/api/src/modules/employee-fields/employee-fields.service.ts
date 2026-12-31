import {attendanceBankOptions} from "./attendance-banks";
import {employeeEmploymentReasonOptions} from "./employee-employment-reason-options";
import {employeeLabelFilterOptions} from "./employee-label-filter-options";
import {employeeCertificateFilterOptions} from "./employee-certificate-filter-options";
import {canReadSalaryFieldFilters,salaryBuiltinFilter} from "./employee-salary-filter-access";
import {normalizePiiNumber} from "../../common/pii/pii-cipher.service";
import {readEmployeeFilterCriteria} from "./employee-filter-criteria";
import {EMPLOYEE_BUILTIN_FILTERS,employeeBuiltinCatalog,employeeBuiltinFixedOptions,employeeBuiltinFilterKey,employeeBuiltinFilterDefinitions,employeeBuiltinOptionValue,employeeBuiltinPiiNumber,type EmployeeBuiltinFilterKey} from "./employee-builtin-filters";
import {loadEmployeeBuiltinValues,employeeBuiltinCatalogValues} from "./employee-builtin-filter-values";
import {BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException} from "@nestjs/common";
import {Prisma,type EmployeeField} from "@prisma/client";
import {randomUUID} from "node:crypto";
import {AuditService} from "../../common/audit/audit.service";
import {DataScopeService} from "../../common/data-scope/data-scope.service";
import {PiiCipherService} from "../../common/pii/pii-cipher.service";
import {PrismaService} from "../../common/prisma/prisma.service";
import type {AuthenticatedUser} from "../auth/auth.types";
import {EmployeeRecordsService,SENSITIVE_VIEW_PERMISSIONS,SENSITIVE_MANAGE_PERMISSIONS} from "../employee-records/employee-records.service";
import type {ResolvedScope} from "../../common/data-scope/data-scope.types";
import {EMPLOYEE_DIRECTORY_KEYS} from "../employees/employee-permissions";
import {canReadEmployeeCustomFields} from "./employee-field-access";
import {employeeFieldReference,employeeFieldStorageShape,normalizeEmployeeField,normalizeEmployeeFieldValue,type EmployeeFieldDefinition} from "./employee-field-values";
import type {EmployeeCustomValuesDto,EmployeeFieldReferenceQueryDto,EmployeeFieldWriteDto} from "./employee-fields.dto";
import {customConditionRef,employeeFieldFilterMetadata,employeeFieldFilterSpecs,employeeFieldFilterValues,matchEmployeeFieldFilter,validEmployeeFieldFilter} from "./employee-field-filters";
import type {TemplateFilterCondition} from "../attendance/attendance-template-filters";

import {autoDepartmentFields,fillAutoDepartmentFields,isAutoDepartmentField} from "./auto-department-fields";
import {definitionKey,employeeCustomValueKey} from "./employee-field-keys";
export {employeeCustomValueKey} from "./employee-field-keys";
export type EmployeeFieldView=EmployeeFieldDefinition&{id:string;active:boolean;version:number;createdAt:string;updatedAt:string};

@Injectable()
export class EmployeeFieldsService {
 constructor(private readonly prisma:PrismaService,private readonly scopes:DataScopeService,private readonly records:EmployeeRecordsService,private readonly pii:PiiCipherService,private readonly audit:AuditService){}

 private administrator(user:AuthenticatedUser){
  if(user.account?.adminRole!=="system_admin")throw new ForbiddenException("Chỉ quản trị hệ thống được cấu hình trường hồ sơ.");
 }
 private async reader(user:AuthenticatedUser){
  if(!await canReadEmployeeCustomFields(this.scopes,user))throw new ForbiddenException("Cần quyền đọc nhân sự và hồ sơ nhạy cảm trên toàn công ty.");
 }
 readCriteria(raw:unknown){return readEmployeeFilterCriteria(raw,this.pii);}
 decode(row:EmployeeField):EmployeeFieldView{
  const definition=normalizeEmployeeField(JSON.parse(this.pii.decrypt(row.definition,definitionKey)));
  return {...definition,id:row.id,active:row.active,version:row.version,createdAt:row.createdAt.toISOString(),updatedAt:row.updatedAt.toISOString()};
 }
 async definitions(){
  return (await this.prisma.employeeField.findMany({orderBy:[{sortOrder:"asc"},{createdAt:"asc"},{id:"asc"}]})).map(row=>this.decode(row));
 }
 async filterMetadata(user:AuthenticatedUser){
  await this.reader(user);
  const catalogKeys=(Object.keys(EMPLOYEE_BUILTIN_FILTERS) as EmployeeBuiltinFilterKey[]).filter(key=>key!=="certificateType"&&key!=="labels"&&key!=="employmentLeaveReason"&&employeeBuiltinCatalog(key)&&!employeeBuiltinFixedOptions(key));
  const catalogs=employeeBuiltinCatalogValues(await loadEmployeeBuiltinValues(this.prisma,this.pii,catalogKeys),catalogKeys);
  const salaryAccess=await canReadSalaryFieldFilters(this.scopes,user);
  const fields=[...employeeBuiltinFilterDefinitions(catalogs,{bankName:attendanceBankOptions(catalogs.bankName??[],name=>employeeBuiltinOptionValue("bankName",name)),certificateType:await employeeCertificateFilterOptions(this.prisma),labels:await employeeLabelFilterOptions(this.prisma),employmentLeaveReason:await employeeEmploymentReasonOptions(this.prisma)}).filter(field=>salaryAccess||!salaryBuiltinFilter(field.id)),...await this.definitions()];
  // Trial exposes the table itself as non-searchable, rather than inventing
  // child-field controls. Child paths remain internal typed query support.
  return fields.map(field=>field.type==="tableplus"?{ref:field.id,label:field.name,kind:"unsupported" as const,type:field.type,multiple:false,active:field.active,options:[],referenceType:null}:employeeFieldFilterMetadata(employeeFieldFilterSpecs([field])[0]));
 }
 async validateFilters(conditions:TemplateFilterCondition[],includeDeletedLabels=false){
  const reasons=conditions.some(condition=>customConditionRef(condition)==="builtin:employmentLeaveReason");
  const labels=conditions.some(condition=>customConditionRef(condition)==="builtin:labels");
  const certificate=conditions.some(condition=>customConditionRef(condition)==="builtin:certificateType");
  const specs=employeeFieldFilterSpecs([...employeeBuiltinFilterDefinitions({},{certificateType:certificate?await employeeCertificateFilterOptions(this.prisma):[],labels:labels?await employeeLabelFilterOptions(this.prisma,includeDeletedLabels):[],employmentLeaveReason:reasons?await employeeEmploymentReasonOptions(this.prisma):[]}),...await this.definitions()]);
  for(const condition of conditions){
   const ref=customConditionRef(condition);
   if(ref&&!validEmployeeFieldFilter(condition,specs.find(spec=>spec.ref===ref)))throw new BadRequestException("Điều kiện trường tùy chỉnh không còn hợp lệ. Kiểm tra cấu hình trường và giá trị lọc.");
  }
  return specs;
 }
 async lockFilters(tx:Prisma.TransactionClient,conditions:TemplateFilterCondition[]){
  const selected=conditions.filter(condition=>customConditionRef(condition));
  if(!selected.length)return;
  const ids=[...new Set(selected.filter(condition=>!employeeBuiltinFilterKey(customConditionRef(condition)!)).map(condition=>customConditionRef(condition)!.split("/")[0]))].sort();
  if(ids.length)await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "EmployeeField" WHERE "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR SHARE`);
  // Revalidate under the definition locks, after any concurrent type update.
  await this.validateFilters(selected);
 }
 // Internal membership only: callers must enforce template visibility; the
 // personal projection supplies exactly its own employee ID. Never send these
 // decrypted values to attendance options or roster preview responses.
 async filterMatches(conditions:TemplateFilterCondition[],candidateIds:string[]|undefined,today:string){
  const selected=conditions.filter(condition=>customConditionRef(condition)),specs=await this.validateFilters(selected,true);
  const fieldIds=[...new Set(selected.filter(condition=>!employeeBuiltinFilterKey(customConditionRef(condition)!)).map(condition=>specs.find(spec=>spec.ref===customConditionRef(condition))!.fieldId))];
  const builtinKeys=[...new Set(selected.flatMap(condition=>{const key=employeeBuiltinFilterKey(customConditionRef(condition)!);return key?[key]:[];}))];
  const [people,rows,builtinValues]=await Promise.all([
   this.prisma.employee.findMany({where:candidateIds?{id:{in:candidateIds}}:{},select:{id:true}}),
   fieldIds.length?this.prisma.employeeCustomFieldValue.findMany({where:{fieldId:{in:fieldIds},...(candidateIds?{employeeId:{in:candidateIds}}:{})}}):[],
   builtinKeys.length?loadEmployeeBuiltinValues(this.prisma,this.pii,builtinKeys,candidateIds,today):null
  ]);
  const stored=new Map(rows.map(row=>[row.employeeId+"/"+row.fieldId,JSON.parse(this.pii.decrypt(row.value,employeeCustomValueKey(row.employeeId,row.fieldId))) as unknown]));
  return new Map(selected.map(condition=>{
   const spec=specs.find(spec=>spec.ref===customConditionRef(condition))!,builtin=employeeBuiltinFilterKey(spec.ref);
   const compared=builtin&&employeeBuiltinPiiNumber(builtin)?{...condition,ids:[condition.ids[0],...condition.ids.slice(1).map(normalizePiiNumber)]}:condition;
   return [JSON.stringify(condition),people.filter(person=>{
    if(builtin){
     const raw=builtinValues?.get(person.id)?.[builtin]??[],values=employeeBuiltinCatalog(builtin)?raw.map(value=>employeeBuiltinOptionValue(builtin,value)):raw;
     return matchEmployeeFieldFilter(compared,spec,values,today);
    }
    const key=person.id+"/"+spec.fieldId,value=stored.has(key)?stored.get(key):spec.root.defaultValue??null;
    return matchEmployeeFieldFilter(condition,spec,employeeFieldFilterValues(spec,value),today);
   }).map(person=>person.id)] as const;
  }));
 }
 async list(user:AuthenticatedUser){
  await this.reader(user);
  const rows=await this.prisma.employeeField.findMany({orderBy:[{sortOrder:"asc"},{createdAt:"asc"},{id:"asc"}]});
  const accounts=await this.prisma.userAccount.findMany({where:{id:{in:[...new Set(rows.flatMap(row=>[row.createdById,row.updatedById]))]}},select:{id:true,displayName:true}});
  const names=new Map(accounts.map(account=>[account.id,account.displayName]));
  return {items:rows.map(row=>({...this.decode(row),creatorName:names.get(row.createdById)??null,updaterName:names.get(row.updatedById)??null})),canManage:user.account?.adminRole==="system_admin",canWriteValues:Boolean(await this.creationScope(user))};
 }

 private async creationScope(user:AuthenticatedUser):Promise<ResolvedScope|null>{
  if(user.account?.adminRole==="system_admin")return {level:"company"};
  if(!user.account?.id||!(await this.scopes.grantsFor(user.account.id,SENSITIVE_MANAGE_PERMISSIONS)).length)return null;
  const scope=await this.scopes.resolve(user,SENSITIVE_MANAGE_PERMISSIONS);
  // A self-only grant cannot authorize sensitive values on a new employee.
  return scope.level==="company"||scope.departmentIds.length?scope:null;
 }
 async prepareCreation(user:AuthenticatedUser,departmentId:string,dto:EmployeeCustomValuesDto,tx?:Prisma.TransactionClient){
  const scope=await this.creationScope(user);
  if(!scope||scope.level!=="company"&&!scope.departmentIds.includes(departmentId))throw new ForbiddenException("Cần quyền sửa hồ sơ nhạy cảm tại phòng ban tạo mới.");
  if(new Set(dto.values.map(value=>value.fieldId)).size!==dto.values.length)throw new BadRequestException("Trường hồ sơ bị lặp.");
  if(tx){
   // Shared catalog lock excludes simultaneous definition insertion; row locks
   // exclude update/archive until the profile and its values commit together.
   await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(35352026)::text`;
   await tx.$queryRaw`SELECT "id" FROM "EmployeeField" ORDER BY "id" FOR SHARE`;
  }
  const fields=(await (tx??this.prisma).employeeField.findMany({where:{active:true},orderBy:{id:"asc"}})).map(row=>this.decode(row)).filter(field=>!isAutoDepartmentField(field));
  if(fields.length!==dto.values.length||dto.values.some(value=>!fields.some(field=>field.id===value.fieldId)))throw new ConflictException("Danh sách trường đã thay đổi. Tải lại form tạo hồ sơ.");
  const prepared=fields.map(definition=>{
   const input=dto.values.find(value=>value.fieldId===definition.id)!;
   if(input.fieldVersion!==definition.version||input.version!==0)throw new ConflictException("Cấu hình trường đã thay đổi. Tải lại form tạo hồ sơ.");
   return {definition,value:normalizeEmployeeFieldValue(definition,input.value)};
  });
  await this.validateReferences(user,prepared);
  return prepared;
 }
 async createValues(tx:Prisma.TransactionClient,user:AuthenticatedUser,employeeId:string,departmentId:string,dto:EmployeeCustomValuesDto){
  const prepared=await this.prepareCreation(user,departmentId,dto,tx);
  for(const {definition,value} of prepared)await tx.employeeCustomFieldValue.create({data:{employeeId,fieldId:definition.id,value:this.pii.encrypt(JSON.stringify(value),employeeCustomValueKey(employeeId,definition.id))}});
  if(prepared.length)await this.writeAudit(tx,user,"employee_custom_fields.create",employeeId,{fieldIds:prepared.map(row=>row.definition.id)});
  return {updated:prepared.length};
 }

 // HR-35 mapped imports hold the employee and field-definition locks in the
 // caller's transaction. Keep profile changes and encrypted values atomic.
 async applyImportedValues(tx:Prisma.TransactionClient,user:AuthenticatedUser,employeeId:string,departmentId:string,dto:EmployeeCustomValuesDto,creating:boolean){
  if(!creating&&!(await this.records.access(user,employeeId)).canManageSensitive)throw new ForbiddenException("Cần quyền sửa hồ sơ nhạy cảm trong phạm vi.");
  const prepared=await this.prepareCreation(user,departmentId,{values:dto.values.map(value=>({...value,version:0}))},tx);
  for(const {definition,value} of prepared){
   const input=dto.values.find(value=>value.fieldId===definition.id)!;
   const encrypted=this.pii.encrypt(JSON.stringify(value),employeeCustomValueKey(employeeId,definition.id));
   if(input.version===0)await tx.employeeCustomFieldValue.create({data:{employeeId,fieldId:definition.id,value:encrypted}});
   else if(!(await tx.employeeCustomFieldValue.updateMany({where:{employeeId,fieldId:definition.id,version:input.version},data:{value:encrypted,version:{increment:1}}})).count)throw new ConflictException("Dữ liệu đã được người khác sửa. Kiểm tra lại file import.");
  }
  if(prepared.length)await this.writeAudit(tx,user,creating?"employee_custom_fields.create":"employee_custom_fields.update",employeeId,{fieldIds:prepared.map(row=>row.definition.id),source:"import"});
 }

 async create(user:AuthenticatedUser,dto:EmployeeFieldWriteDto){
  this.administrator(user);
  const definition=normalizeEmployeeField(dto.definition);await this.validateReferences(user,[{definition,value:definition.defaultValue}]);
  const saved=await this.prisma.$transaction(async tx=>{
   // Serialize definitions to enforce the limit even for simultaneous creates.
   await tx.$queryRaw`SELECT pg_advisory_xact_lock(35352026)::text`;
   if(await tx.employeeField.count()>=200)throw new BadRequestException("Tối đa 200 trường hồ sơ.");
   const row=await tx.employeeField.create({data:{id:randomUUID(),name:definition.name,type:definition.type,sortOrder:definition.sortOrder,definition:this.pii.encrypt(JSON.stringify(definition),definitionKey),active:dto.active,createdById:user.account!.id,updatedById:user.account!.id}});
   await this.writeAudit(tx,user,"employee_field.create",row.id,{name:row.name,type:row.type,active:row.active});
   return this.decode(row);
  });
  if(saved.active&&isAutoDepartmentField(saved))await this.fillEveryone();
  return saved;
 }
 async update(user:AuthenticatedUser,id:string,dto:EmployeeFieldWriteDto){
  this.administrator(user);if(!dto.version)throw new BadRequestException("Thiếu phiên bản cấu hình.");
  const definition=normalizeEmployeeField(dto.definition);await this.validateReferences(user,[{definition,value:definition.defaultValue}]);
  const saved=await this.prisma.$transaction(async tx=>{
   await tx.$queryRaw`SELECT "id" FROM "EmployeeField" WHERE "id"=${id} FOR UPDATE`;
   const before=await tx.employeeField.findUnique({where:{id}});
   if(!before)throw new NotFoundException("Không tìm thấy trường hồ sơ.");
   if(before.version!==dto.version)throw new ConflictException("Cấu hình đã thay đổi. Tải lại trước khi sửa.");
   const old=this.decode(before);
   if(isAutoDepartmentField(definition)&&!isAutoDepartmentField(old)&&await tx.employeeCustomFieldValue.count({where:{fieldId:id}}))throw new ConflictException("Trường đang có dữ liệu nhập tay; hãy tạo trường mới để tự lấy theo phòng ban của nhân sự.");
   if(JSON.stringify(employeeFieldStorageShape(old))!==JSON.stringify(employeeFieldStorageShape(definition))){
    const usedValues=await tx.employeeCustomFieldValue.count({where:{fieldId:id}});
    const templates=await tx.attendanceTemplate.findMany({where:{customFilters:true},select:{criteriaGroups:true}});
    const usedFilter=templates.some(template=>{const criteria=this.readCriteria(template.criteriaGroups);return Array.isArray(criteria)&&criteria.some(group=>{
     if(!group||typeof group!=="object"||Array.isArray(group)||!Array.isArray(group.conditions))return false;
     return group.conditions.some((condition:Prisma.JsonValue)=>{
      if(!condition||typeof condition!=="object"||Array.isArray(condition)||!Array.isArray(condition.ids))return false;
      const ref=condition.field==="customField"?condition.ids[0]:condition.field==="currentDate"&&typeof condition.ids[0]==="string"&&condition.ids[0].startsWith("custom:")?condition.ids[0].slice(7):null;
      return typeof ref==="string"&&(ref===id||ref.startsWith(id+"/"));
     });
    });});
    if(usedValues||usedFilter)throw new ConflictException("Trường đang có dữ liệu hoặc được dùng trong mẫu bảng công; không đổi kiểu, lựa chọn thực hoặc cấu trúc. Có thể sửa nhãn và thứ tự.");
   }
   const row=await tx.employeeField.update({where:{id},data:{name:definition.name,type:definition.type,sortOrder:definition.sortOrder,definition:this.pii.encrypt(JSON.stringify(definition),definitionKey),active:dto.active,version:{increment:1},updatedById:user.account!.id}});
   await this.writeAudit(tx,user,"employee_field.update",id,{name:row.name,type:row.type,active:row.active,version:row.version});return this.decode(row);
  });
  if(saved.active&&isAutoDepartmentField(saved))await this.fillEveryone();
  return saved;
 }
 async autoFieldCount(){return (await autoDepartmentFields(this.prisma,this.pii)).length;}
 fillAutoFields(tx:Prisma.TransactionClient,employeeIds:string[]){return fillAutoDepartmentFields(tx,this.pii,employeeIds);}
 // "Đồng bộ nhân sự": recompute the automatic department fields of every profile.
 async fillEveryone(){
  const ids=(await this.prisma.employee.findMany({select:{id:true},orderBy:{id:"asc"}})).map(row=>row.id);let changed=0;
  for(let start=0;start<ids.length;start+=200){
   const batch=ids.slice(start,start+200);
   changed+=await this.prisma.$transaction(async tx=>{
    // A transfer committed between the read and the write would leave the old department.
    await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Employee" WHERE "id" IN (${Prisma.join(batch)}) ORDER BY "id" FOR UPDATE`);
    return fillAutoDepartmentFields(tx,this.pii,batch);
   },{timeout:60_000});
  }
  return {employees:ids.length,changed};
 }
 async archive(user:AuthenticatedUser,id:string,version:number){
  this.administrator(user);
  return this.prisma.$transaction(async tx=>{
   const changed=await tx.employeeField.updateMany({where:{id,version},data:{active:false,version:{increment:1},updatedById:user.account!.id}});
   if(!changed.count)throw new ConflictException("Trường không tồn tại hoặc đã thay đổi. Tải lại danh sách.");
   await this.writeAudit(tx,user,"employee_field.archive",id,{active:false,version:version+1});return {id,active:false,version:version+1};
  });
 }
 async values(user:AuthenticatedUser,employeeId:string){
  const access=await this.records.access(user,employeeId);
  if(!access.canViewSensitive)throw new NotFoundException("Không tìm thấy hồ sơ nhân sự.");
  const [fields,rows]=await Promise.all([this.definitions(),this.prisma.employeeCustomFieldValue.findMany({where:{employeeId}})]);
  const stored=new Map(rows.map(row=>[row.fieldId,row]));
  const visible=fields.filter(field=>field.active),values=visible.map(field=>{
   const row=stored.get(field.id);return {fieldId:field.id,fieldVersion:field.version,version:row?.version??0,value:row?JSON.parse(this.pii.decrypt(row.value,employeeCustomValueKey(employeeId,field.id))):field.defaultValue??null};
  });
  return {fields:visible,values,referenceLabels:await this.referenceLabels(visible,values),canManage:access.canManageSensitive};
 }
 private async referenceLabels(fields:EmployeeFieldView[],values:{fieldId:string;value:unknown}[]){
  const references=new Map<string,Set<string>>();
  const collect=(field:EmployeeFieldDefinition,value:unknown)=>{
   if(value==null)return;
   if(field.type==="tableplus"){if(Array.isArray(value))for(const row of value)for(const child of field.children)collect(child,(row as Record<string,unknown>)[child.id!]);return;}
   if(!employeeFieldReference(field.type))return;
   const type=field.type==="user"||field.type==="users"?"user":field.type==="department"?"department":field.objectType!;
   const ids=references.get(type)??new Set<string>();for(const id of Array.isArray(value)?value:[value])ids.add(String(id));references.set(type,ids);
  };
  for(const field of fields)collect(field,values.find(row=>row.fieldId===field.id)?.value);
  const labels:Record<string,string>={};
  for(const [type,keys] of references){
   const where={id:{in:[...keys]}};
   // Only IDs already stored on this authorised profile. No caller-supplied ID
   // lookup; only professional labels, never contract terms or file content.
   const rows=type==="user"?(await this.prisma.userAccount.findMany({where,select:{id:true,displayName:true}})).map(row=>({id:row.id,name:row.displayName})):type==="employee"?(await this.prisma.employee.findMany({where,select:{id:true,fullName:true}})).map(row=>({id:row.id,name:row.fullName})):type==="department"?await this.prisma.department.findMany({where,select:{id:true,name:true}}):type==="contract"?(await this.prisma.contract.findMany({where,select:{id:true,code:true}})).map(row=>({id:row.id,name:row.code??"--"})):(await this.prisma.storedFile.findMany({where:{...where,status:"ready",deletedAt:null},select:{id:true,fileName:true}})).map(row=>({id:row.id,name:row.fileName}));
   for(const row of rows)labels[type+":"+row.id]=row.name;
  }
  return labels;
 }
 async saveValues(
  user:AuthenticatedUser, employeeId:string, dto:EmployeeCustomValuesDto,
  edit?:{tx:Prisma.TransactionClient;departmentId:string;nextDepartmentId?:string}
 ){
  if(edit){
   // The directory PATCH can also transfer this employee. Check the original
   // scope while the row is locked, before changing its department.
   const [locked]=await edit.tx.$queryRaw<{departmentId:string}[]>`SELECT "departmentId" FROM "Employee" WHERE "id"=${employeeId} FOR UPDATE`;
   if(!locked||locked.departmentId!==edit.departmentId)throw new ConflictException("Phòng ban đã thay đổi. Tải lại hồ sơ.");
  }
  if(!(await this.records.access(user,employeeId)).canManageSensitive)throw new ForbiddenException("Cần quyền sửa hồ sơ nhạy cảm trong phạm vi.");
  if(edit?.nextDepartmentId!==undefined&&edit.nextDepartmentId!==edit.departmentId){
   const scope=await this.creationScope(user);
   if(!scope||scope.level!=="company"&&!scope.departmentIds.includes(edit.nextDepartmentId))throw new ForbiddenException("Cần quyền sửa hồ sơ nhạy cảm tại phòng ban mới.");
  }
  if(new Set(dto.values.map(value=>value.fieldId)).size!==dto.values.length)throw new BadRequestException("Trường hồ sơ bị lặp.");
  const write=async(tx:Prisma.TransactionClient)=>{
   await tx.$queryRaw`SELECT pg_advisory_xact_lock_shared(35352026)::text`;
   await tx.$queryRaw`SELECT "id" FROM "EmployeeField" ORDER BY "id" FOR SHARE`;
   const fields=(await tx.employeeField.findMany({where:{active:true},orderBy:{id:"asc"}})).map(row=>this.decode(row)).filter(field=>!isAutoDepartmentField(field));
   if(fields.length!==dto.values.length||dto.values.some(value=>!fields.some(field=>field.id===value.fieldId)))throw new ConflictException("Danh sách trường đã thay đổi. Tải lại hồ sơ.");
   const prepared=fields.map(definition=>{
    const input=dto.values.find(value=>value.fieldId===definition.id)!;
    if(input.fieldVersion!==definition.version)throw new ConflictException("Cấu hình trường đã thay đổi. Tải lại hồ sơ.");
    return {definition,input,value:normalizeEmployeeFieldValue(definition,input.value)};
   });
   await this.validateReferences(user,prepared);
   for(const {definition,input,value} of prepared){
    const encrypted=this.pii.encrypt(JSON.stringify(value),employeeCustomValueKey(employeeId,definition.id));
    if(input.version===0)await tx.employeeCustomFieldValue.create({data:{employeeId,fieldId:definition.id,value:encrypted}});
    else if(!(await tx.employeeCustomFieldValue.updateMany({where:{employeeId,fieldId:definition.id,version:input.version},data:{value:encrypted,version:{increment:1}}})).count)throw new ConflictException("Dữ liệu đã được người khác sửa. Tải lại hồ sơ.");
   }
   await this.writeAudit(tx,user,"employee_custom_fields.update",employeeId,{fieldIds:prepared.map(row=>row.definition.id)});
   return {employeeId,updated:prepared.length};
  };
  try{return await (edit?write(edit.tx):this.prisma.$transaction(write));}
  catch(error){if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==="P2002")throw new ConflictException("Dữ liệu đã được người khác sửa. Tải lại hồ sơ.");throw error;}
 }
 async references(user:AuthenticatedUser,query:EmployeeFieldReferenceQueryDto){
  const scope=await this.referenceScope(user),q=query.q?.trim()??"",ids=query.ids?[...new Set(query.ids.split(","))]:[];
  if(ids.length>500)throw new BadRequestException("Tối đa 500 đối tượng liên kết.");
  const selected=ids.length?{id:{in:ids}}:{},take=ids.length||100;
  if(query.type==="department"){
   const departments=scope.company?null:(await this.prisma.employee.findMany({where:scope.where,select:{departmentId:true},distinct:["departmentId"]})).map(row=>row.departmentId);
   return this.prisma.department.findMany({where:{AND:[selected,...(departments?[{id:{in:departments}}]:[]),...(q?[{name:{contains:q,mode:"insensitive" as const}}]:[])]},select:{id:true,name:true},orderBy:{name:"asc"},take});
  }
  if(query.type==="user")return (await this.prisma.userAccount.findMany({where:{...selected,...(scope.company?{}:{employee:{is:scope.where}}),...(q?{displayName:{contains:q,mode:"insensitive"}}:{})},select:{id:true,displayName:true},orderBy:{displayName:"asc"},take})).map(row=>({id:row.id,name:row.displayName}));
  if(query.type==="contract")return (await this.prisma.contract.findMany({where:{...selected,employee:scope.where,...(q?{code:{contains:q,mode:"insensitive"}}:{})},select:{id:true,code:true},orderBy:{id:"asc"},take})).map(row=>({id:row.id,name:row.code??row.id}));
  if(query.type==="file")return (await this.prisma.storedFile.findMany({where:{...selected,uploadedById:user.account!.id,deletedAt:null,status:"ready",...(q?{fileName:{contains:q,mode:"insensitive"}}:{})},select:{id:true,fileName:true},orderBy:{createdAt:"desc"},take})).map(row=>({id:row.id,name:row.fileName}));
  return (await this.prisma.employee.findMany({where:{AND:[selected,scope.where,...(q?[{OR:[{fullName:{contains:q,mode:"insensitive" as const}},{code:{contains:q,mode:"insensitive" as const}}]}]:[])]},select:{id:true,fullName:true,code:true},orderBy:{code:"asc"},take})).map(row=>({id:row.id,name:row.code+" · "+row.fullName}));
 }
 private async referenceScope(user:AuthenticatedUser){
  if(user.account?.adminRole==="system_admin")return {company:true,where:{} as Prisma.EmployeeWhereInput};
  if(!user.account?.id)throw new ForbiddenException("Cần quyền đọc hồ sơ để chọn đối tượng liên kết.");
  const [directory,sensitive]=await Promise.all([this.scopes.grantsFor(user.account.id,EMPLOYEE_DIRECTORY_KEYS),this.scopes.grantsFor(user.account.id,SENSITIVE_VIEW_PERMISSIONS)]);
  if(!directory.length||!sensitive.length)throw new ForbiddenException("Cần quyền đọc nhân sự và hồ sơ nhạy cảm trong phạm vi.");
  const [left,right]=await Promise.all([this.scopes.resolve(user,EMPLOYEE_DIRECTORY_KEYS),this.scopes.resolve(user,SENSITIVE_VIEW_PERMISSIONS)]);
  return {company:left.level==="company"&&right.level==="company",where:{AND:[this.scopes.employeeWhere(left),this.scopes.employeeWhere(right)]} as Prisma.EmployeeWhereInput};
 }
 private async validateReferences(user:AuthenticatedUser,rows:{definition:EmployeeFieldDefinition;value:unknown}[]){
  const references=new Map<string,Set<string>>();
  const collect=(definition:EmployeeFieldDefinition,value:unknown)=>{
   for(const child of definition.children)collect(child,child.defaultValue);
   if(value==null)return;
   if(definition.type==="tableplus"){if(Array.isArray(value))for(const row of value)for(const child of definition.children)collect(child,(row as Record<string,unknown>)[child.id!]);return;}
   if(!employeeFieldReference(definition.type))return;
   const type=definition.type==="users"||definition.type==="user"?"user":definition.type==="department"?"department":definition.objectType!;
   const ids=references.get(type)??new Set<string>();for(const id of Array.isArray(value)?value:[value])ids.add(String(id));references.set(type,ids);
  };
  for(const row of rows)collect(row.definition,row.value);
  if(!references.size)return;
  const [directory,sensitive]=await Promise.all([this.scopes.resolve(user,EMPLOYEE_DIRECTORY_KEYS),this.scopes.resolve(user,SENSITIVE_VIEW_PERMISSIONS)]);
  const employeeWhere:Prisma.EmployeeWhereInput={AND:[this.scopes.employeeWhere(directory),this.scopes.employeeWhere(sensitive)]};
  for(const [type,keys] of references){
   const ids=[...keys],where={id:{in:ids}};
   const allowedDepartments=type==="department"&&!(directory.level==="company"&&sensitive.level==="company")?(await this.prisma.employee.findMany({where:employeeWhere,select:{departmentId:true},distinct:["departmentId"]})).map(row=>row.departmentId):null;
   const count=type==="user"?await this.prisma.userAccount.count({where:{...where,...(directory.level==="company"&&sensitive.level==="company"?{}:{employee:employeeWhere})}}):type==="employee"?await this.prisma.employee.count({where:{AND:[where,employeeWhere]}}):type==="department"?await this.prisma.department.count({where:{AND:[where,...(allowedDepartments?[{id:{in:allowedDepartments}}]:[])]}}):type==="contract"?await this.prisma.contract.count({where:{...where,employee:employeeWhere}}):await this.prisma.storedFile.count({where:{...where,uploadedById:user.account?.id??"",deletedAt:null,status:"ready"}});
   if(count!==ids.length)throw new BadRequestException("Đối tượng liên kết không tồn tại hoặc không được phép sử dụng.");
  }
 }
 // HR-35 import: name lookups use the same directory+sensitive scope as
 // validateReferences, so a tie or a match never reveals out-of-scope records.
 async importReferences(user:AuthenticatedUser,types:Set<string>){
  const out:Record<string,{id:string;keys:string[]}[]>={};
  if(!types.size)return out;
  const [directory,sensitive]=await Promise.all([this.scopes.resolve(user,EMPLOYEE_DIRECTORY_KEYS),this.scopes.resolve(user,SENSITIVE_VIEW_PERMISSIONS)]);
  const company=directory.level==="company"&&sensitive.level==="company";
  const employeeWhere:Prisma.EmployeeWhereInput={AND:[this.scopes.employeeWhere(directory),this.scopes.employeeWhere(sensitive)]};
  const keys=(...values:Array<string|null|undefined>)=>values.filter((value):value is string=>!!value?.trim());
  if(types.has("user"))out.user=(await this.prisma.userAccount.findMany({where:company?{}:{employee:{is:employeeWhere}},select:{id:true,displayName:true,email:true,employee:{select:{code:true}}}})).map(row=>({id:row.id,keys:keys(row.displayName,row.email,row.employee?.code)}));
  if(types.has("employee"))out.employee=(await this.prisma.employee.findMany({where:employeeWhere,select:{id:true,fullName:true,code:true}})).map(row=>({id:row.id,keys:keys(row.fullName,row.code)}));
  if(types.has("department")){
   const allowed=company?null:(await this.prisma.employee.findMany({where:employeeWhere,select:{departmentId:true},distinct:["departmentId"]})).map(row=>row.departmentId);
   out.department=(await this.prisma.department.findMany({where:allowed?{id:{in:allowed}}:{},select:{id:true,name:true,code:true}})).map(row=>({id:row.id,keys:keys(row.name,row.code)}));
  }
  if(types.has("contract"))out.contract=(await this.prisma.contract.findMany({where:{employee:employeeWhere},select:{id:true,code:true}})).map(row=>({id:row.id,keys:keys(row.code)}));
  return out;
 }
 private writeAudit(tx:Prisma.TransactionClient,user:AuthenticatedUser,action:string,entityId:string,afterValue:Prisma.InputJsonObject){
  return tx.auditLog.create({data:{...this.audit.contextFields(),actorId:user.account?.employeeId??undefined,action,entityType:action.startsWith("employee_field.")?"EmployeeField":"Employee",entityId,afterValue}});
 }
}
