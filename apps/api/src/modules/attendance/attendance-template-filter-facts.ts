import {loadTemplateManagedDepartments} from "./attendance-template-managed-departments";
import {withTemplateDepartmentDescendants} from "./attendance-template-department-descendants";
import {EMPLOYMENT_FACT_RELATIONS,employmentFilterValues} from "../employees/employee-employment-facts";
import {BadRequestException} from "@nestjs/common";
import type {EmployeeFieldsService} from "../employee-fields/employee-fields.service";
import {customConditionRef,usesEmployeeFieldFilters} from "../employee-fields/employee-field-filters";
import type {Prisma} from "@prisma/client";
import type {PrismaService} from "../../common/prisma/prisma.service";
import {companyDay} from "../approvals/engine/company-day";
import {localDate} from "./engine/zoned-time";
import {attendanceTemplateSubjectsForPeriod,type TemplateSubjects} from "./attendance-template-rules";
import {templateFilterWhere,validTemplateFilter,templateFilterDateRange,templateFilterNumberMatches,templateRelativeDateMatches,TEMPLATE_FILTER_FIELDS,type TemplateFilterCondition,type TemplateFilterField} from "./attendance-template-filters";
import {isTemplateHrField,templateHrFilterValues,usesTemplateHrFilters} from "./attendance-template-hr-filters";
import {completedProfileMonths} from "./attendance-profile-calendar";

export const TEMPLATE_FACT_FIELDS=["status","officialStartDate","managedDepartment","secondaryDepartment","secondaryPosition","contractType","contractName","workMode","workplace","accountId","accountCreatedAt","tenureYears","currentDate"] as const;
export type TemplateFilterFacts={values:Partial<Record<TemplateFilterField,string|string[]|null>>;labels:Partial<Record<TemplateFilterField,string|Record<string,string>>>};
const isFact=(field:string)=>(TEMPLATE_FACT_FIELDS as readonly string[]).includes(field)||isTemplateHrField(field);

