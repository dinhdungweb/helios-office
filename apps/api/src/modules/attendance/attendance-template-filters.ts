import type { Prisma } from "@prisma/client";
import { companyDay } from "../approvals/engine/company-day";

// Only attendance-relevant, non-secret fields with an actual HR data source.
export const TEMPLATE_FILTER_FIELDS = {
  id:"text",code:"text",attendanceCode:"text",fullName:"text",department:"catalog",businessUnit:"catalog",departmentType:"catalog",position:"catalog",jobTitle:"catalog",jobLevel:"catalog",manager:"catalog",status:"catalog",employeeType:"catalog",startDate:"date",officialStartDate:"date",endDate:"date",createdAt:"date",updatedAt:"date"
} as const;
export type TemplateFilterField=keyof typeof TEMPLATE_FILTER_FIELDS;
const CATALOG_OPS=["in","notIn"] as const;
const TEXT_OPS=["contains","notContains","eq","neq"] as const;
const DATE_VALUE_OPS=["eq","before","after","between"] as const;
const DATE_RELATIVE_OPS=["past","today","future","previous_week","current_week","next_week","previous_month","current_month","next_month","previous_year","current_year","next_year"] as const;
export const TEMPLATE_FILTER_STATUSES=["active","onboarding","offboarding","resigned"] as const;
export const TEMPLATE_FILTER_OPERATORS=[...new Set([...CATALOG_OPS,...TEXT_OPS,...DATE_VALUE_OPS,...DATE_RELATIVE_OPS])];
export type TemplateFilterOperator=typeof TEMPLATE_FILTER_OPERATORS[number];
export type TemplateFilterCondition={field:TemplateFilterField;operator:TemplateFilterOperator;ids:string[]};
const dateIso=(d:Date)=>d.toISOString().slice(0,10);
const dayAdd=(s:string,n:number)=>dateIso(new Date(Date.parse(`${s}T00:00:00Z`)+n*86400000));
const dateValid=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>="1900-01-01"&&s<="2199-12-31"&&Number.isFinite(Date.parse(s))&&dateIso(new Date(s))===s;
export function validTemplateFilter(raw:unknown):raw is TemplateFilterCondition {
  if(!raw||typeof raw!=="object")return false;
  const c=raw as TemplateFilterCondition;
  if(!Object.hasOwn(TEMPLATE_FILTER_FIELDS,c.field)||!Array.isArray(c.ids)||c.ids.length>500||c.ids.some(v=>typeof v!=="string"||!v.trim()||v.length>200))return false;
  const kind=TEMPLATE_FILTER_FIELDS[c.field];
  if(kind==="catalog")return (CATALOG_OPS as readonly string[]).includes(c.operator)&&c.ids.length>0&&(c.field!=="status"||c.ids.every(id=>(TEMPLATE_FILTER_STATUSES as readonly string[]).includes(id)));
  if(kind==="text")return (TEXT_OPS as readonly string[]).includes(c.operator)&&c.ids.length===1;
  if((DATE_RELATIVE_OPS as readonly string[]).includes(c.operator))return c.ids.length===0;
  return (DATE_VALUE_OPS as readonly string[]).includes(c.operator)&&c.ids.length===(c.operator==="between"?2:1)&&c.ids.every(dateValid)&&(c.operator!=="between"||c.ids[0]<=c.ids[1]);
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
  const field=c.field,kind=TEMPLATE_FILTER_FIELDS[field];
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
