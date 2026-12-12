import {isEmployeeBuiltinFilterRef} from "../employee-fields/employee-builtin-filters";
import { Prisma } from "@prisma/client";
import { companyDay } from "../approvals/engine/company-day";
import {TEMPLATE_HR_FILTERS,isTemplateHrField,type TemplateHrField} from "./attendance-template-hr-filters";

const HR_FILTER_KINDS=Object.fromEntries(Object.entries(TEMPLATE_HR_FILTERS).map(([field,value])=>[field,value.kind])) as {[K in TemplateHrField]:typeof TEMPLATE_HR_FILTERS[K]["kind"]};

// Only attendance-relevant, non-secret fields with an actual HR data source.
export const TEMPLATE_FILTER_FIELDS = {
  ...HR_FILTER_KINDS,customField:"custom",currentDate:"relativeDate",
  id:"text",code:"text",attendanceCode:"text",fullName:"text",department:"catalog",managedDepartment:"catalog",businessUnit:"catalog",departmentType:"catalog",position:"catalog",jobTitle:"catalog",jobLevel:"catalog",manager:"catalog",status:"catalog",employeeType:"catalog",startDate:"date",workStartDate:"date",tenureYears:"number",officialStartDate:"date",endDate:"date",createdAt:"date",updatedAt:"date",secondaryDepartment:"catalog",secondaryPosition:"catalog",contractType:"catalog",contractName:"catalog",workMode:"catalog",workplace:"catalog",accountId:"text",accountCreatedAt:"date"
} as const;
export type TemplateFilterField=keyof typeof TEMPLATE_FILTER_FIELDS;
const EMPTY_OPS=["empty","notEmpty"] as const;
const CATALOG_OPS=["in","notIn"] as const;
const TEXT_OPS=["contains","notContains","eq","neq"] as const;
const NUMBER_OPS=["eq","gt","gte","lt","lte","between","neq"] as const;
const DATE_VALUE_OPS=["eq","before","after","between"] as const;
const DATE_RELATIVE_OPS=["past","today","future","previous_week","current_week","next_week","previous_month","current_month","next_month","previous_year","current_year","next_year"] as const;
export const TEMPLATE_FILTER_STATUSES=["active","onboarding","offboarding","resigned","WAITTING","WORKING","LEAVING","LEAVE_UNPAID","LEAVE_ARMY","LEAVE_STUDY","LEAVE_SICK","STOP_WORKING"] as const;
export const TEMPLATE_FILTER_OPERATORS=[...new Set(["all" as const,...CATALOG_OPS,...TEXT_OPS,...NUMBER_OPS,...DATE_VALUE_OPS,...DATE_RELATIVE_OPS,...EMPTY_OPS])];
export type TemplateFilterOperator=typeof TEMPLATE_FILTER_OPERATORS[number];
export type TemplateFilterCondition={field:TemplateFilterField;operator:TemplateFilterOperator;ids:string[]};
const dateIso=(d:Date)=>d.toISOString().slice(0,10);
const dayAdd=(s:string,n:number)=>dateIso(new Date(Date.parse(`${s}T00:00:00Z`)+n*86400000));
const dateValid=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>="1900-01-01"&&s<="2199-12-31"&&Number.isFinite(Date.parse(s))&&dateIso(new Date(s))===s;
export const templateFilterNumberValid=(s:string)=>/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s.trim())&&Number.isFinite(Number(s));
export function templateFilterNumberMatches(raw:string|null|undefined,c:TemplateFilterCondition){
  if(raw==null||!templateFilterNumberValid(raw)||!validTemplateFilter(c)||!(NUMBER_OPS as readonly string[]).includes(c.operator))return false;
  const n=new Prisma.Decimal(raw.trim()),first=new Prisma.Decimal(c.ids[0].trim());
  switch(c.operator){case "eq":return n.eq(first);case "neq":return !n.eq(first);case "gt":return n.gt(first);case "gte":return n.gte(first);case "lt":return n.lt(first);case "lte":return n.lte(first);case "between":return n.gte(first)&&n.lte(new Prisma.Decimal(c.ids[1].trim()));default:return false;}
}
export function validTemplateFilter(raw:unknown):raw is TemplateFilterCondition {
  if(!raw||typeof raw!=="object")return false;
  const c=raw as TemplateFilterCondition;
  if(!Object.hasOwn(TEMPLATE_FILTER_FIELDS,c.field)||!Array.isArray(c.ids)||c.ids.length>500||c.ids.some(v=>typeof v!=="string"||!v.trim()||v.length>200))return false;
  const kind=TEMPLATE_FILTER_FIELDS[c.field];
  const customRef=(value:string)=>isEmployeeBuiltinFilterRef(value)||/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}(?:\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})?$/i.test(value);
  // Syntactic validation only. Registered type/options are checked by the
  // employee-field service before saving or evaluating membership.
  if(kind==="custom")return customRef(c.ids[0]??"")&&([...EMPTY_OPS,...DATE_RELATIVE_OPS].includes(c.operator as typeof DATE_RELATIVE_OPS[number])?c.ids.length===1:TEMPLATE_FILTER_OPERATORS.includes(c.operator)&&c.ids.length>1);
  if(kind==="relativeDate")return ["gte","lte","gt","lt","eq"].includes(c.operator)&&c.ids.length===3&&(Object.hasOwn(TEMPLATE_FILTER_FIELDS,c.ids[0])&&TEMPLATE_FILTER_FIELDS[c.ids[0] as TemplateFilterField]==="date"||c.ids[0].startsWith("custom:")&&customRef(c.ids[0].slice(7)))&&["+","-"].includes(c.ids[1])&&/^\d+$/.test(c.ids[2])&&Number(c.ids[2])<=36500;
  if((EMPTY_OPS as readonly string[]).includes(c.operator))return c.ids.length===0;
  if(kind==="catalog")return (CATALOG_OPS as readonly string[]).includes(c.operator)&&c.ids.length>0&&(c.field!=="status"||c.ids.every(id=>(TEMPLATE_FILTER_STATUSES as readonly string[]).includes(id)))&&(c.field!=="hrDigitalContract"||c.ids.every(id=>id==="0"||id==="1"));
  if(kind==="text")return (TEXT_OPS as readonly string[]).includes(c.operator)&&c.ids.length===1;
  if(kind==="number")return (NUMBER_OPS as readonly string[]).includes(c.operator)&&c.ids.length===(c.operator==="between"?2:1)&&c.ids.every(templateFilterNumberValid)&&(c.operator!=="between"||new Prisma.Decimal(c.ids[0].trim()).lte(new Prisma.Decimal(c.ids[1].trim())));
  if((DATE_RELATIVE_OPS as readonly string[]).includes(c.operator))return c.ids.length===0;
  return (DATE_VALUE_OPS as readonly string[]).includes(c.operator)&&c.ids.length===(c.operator==="between"?2:1)&&c.ids.every(dateValid)&&(c.operator!=="between"||c.ids[0]<=c.ids[1]);
}

