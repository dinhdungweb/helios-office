import type {TemplateCondition,TemplatePerson} from "./attendance-template-types";
import {DATE_OPERATORS} from "./assignment-plan";
import {TEMPLATE_HR_FILTER_FIELDS,TRIAL_TEMPLATE_FILTER_ORDER} from "./attendance-template-hr-fields";

const definitions=[
  {value:"id",label:"ID Hồ sơ nhân sự",kind:"text"},
  {value:"code",label:"Mã NS",kind:"text"},
  {value:"attendanceCode",label:"Mã chấm công",kind:"text"},
  {value:"fullName",label:"Họ và tên",kind:"text"},
  {value:"department",label:"Phòng ban",kind:"catalog"},
  {value:"businessUnit",label:"Khối nghiệp vụ",kind:"catalog"},
  {value:"secondaryDepartment",label:"Phòng ban kiêm nhiệm",kind:"catalog"},
  {value:"secondaryPosition",label:"Vị trí kiêm nhiệm",kind:"catalog"},
  {value:"managedDepartment",label:"Phòng ban quản lý",kind:"catalog"},
  {value:"position",label:"Vị trí",kind:"catalog"},
  {value:"jobTitle",label:"Chức vụ",kind:"catalog"},
  {value:"startDate",label:"Ngày vào",kind:"date"},
  {value:"workStartDate",label:"Ngày bắt đầu làm việc",kind:"date"},
  {value:"tenureYears",label:"Thâm niên",kind:"number"},
  {value:"officialStartDate",label:"Ngày ký HĐLĐ chính thức",kind:"date"},
  {value:"accountCreatedAt",label:"Ngày tạo TK 1Office",kind:"date"},
  {value:"status",label:"Trạng thái",kind:"catalog"},
  {value:"endDate",label:"Ngày nghỉ việc",kind:"date"},
  {value:"updatedAt",label:"Ngày sửa hồ sơ",kind:"date"},
  {value:"jobLevel",label:"Cấp bậc",kind:"catalog"},
  {value:"workMode",label:"Hình thức làm việc",kind:"catalog"},
  {value:"accountId",label:"ID người dùng",kind:"text"},
  {value:"createdAt",label:"Ngày tạo",kind:"date"},
  {value:"employeeType",label:"Loại lao động",kind:"catalog"},
  {value:"manager",label:"Người quản lý trực tiếp",kind:"catalog"},
  {value:"departmentType",label:"Loại phòng ban",kind:"catalog"},
  {value:"contractType",label:"Loại hợp đồng đang áp dụng",kind:"catalog"},
  {value:"contractName",label:"Tên hợp đồng đang áp dụng",kind:"catalog"},
  {value:"workplace",label:"Nơi làm việc",kind:"catalog"},
  ...TEMPLATE_HR_FILTER_FIELDS,
  {value:"currentDate",label:"Ngày hiện tại",kind:"relativeDate"},
] as const;
export const TEMPLATE_FILTER_FIELDS=[...definitions].sort((a,b)=>{
 const rank=(label:string)=>{const index=TRIAL_TEMPLATE_FILTER_ORDER.indexOf(label);return index<0?TRIAL_TEMPLATE_FILTER_ORDER.length:index;};return rank(a.label)-rank(b.label);
});
export type TemplateFilterField=typeof TEMPLATE_FILTER_FIELDS[number]["value"]|"customField";
export const FILTER_STATUS_LABELS:Record<string,string>={onboarding:"Chờ nhận việc",active:"Đang làm việc",LEAVING:"Nghỉ thai sản",LEAVE_UNPAID:"Nghỉ không lương dài hạn",LEAVE_ARMY:"Nghỉ đi nghĩa vụ quân sự",LEAVE_STUDY:"Nghỉ đi học",LEAVE_SICK:"Nghỉ ốm đau",resigned:"Nghỉ việc"};
export const filterDefinition=(field:string)=>TEMPLATE_FILTER_FIELDS.find(v=>v.value===field);
export const filterOperators=(field:TemplateFilterField)=>filterDefinition(field)?.kind==="relativeDate"?[{value:"gte",label:"lớn hơn hoặc bằng"},{value:"lte",label:"nhỏ hơn hoặc bằng"},{value:"gt",label:"lớn hơn"},{value:"lt",label:"nhỏ hơn"},{value:"eq",label:"bằng"}]:filterDefinition(field)?.kind==="number"?[{value:"eq",label:"bằng"},{value:"gt",label:"lớn hơn"},{value:"gte",label:"lớn hơn hoặc bằng"},{value:"lt",label:"nhỏ hơn"},{value:"lte",label:"nhỏ hơn hoặc bằng"},{value:"between",label:"thuộc khoảng"},{value:"empty",label:"để trống"},{value:"notEmpty",label:"không trống"},{value:"neq",label:"khác"}]:[...(filterDefinition(field)?.kind==="date"?DATE_OPERATORS.filter(o=>o.value!=="any"):filterDefinition(field)?.kind==="text"?[{value:"contains",label:"chứa cụm từ"},{value:"notContains",label:"không chứa cụm từ"},{value:"eq",label:"bằng"},{value:"neq",label:"không bằng"}]:[{value:"in",label:"thuộc"},{value:"notIn",label:"không thuộc"}]),{value:"empty",label:"để trống"},{value:"notEmpty",label:"không trống"}];
export const filterNeedsValue=(op:string)=>["in","notIn","all","contains","notContains","eq","neq","before","after","between","gt","gte","lt","lte"].includes(op);
export const filterNumberValid=(s:string)=>/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s.trim())&&Number.isFinite(Number(s));
// Compare validated plain decimal strings without rounding through Number.
export function compareTemplateFilterNumbers(left:string,right:string):number{
 const parts=(value:string)=>{const raw=value.trim(),negative=raw.startsWith("-"),[integer,fraction=""]=raw.replace(/^-/,"").split("."),whole=integer.replace(/^0+/,"")||"0",decimal=fraction.replace(/0+$/,"");return {negative:negative&&(whole!=="0"||Boolean(decimal)),whole,decimal};};
 const a=parts(left),b=parts(right);if(a.negative!==b.negative)return a.negative?-1:1;
 const scale=Math.max(a.decimal.length,b.decimal.length),af=a.decimal.padEnd(scale,"0"),bf=b.decimal.padEnd(scale,"0");
 const order=a.whole.length!==b.whole.length?(a.whole.length<b.whole.length?-1:1):a.whole!==b.whole?(a.whole<b.whole?-1:1):af===bf?0:af<bf?-1:1;
 return a.negative?-order:order;
}
export function filterNumberMatches(value:string|null,c:TemplateCondition){
 if(value==null||!filterNumberValid(value)||c.ids.length!==(c.operator==="between"?2:1)||!c.ids.every(filterNumberValid))return false;
 const first=compareTemplateFilterNumbers(value,c.ids[0]);
 switch(c.operator){case "eq":return first===0;case "neq":return first!==0;case "gt":return first>0;case "gte":return first>=0;case "lt":return first<0;case "lte":return first<=0;case "between":return compareTemplateFilterNumbers(c.ids[0],c.ids[1])<=0&&first>=0&&compareTemplateFilterNumbers(value,c.ids[1])<=0;default:return false;}
}
export const filterValue=(person:TemplatePerson,field:TemplateFilterField)=>field==="department"?person.filterValues?.managedDepartment??person.department?.id??null:field==="position"||field==="jobTitle"?person[field]?.id??null:field==="id"||field==="code"||field==="fullName"?person[field]:person.filterValues?.[field]??null;
export const filterValueLabel=(person:TemplatePerson,field:TemplateFilterField,value:string)=>{
 if(field==="department"){const labels=person.filterLabels?.managedDepartment;return labels&&typeof labels==="object"?labels[value]??value:person.department?.id===value?person.department.name:value;}
 if(field==="position"||field==="jobTitle")return person[field]?.name??value;
 if(field==="status")return FILTER_STATUS_LABELS[value]??({WORKING:"Đang làm việc",WAITTING:"Chờ nhận việc",STOP_WORKING:"Nghỉ việc",offboarding:"Đang nghỉ việc"} as Record<string,string>)[value]??value;
 const label=person.filterLabels?.[field];return typeof label==="string"?label:label?.[value]??value;
};
const iso=(d:Date)=>d.toISOString().slice(0,10);
const add=(day:string,n:number)=>iso(new Date(Date.parse(day)+n*86400000));
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>="1900-01-01"&&s<="2199-12-31"&&Number.isFinite(Date.parse(s))&&iso(new Date(s))===s;
export const filterRelativeDateValid=(c:TemplateCondition)=>c.ids.length===3&&filterDefinition(c.ids[0])?.kind==="date"&&["+","-"].includes(c.ids[1])&&/^\d+$/.test(c.ids[2])&&Number(c.ids[2])<=36500;
export function filterRelativeDateMatches(person:TemplatePerson,c:TemplateCondition,today:string){
 if(!filterRelativeDateValid(c)||!validDate(today))return false;
 const reference=filterValue(person,c.ids[0] as TemplateFilterField);if(typeof reference!=="string"||!validDate(reference))return false;
 const target=add(reference,Number(c.ids[2])*(c.ids[1]==="-"?-1:1));
 return c.operator==="gte"?today>=target:c.operator==="lte"?today<=target:c.operator==="gt"?today>target:c.operator==="lt"?today<target:c.operator==="eq"?today===target:false;
}
export const templateFilterToday=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export function matchTemplateFilter(person:TemplatePerson,c:TemplateCondition,today=templateFilterToday()):boolean {
  const kind=filterDefinition(c.field)?.kind,raw=filterValue(person,c.field),value=typeof raw==="string"?raw:null,operator=c.operator;
  if(!kind||!filterOperators(c.field).some(op=>op.value===operator))return false;
  if(kind==="relativeDate")return filterRelativeDateMatches(person,c,today);
  if(operator==="empty"||operator==="notEmpty"){const empty=raw==null||raw===""||Array.isArray(raw)&&raw.length===0;return operator==="empty"?empty:!empty;}
  if(kind==="catalog")return (Array.isArray(raw)?raw.some(value=>c.ids.includes(value)):c.ids.includes(value??""))===(operator==="in");
  if(kind==="number")return filterNumberMatches(value,c);
  if(kind==="text"){
    const term=(c.ids[0]??"").trim().toLocaleLowerCase("vi"),text=(value??"").toLocaleLowerCase("vi");
    if(!term)return false;
    return operator==="contains"?text.includes(term):operator==="notContains"?!text.includes(term):operator==="eq"?text===term:text!==term;
  }
  if(!value)return false;
  const [first,last]=c.ids;
  if(filterNeedsValue(operator)&&(!validDate(first)||operator==="between"&&(!validDate(last)||first>last)))return false;
  switch(operator){case "eq":return value===first;case "before":return value<first;case "after":return value>first;case "between":return value>=first&&value<=last;case "past":return value<today;case "today":return value===today;case "future":return value>today;}
  const [relative,unit]=operator.split("_");const offset=relative==="previous"?-1:relative==="next"?1:0;
  let from=today,to=today;
  if(unit==="week"){from=add(today,1-(new Date(today).getUTCDay()||7)+offset*7);to=add(from,6);}
  if(unit==="month"){const d=new Date(today);d.setUTCMonth(d.getUTCMonth()+offset,1);from=iso(d);d.setUTCMonth(d.getUTCMonth()+1,0);to=iso(d);}
  if(unit==="year"){const year=Number(today.slice(0,4))+offset;from=`${year}-01-01`;to=`${year}-12-31`;}
  return value>=from&&value<=to;
}
