import type {Prisma} from "@prisma/client";
import type {PrismaService} from "../../common/prisma/prisma.service";
import {companyDay} from "../approvals/engine/company-day";
import {localDate} from "./engine/zoned-time";
import {attendanceTemplateSubjectsForPeriod,type TemplateSubjects} from "./attendance-template-rules";
import {templateFilterWhere,validTemplateFilter,templateFilterDateRange,templateFilterNumberMatches,type TemplateFilterCondition} from "./attendance-template-filters";

export const TEMPLATE_FACT_FIELDS=["secondaryDepartment","secondaryPosition","contractType","workMode","workplace","accountId","accountCreatedAt","tenureYears"] as const;
type FactField=typeof TEMPLATE_FACT_FIELDS[number];
export type TemplateFilterFacts={values:Partial<Record<FactField,string|string[]|null>>;labels:Partial<Record<FactField,string|Record<string,string>>>};
const isFact=(field:string):field is FactField=>(TEMPLATE_FACT_FIELDS as readonly string[]).includes(field);

// No salary amounts, account secrets or personal profile JSON are read. Options
// restrict IDs at the DB query; membership returns only an ID predicate which is
// intersected with the report/calculation's existing data scope.
export async function loadTemplateFilterFacts(prisma:PrismaService,ids?:string[],today=companyDay().toISOString().slice(0,10)){
 const at=new Date(today),active={startsOn:{lte:at},OR:[{endsOn:null},{endsOn:{gte:at}}]};
 const people=await prisma.employee.findMany({where:ids?{id:{in:ids}}:{},select:{id:true,startDate:true,
  userAccount:{select:{id:true,createdAt:true}},
  payrollSecondaryAssignments:{where:active,select:{department:{select:{id:true,name:true}}}},
  roleSalaries:{where:{kind:"concurrent",effectiveFrom:{lte:at},OR:[{effectiveTo:null},{effectiveTo:{gte:at}}]},select:{position:{select:{id:true,name:true}}}},
  contracts:{where:{status:"active",startDate:{lte:at},AND:[{OR:[{endDate:null},{endDate:{gte:at}}]},{OR:[{terminatedAt:null},{terminatedAt:{gte:at}}]}]},orderBy:[{startDate:"desc"},{createdAt:"desc"},{id:"asc"}],take:1,select:{type:true,contractTypeId:true,contractType:{select:{name:true}},workMode:true,workplaceId:true,appendices:{where:{effectiveFrom:{lte:at},OR:[{effectiveTo:null},{effectiveTo:{gte:at}}]},orderBy:{effectiveFrom:"asc"},select:{changes:true}}}}
 }});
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
  // Trial exposes fractional years to one decimal, rather than completed anniversaries.
  const tenureYears=person.startDate?String(Math.max(0,Math.round((at.getTime()-person.startDate.getTime())/86400000/365.2425*10)/10)):null;
  const facts:TemplateFilterFacts={values:{tenureYears,secondaryDepartment:departments.map(row=>row.id),secondaryPosition:positions.map(row=>row.id),contractType:contract?.contractTypeId??contract?.type??null,workMode,workplace,accountId:person.userAccount?.id??null,accountCreatedAt:person.userAccount?localDate(person.userAccount.createdAt.getTime(),"Asia/Ho_Chi_Minh"):null},labels:{secondaryDepartment:Object.fromEntries(departments.map(row=>[row.id,row.name])),secondaryPosition:Object.fromEntries(positions.map(row=>[row.id,row.name])),contractType:contract?.contractType?.name??contract?.type??"",workplace:workplace?workplaces.get(workplace)??workplace:""}};
  return [person.id,facts] as const;
 }));
}
export function templateFactMatches(facts:TemplateFilterFacts,condition:TemplateFilterCondition){
 const raw=facts.values[condition.field as FactField],values=Array.isArray(raw)?raw:raw?[raw]:[];
 if(condition.operator==="empty"||condition.operator==="notEmpty")return (values.length===0)===(condition.operator==="empty");
 if(condition.field==="tenureYears")return templateFilterNumberMatches(typeof raw==="string"?raw:null,condition);
 if(condition.field==="accountCreatedAt"){
  const {from,to}=templateFilterDateRange(condition);
  return values.some(value=>(!from||value>=from)&&(!to||value<=to));
 }
 if(condition.field==="accountId"){
  const value=(values[0]??"").toLocaleLowerCase("vi"),term=condition.ids[0]?.trim().toLocaleLowerCase("vi")??"";
  return condition.operator==="eq"?value===term:condition.operator==="neq"?value!==term:condition.operator==="contains"?value.includes(term):!value.includes(term);
 }
 const match=values.some(value=>condition.ids.includes(value));
 return condition.operator==="in"?match:!match;
}
export async function loadTemplateSubjects(prisma:PrismaService,subject:TemplateSubjects&{includeSecondary?:boolean},from:string,to:string):Promise<Prisma.EmployeeWhereInput>{
 const groups=subject.criteriaGroups as {conditions:TemplateFilterCondition[]}[]|undefined;
 if(subject.subjectMode!=="criteria"||!Array.isArray(groups)||!groups.some(group=>Array.isArray(group?.conditions)&&group.conditions.some(condition=>condition&&isFact(condition.field))))return attendanceTemplateSubjectsForPeriod(subject,from,to);
 if(groups.some(group=>!Array.isArray(group?.conditions)||!group.conditions.length||group.conditions.some(condition=>!validTemplateFilter(condition))))return {id:{in:[]}};
 const facts=await loadTemplateFilterFacts(prisma);
 return {OR:groups.map(group=>({AND:group.conditions.map(condition=>isFact(condition.field)?{id:{in:[...facts].filter(([,values])=>templateFactMatches(values,condition)).map(([id])=>id)}}:templateFilterWhere(condition,subject.includeSecondary?{from,to}:undefined))}))};
}