export function templateRelativeDateMatches(reference:string|null|undefined,today:string,c:TemplateFilterCondition){
 if(!reference||!dateValid(reference)||!dateValid(today)||!validTemplateFilter(c)||c.field!=="currentDate")return false;
 const target=dayAdd(reference,Number(c.ids[2])*(c.ids[1]==="-"?-1:1));
 switch(c.operator){case "eq":return today===target;case "gt":return today>target;case "gte":return today>=target;case "lt":return today<target;case "lte":return today<=target;default:return false;}
}

// Bounds are inclusive calendar dates. Dynamic selections use the company day, not the browser clock.
export function templateFilterDateRange(condition:TemplateFilterCondition,today=dateIso(companyDay())):{from?:string;to?:string} {
  const [first,last]=condition.ids;const op=condition.operator;
  switch(op){
    case "eq":return {from:first,to:first};case "before":return {to:dayAdd(first,-1)};case "after":return {from:dayAdd(first,1)};case "between":return {from:first,to:last};
    case "past":return {to:dayAdd(today,-1)};case "today":return {from:today,to:today};case "future":return {from:dayAdd(today,1)};
  }
  const [relative,unit]=op.split("_");const offset=relative==="previous"?-1:relative==="next"?1:0;
  if(unit==="week"){const weekday=new Date(today).getUTCDay()||7;const from=dayAdd(today,1-weekday+offset*7);return {from,to:dayAdd(from,6)};}
  if(unit==="month"){const d=new Date(today);d.setUTCMonth(d.getUTCMonth()+offset,1);const from=dateIso(d);d.setUTCMonth(d.getUTCMonth()+1,0);return {from,to:dateIso(d)};}
  const year=Number(today.slice(0,4))+offset;return {from:`${year}-01-01`,to:`${year}-12-31`};
}

