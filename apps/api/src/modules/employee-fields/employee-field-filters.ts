import {isEmployeeBuiltinFilterRef,employeeBuiltinFilterKey,employeeBuiltinFixedOptions} from "./employee-builtin-filters";
import {parsePayrollNumber} from "../payroll/payroll-expression";
import {templateFilterDateRange,templateRelativeDateMatches,validTemplateFilter,type TemplateFilterCondition} from "../attendance/attendance-template-filters";
import {employeeFieldCatalog,employeeFieldMany,employeeFieldReference,type EmployeeFieldDefinition} from "./employee-field-values";
import type {EmployeeFieldView} from "./employee-fields.service";

export type EmployeeFieldFilterKind="text"|"number"|"date"|"time"|"monthyear"|"catalog";
export type EmployeeFieldFilterSpec={ref:string;fieldId:string;childId?:string;label:string;kind:EmployeeFieldFilterKind;definition:EmployeeFieldDefinition;root:EmployeeFieldView;active:boolean};
type Condition={field:string;operator:string;ids:string[]};
const UUID="[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}";
const REF=new RegExp(`^${UUID}(?:/${UUID})?$`,"i");
export const isEmployeeFieldRef=(value:unknown):value is string=>typeof value==="string"&&(REF.test(value)||isEmployeeBuiltinFilterRef(value));
export const customConditionRef=(condition:Condition)=>condition.field==="customField"?condition.ids?.[0]:condition.field==="currentDate"&&condition.ids?.[0]?.startsWith("custom:")?condition.ids[0].slice(7):null;
export function usesEmployeeFieldFilters(groups:unknown):boolean{
 if(groups&&typeof groups==="object"&&!Array.isArray(groups)&&"sealed" in groups)return true;
 return Array.isArray(groups)&&groups.some(group=>Array.isArray(group?.conditions)&&group.conditions.some((condition:Condition)=>condition?.field==="customField"||condition?.field==="currentDate"&&condition.ids?.[0]?.startsWith("custom:")));
}
function kindOf(field:EmployeeFieldDefinition):EmployeeFieldFilterKind{
 if(employeeFieldCatalog(field.type)||employeeFieldReference(field.type))return "catalog";
 if(["integer","real","money","month"].includes(field.type))return "number";
 if(field.type==="date"||field.type==="time"||field.type==="monthyear")return field.type;
 return "text";
}
export function employeeFieldFilterSpecs(fields:EmployeeFieldView[]):EmployeeFieldFilterSpec[]{
 return fields.flatMap<EmployeeFieldFilterSpec>(root=>root.type==="tableplus"?root.children.map(definition=>({ref:root.id+"/"+definition.id!,fieldId:root.id,childId:definition.id!,label:`[${root.name}] ${definition.name}`,kind:kindOf(definition),definition,root,active:root.active})):[{ref:root.id,fieldId:root.id,label:root.name,kind:kindOf(root),definition:root,root,active:root.active}]);
}
export function employeeFieldFilterMetadata(spec:EmployeeFieldFilterSpec){
 const field=spec.definition;
 return {ref:spec.ref,label:spec.label,kind:spec.kind,type:field.type,multiple:employeeFieldMany(field),active:spec.active,options:field.options,placeholder:field.placeholder,builtin:isEmployeeBuiltinFilterRef(spec.ref),referenceType:field.type==="user"||field.type==="users"?"user":field.type==="department"?"department":field.type==="objects"?field.objectType:null};
}
const proxy=(kind:EmployeeFieldFilterKind,operator:string,ids:string[]):TemplateFilterCondition=>({field:kind==="number"?"tenureYears":kind==="date"?"startDate":kind==="catalog"?"department":"code",operator:operator as TemplateFilterCondition["operator"],ids});
const validClock=(value:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const validMonth=(value:string)=>/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(value);

export function validEmployeeFieldFilter(condition:Condition,spec:EmployeeFieldFilterSpec|undefined):boolean{
 if(!spec||customConditionRef(condition)!==spec.ref)return false;
 if(condition.field==="currentDate")return spec.kind==="date"&&condition.ids.length===3&&["gte","lte","gt","lt","eq"].includes(condition.operator)&&["+","-"].includes(condition.ids[1])&&/^\d+$/.test(condition.ids[2])&&Number(condition.ids[2])<=36500;
 const ids=condition.ids.slice(1),operator=condition.operator;
 if(spec.ref==="builtin:legalEntity"&&!["contains","notContains"].includes(operator))return false;
 if(spec.ref==="builtin:positionSalary"&&operator==="notEmpty")return false;
 if(spec.kind==="time"||spec.kind==="monthyear"){
  if(["empty","notEmpty"].includes(operator))return ids.length===0;
  const valid=spec.kind==="time"?validClock:validMonth;
  return ["eq","before","after","between"].includes(operator)&&ids.length===(operator==="between"?2:1)&&ids.every(valid)&&(operator!=="between"||ids[0]<=ids[1]);
 }
 if(operator==="all"&&(spec.kind!=="catalog"||!employeeFieldMany(spec.definition)))return false;
 if(!validTemplateFilter(proxy(spec.kind,operator==="all"?"in":operator,ids)))return false;
 if(spec.kind==="number"&&ids.length){
  try{
   const numbers=ids.map(parsePayrollNumber);
   return operator!=="between"||numbers[0].lte(numbers[1]);
  }catch{return false;}
 }
 const builtin=employeeBuiltinFilterKey(spec.ref);
 if(spec.kind==="catalog"&&(!builtin||builtin==="certificateType"||builtin==="labels"||builtin==="employmentLeaveReason"||employeeBuiltinFixedOptions(builtin))&&!["empty","notEmpty"].includes(operator)&&employeeFieldCatalog(spec.definition.type))return ids.every(id=>spec.definition.options.some(option=>option.value===id));
 return true;
}

// Compare rendered rich-text content, not tag names; literal char/text fields
// retain '<...>' exactly. The write path has already sanitised editor values.
function richText(value:string){
 const entities:Record<string,string>={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "};
 return value.replace(/<[^>]*>/g," ").replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(_,entity:string)=>{
  if(!entity.startsWith("#"))return entities[entity.toLowerCase()]??"";
  const point=entity[1].toLowerCase()==="x"?parseInt(entity.slice(2),16):parseInt(entity.slice(1),10);
  return Number.isSafeInteger(point)&&point>=0&&point<=0x10ffff?String.fromCodePoint(point):"";
 }).replace(/\s+/g," ").trim();
}
export function employeeFieldFilterValues(spec:EmployeeFieldFilterSpec,rootValue:unknown):string[]{
 const values=spec.childId?(Array.isArray(rootValue)?rootValue.flatMap(row=>row&&typeof row==="object"&&!Array.isArray(row)?[(row as Record<string,unknown>)[spec.childId!]]:[]):[]):[rootValue];
 return values.flatMap(value=>Array.isArray(value)?value:[value]).flatMap(value=>typeof value==="string"&&value!==""?[spec.definition.type==="editor"?richText(value):value]:typeof value==="number"&&Number.isFinite(value)?[String(value)]:[]).filter(Boolean);
}
export function matchEmployeeFieldFilter(condition:Condition,spec:EmployeeFieldFilterSpec,values:string[],today:string):boolean{
 if(!validEmployeeFieldFilter(condition,spec))return false;
 const operator=condition.operator,ids=condition.ids.slice(1);
 if(condition.field==="currentDate"){
  // Reuse the calendar implementation after validating the registered date type.
  const relative={...condition,field:"currentDate",ids:["startDate",...condition.ids.slice(1)]} as TemplateFilterCondition;
  return values.some(value=>templateRelativeDateMatches(value,today,relative));
 }
 // A blank on import matches only the empty operator, including when
 // filtering with "different from 0". Explicit zero is handled as numeric.
 if(spec.ref==="builtin:positionSalary"&&values.length===1&&values[0]==="")return operator==="empty";
 // Trial 555, 573 and 575 order an unavailable position amount after
 // negative thresholds and before zero. It equals neither 0 nor an empty
 // criterion. Compare the bounds directly, never invent a salary amount.
 if(spec.ref==="builtin:positionSalary"&&!values.length){
  if(operator==="empty"||operator==="eq")return false;
  if(operator==="neq")return true;
  const negative=parsePayrollNumber(ids[0]).lt(0);
  if(operator==="between")return negative&&parsePayrollNumber(ids[1]).gte(0);
  if(operator==="lt"||operator==="lte")return !negative;
  return (operator==="gt"||operator==="gte")&&negative;
 }
 if(operator==="empty"||operator==="notEmpty")return !values.length===(operator==="empty");
 if(spec.kind==="catalog"&&operator==="all")return ids.every(id=>values.includes(id));
 if(spec.kind==="catalog")return values.some(value=>ids.includes(value))===(operator==="in");
 if(spec.kind==="number"){
  const valid=values.filter(value=>/^-?\d+(?:\.\d+)?$/.test(value));
  if(operator==="neq")return !valid.some(value=>parsePayrollNumber(value).eq(parsePayrollNumber(ids[0])));
  return valid.some(value=>{
   const number=parsePayrollNumber(value),first=parsePayrollNumber(ids[0]),last=ids[1]?parsePayrollNumber(ids[1]):first;
   return operator==="eq"?number.eq(first):operator==="neq"?!number.eq(first):operator==="gt"?number.gt(first):operator==="gte"?number.gte(first):operator==="lt"?number.lt(first):operator==="lte"?number.lte(first):number.gte(first)&&number.lte(last);
  });
 }
 if(spec.kind==="text"){
  // A missing legal entity matches neither predicate in the Trial roster.
  if(spec.ref==="builtin:legalEntity"&&!values.some(value=>value.trim()))return false;
  const term=ids[0].trim().toLocaleLowerCase("vi"),matches=(value:string)=>operator==="eq"||operator==="neq"?value.toLocaleLowerCase("vi")===term:value.toLocaleLowerCase("vi").includes(term);
  return operator==="neq"||operator==="notContains"?!values.some(matches):values.some(matches);
 }
 if(spec.kind==="time"||spec.kind==="monthyear")return values.some(value=>operator==="eq"?value===ids[0]:operator==="before"?value<ids[0]:operator==="after"?value>ids[0]:value>=ids[0]&&value<=ids[1]);
 const {from,to}=templateFilterDateRange(proxy("date",operator,ids),today);
 return values.some(value=>(!from||value>=from)&&(!to||value<=to));
}