// Salary amounts and account secrets are never read. Profile JSON is selected
// only for authorised HR options or already validated internal HR conditions. Options
// restrict IDs at the DB query; membership returns only an ID predicate which is
// intersected with the report/calculation's existing data scope.
export async function loadTemplateFilterFacts(prisma:PrismaService,ids?:string[],today=companyDay().toISOString().slice(0,10),includeHr=false){
 const at=new Date(today),active={startsOn:{lte:at},OR:[{endsOn:null},{endsOn:{gte:at}}]};
 const where=ids?{id:{in:ids}}:{};
 const select={id:true,departmentId:true,status:true,...EMPLOYMENT_FACT_RELATIONS,startDate:true,officialStartDate:true,endDate:true,createdAt:true,updatedAt:true,profileData:includeHr,isDigitalContract:includeHr,
  userAccount:{select:{id:true,createdAt:true}},
  payrollSecondaryAssignments:{where:active,select:{department:{select:{id:true,name:true}}}},
  roleSalaries:{where:{kind:"concurrent",effectiveFrom:{lte:at},OR:[{effectiveTo:null},{effectiveTo:{gte:at}}]},select:{position:{select:{id:true,name:true}}}},
  contracts:{where:{status:"active",startDate:{lte:at},AND:[{OR:[{endDate:null},{endDate:{gte:at}}]},{OR:[{terminatedAt:null},{terminatedAt:{gte:at}}]}]},orderBy:[{startDate:"desc"},{createdAt:"desc"},{id:"asc"}],take:1,select:{type:true,startDate:true,signedDate:true,contractTypeId:true,contractType:{select:{name:true,isProbation:true}},workMode:true,workplaceId:true,appendices:{where:{effectiveFrom:{lte:at},OR:[{effectiveTo:null},{effectiveTo:{gte:at}}]},orderBy:{effectiveFrom:"asc"},select:{changes:true}}}}
 } satisfies Prisma.EmployeeSelect;
 const people=includeHr
  ?await prisma.employee.findMany({where,select:{...select,wageAssignment:{select:{region:{select:{id:true,name:true,amount:true}}}}}})
  :(await prisma.employee.findMany({where,select})).map(person=>({...person,wageAssignment:null}));
 const managedDepartments=await loadTemplateManagedDepartments(prisma,people.map(person=>person.departmentId));
 const current=people.map(person=>{
  const contract=person.contracts?.[0];let workplace=contract?.workplaceId??null,workMode=contract?.workMode??null;
  for(const appendix of contract?.appendices??[]){const value=appendix.changes as {workplaceId?:string|null;workMode?:string|null}|null;if(value&&"workplaceId" in value)workplace=value.workplaceId??null;if(value&&"workMode" in value)workMode=value.workMode??null;}
  return {person,contract,workplace,workMode};
 });
 const workplaceIds=[...new Set(current.flatMap(row=>row.workplace?[row.workplace]:[]))];
 const workplaces=new Map((workplaceIds.length?await prisma.workplace.findMany({where:{id:{in:workplaceIds}},select:{id:true,name:true}}):[]).map(row=>[row.id,row.name]));
 return new Map(current.map(({person,contract,workplace,workMode})=>{
  const departments=[...new Map((person.payrollSecondaryAssignments??[]).map(row=>[row.department.id,row.department])).values()];
  const positions=[...new Map((person.roleSalaries??[]).flatMap(row=>row.position?[[row.position.id,row.position] as const]:[])).values()];
  // Trial counts completed calendar months, then rounds years to one decimal.
  const tenureMonths=person.startDate?completedProfileMonths(person.startDate.toISOString().slice(0,10),today):null;
  const tenureYears=person.startDate?String(Math.round(Math.max(0,tenureMonths??0)/12*10)/10):null;
  const hr=includeHr?templateHrFilterValues(person.profileData,{today,startDate:person.startDate?.toISOString().slice(0,10)??null}):{values:{},labels:{}};
  const region=person.wageAssignment?.region;
  if(includeHr&&region){hr.values.hrMinimumWageRegion=[region.id];hr.values.hrMinimumWageAmount=region.amount.toString();hr.labels.hrMinimumWageRegion={[region.id]:region.name};}
  if(includeHr){hr.values.hrDigitalContract=(person.isDigitalContract??(person.profileData as {isDigitalContract?:unknown}|null)?.isDigitalContract===true)?"1":"0";hr.labels.hrDigitalContract={"0":"Không","1":"Có"};}
  const calendar=(date:Date|null|undefined)=>date?.toISOString().slice(0,10)??null;
  const timestamp=(date:Date|undefined)=>date?localDate(date.getTime(),"Asia/Ho_Chi_Minh"):null;
  // Trial 560: an unsigned official contract still matches its effective date.
  // Preserve an explicit profile date across renewals and exclude probation.
  const officialDate=person.officialStartDate??(contract?.contractType?.isProbation===false
    ?contract.signedDate??contract.startDate:null);
  const facts:TemplateFilterFacts={values:{...hr.values,managedDepartment:managedDepartments.get(person.departmentId)?.ids??[],status:employmentFilterValues({...person,status:person.status??"active"},today),currentDate:today,startDate:calendar(person.startDate),workStartDate:calendar(person.startDate),officialStartDate:calendar(officialDate),endDate:calendar(person.endDate),createdAt:timestamp(person.createdAt),updatedAt:timestamp(person.updatedAt),tenureYears,secondaryDepartment:departments.map(row=>row.id),secondaryPosition:positions.map(row=>row.id),contractType:contract?.contractTypeId??contract?.type??null,contractName:contract?.contractTypeId??contract?.type??null,workMode,workplace,accountId:person.userAccount?.id??null,accountCreatedAt:person.userAccount?localDate(person.userAccount.createdAt.getTime(),"Asia/Ho_Chi_Minh"):null},labels:{...hr.labels,managedDepartment:managedDepartments.get(person.departmentId)?.labels??{},secondaryDepartment:Object.fromEntries(departments.map(row=>[row.id,row.name])),secondaryPosition:Object.fromEntries(positions.map(row=>[row.id,row.name])),contractType:contract?.contractType?.name??contract?.type??"",contractName:contract?.contractType?.name??contract?.type??"",workplace:workplace?workplaces.get(workplace)??workplace:""}};
  return [person.id,facts] as const;
 }));
}
export function templateFactMatches(facts:TemplateFilterFacts,condition:TemplateFilterCondition){
 const raw=facts.values[condition.field],values=Array.isArray(raw)?raw:raw?[raw]:[];
 const kind=TEMPLATE_FILTER_FIELDS[condition.field];
 if(kind==="relativeDate"){
  const reference=facts.values[condition.ids[0] as TemplateFilterField];
  return templateRelativeDateMatches(typeof reference==="string"?reference:null,typeof facts.values.currentDate==="string"?facts.values.currentDate:"",condition);
 }
 if(condition.operator==="empty"||condition.operator==="notEmpty")return (values.length===0)===(condition.operator==="empty");
 if(kind==="number")return templateFilterNumberMatches(typeof raw==="string"?raw:null,condition);
 if(kind==="date"){
  const {from,to}=templateFilterDateRange(condition);
  return values.some(value=>(!from||value>=from)&&(!to||value<=to));
 }
 if(kind==="text"){
  const value=(values[0]??"").toLocaleLowerCase("vi"),term=condition.ids[0]?.trim().toLocaleLowerCase("vi")??"";
  return condition.operator==="eq"?value===term:condition.operator==="neq"?value!==term:condition.operator==="contains"?value.includes(term):!value.includes(term);
 }
 const match=values.some(value=>condition.ids.includes(value));
 return condition.operator==="in"?match:!match;
}
export async function loadTemplateSubjects(prisma:PrismaService,subject:TemplateSubjects&{includeSecondary?:boolean},from:string,to:string,candidateIds?:string[],customFields?:EmployeeFieldsService):Promise<Prisma.EmployeeWhereInput>{
 if(subject.criteriaGroups&&typeof subject.criteriaGroups==="object"&&!Array.isArray(subject.criteriaGroups)){
  if(!customFields)throw new BadRequestException("Chưa có nguồn giải mã điều kiện bảng công.");
  subject={...subject,criteriaGroups:customFields.readCriteria(subject.criteriaGroups)};
 }
 subject=await withTemplateDepartmentDescendants(prisma,subject);
 const groups=subject.criteriaGroups as {conditions:TemplateFilterCondition[]}[]|undefined;
 if(subject.subjectMode!=="criteria"||!Array.isArray(groups)||!groups.some(group=>Array.isArray(group?.conditions)&&group.conditions.some(condition=>condition&&(isFact(condition.field)||customConditionRef(condition)))))return attendanceTemplateSubjectsForPeriod(subject,from,to);
 if(groups.some(group=>!Array.isArray(group?.conditions)||!group.conditions.length||group.conditions.some(condition=>!validTemplateFilter(condition))))return {id:{in:[]}};
 const custom=usesEmployeeFieldFilters(groups);
 if(custom&&!customFields)throw new BadRequestException("Chưa có nguồn trường tùy chỉnh để tính đối tượng bảng công.");
 const customMatches=custom?await customFields!.filterMatches(groups.flatMap(group=>group.conditions),candidateIds,companyDay().toISOString().slice(0,10)):null;
 const facts=groups.some(group=>group.conditions.some(condition=>isFact(condition.field)&&!customConditionRef(condition)))?await loadTemplateFilterFacts(prisma,candidateIds,undefined,usesTemplateHrFilters(groups)):new Map<string,TemplateFilterFacts>();
 return {OR:groups.map(group=>({AND:group.conditions.map(condition=>customConditionRef(condition)?{id:{in:customMatches?.get(JSON.stringify(condition))??[]}}:isFact(condition.field)?{id:{in:[...facts].filter(([,values])=>templateFactMatches(values,condition)).map(([id])=>id)}}:templateFilterWhere(condition,subject.includeSecondary?{from,to}:undefined))}))};
}