export function templateFilterWhere(c:TemplateFilterCondition,period?:{from:string;to:string}):Prisma.EmployeeWhereInput {
  const field=c.field==="workStartDate"?"startDate":c.field,kind=TEMPLATE_FILTER_FIELDS[field];
  // These need effective contract/role/account facts. A caller without that context fails closed.
  if(isTemplateHrField(field)||field==="currentDate"||field==="customField"||["managedDepartment","secondaryDepartment","secondaryPosition","contractType","contractName","workMode","workplace","accountId","accountCreatedAt","tenureYears"].includes(field))return {id:{in:[]}};
  if(c.operator==="empty"||c.operator==="notEmpty"){const empty=templateFilterEmptyWhere(field);return c.operator==="empty"?empty:{NOT:empty};}
  if(kind==="date"){
    const {from,to}=templateFilterDateRange(c);
    // Employment dates are calendar values; audit timestamps use Vietnam's local day.
    const instant=(day:string)=>new Date(`${day}T00:00:00${field==="createdAt"||field==="updatedAt"?"+07:00":"Z"}`);
    return {[field]:{...(from?{gte:instant(from)}:{}),...(to?{lt:instant(dayAdd(to,1))}:{})}};
  }
  if(kind==="text"){
    const negative=c.operator==="notContains"||c.operator==="neq";
    const literal=c.ids[0].trim();
    const match:Prisma.EmployeeWhereInput={[field]:{[c.operator==="contains"||c.operator==="notContains"?"contains":"equals"]:literal.replace(/[\\%_]/g,"\\$&"),mode:"insensitive"}};
    return negative?(field==="attendanceCode"?{OR:[{attendanceCode:null},{NOT:match}]}:{NOT:match}):match;
  }
  const key=field==="department"?"departmentId":field==="position"?"positionId":field==="jobTitle"?"jobTitleId":field==="manager"?"managerId":field;
  const filter={in:c.ids};
  const primary:Prisma.EmployeeWhereInput=field==="businessUnit"||field==="departmentType"?{department:{[field]:filter}}:field==="jobLevel"?{jobTitle:{levelId:filter}}:{[key]:filter};
  const match:Prisma.EmployeeWhereInput=period&&field==="department"?{OR:[primary,{payrollSecondaryAssignments:{some:{departmentId:filter,startsOn:{lte:new Date(period.to)},OR:[{endsOn:null},{endsOn:{gte:new Date(period.from)}}]}}}]}:primary;
  if(c.operator==="in")return match;
  // Null values are also not members of an excluded set, including nested relations.
  const missing:Prisma.EmployeeWhereInput|null=field==="businessUnit"||field==="departmentType"?{department:{[field]:null}}:field==="jobLevel"?{OR:[{jobTitleId:null},{jobTitle:{levelId:null}}]}:["position","jobTitle","manager","employeeType"].includes(field)?{[key]:null}:null;
  return missing?{OR:[missing,{NOT:match}]}:{NOT:match};
}

function templateFilterEmptyWhere(field:TemplateFilterField):Prisma.EmployeeWhereInput{
 const never:Prisma.EmployeeWhereInput={id:{in:[]}};
 if(["department","status","startDate","createdAt","updatedAt"].includes(field))return never;
 if(field==="jobLevel")return {OR:[{jobTitleId:null},{jobTitle:{levelId:null}}]};
 if(field==="businessUnit"||field==="departmentType")return {department:{OR:[{[field]:null},{[field]:""}]}};
 const key=field==="position"?"positionId":field==="jobTitle"?"jobTitleId":field==="manager"?"managerId":field;
 if(field==="officialStartDate"||field==="endDate")return {[key]:null};
 const blank:Prisma.EmployeeWhereInput={[key]:""};
 return ["position","jobTitle","manager","employeeType","attendanceCode"].includes(field)?{OR:[{[key]:null},blank]}:blank;
}
