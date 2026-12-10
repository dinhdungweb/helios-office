import type {TemplateCondition,TemplatePerson} from "./attendance-template-types";
import {DATE_OPERATORS} from "./assignment-plan";

export const TEMPLATE_FILTER_FIELDS=[
  {value:"id",label:"ID hồ sơ nhân sự",kind:"text"},{value:"code",label:"Mã NS",kind:"text"},{value:"attendanceCode",label:"Mã chấm công",kind:"text"},{value:"fullName",label:"Họ và tên",kind:"text"},
  {value:"department",label:"Phòng ban",kind:"catalog"},{value:"businessUnit",label:"Khối nghiệp vụ",kind:"catalog"},{value:"departmentType",label:"Loại phòng ban",kind:"catalog"},{value:"position",label:"Vị trí",kind:"catalog"},{value:"jobTitle",label:"Chức vụ",kind:"catalog"},{value:"jobLevel",label:"Cấp bậc",kind:"catalog"},
  {value:"manager",label:"Người quản lý trực tiếp",kind:"catalog"},{value:"status",label:"Trạng thái",kind:"catalog"},{value:"employeeType",label:"Loại lao động",kind:"catalog"},
  {value:"startDate",label:"Ngày vào",kind:"date"},{value:"officialStartDate",label:"Ngày vào chính thức",kind:"date"},{value:"endDate",label:"Ngày nghỉ việc",kind:"date"},{value:"createdAt",label:"Ngày tạo",kind:"date"},{value:"updatedAt",label:"Ngày sửa hồ sơ",kind:"date"},
] as const;
export type TemplateFilterField=typeof TEMPLATE_FILTER_FIELDS[number]["value"];
export const FILTER_STATUS_LABELS:Record<string,string>={active:"Đang làm việc",onboarding:"Đang tiếp nhận",offboarding:"Đang nghỉ việc",resigned:"Đã nghỉ việc"};
export const filterDefinition=(field:string)=>TEMPLATE_FILTER_FIELDS.find(v=>v.value===field);
export const filterOperators=(field:TemplateFilterField)=>filterDefinition(field)?.kind==="date"?DATE_OPERATORS.filter(o=>o.value!=="any"):filterDefinition(field)?.kind==="text"?[{value:"contains",label:"chứa cụm từ"},{value:"notContains",label:"không chứa cụm từ"},{value:"eq",label:"bằng"},{value:"neq",label:"không bằng"}]:[{value:"in",label:"thuộc"},{value:"notIn",label:"không thuộc"}];
export const filterNeedsValue=(op:string)=>["in","notIn","contains","notContains","eq","neq","before","after","between"].includes(op);
export const filterValue=(person:TemplatePerson,field:TemplateFilterField)=>field==="department"||field==="position"||field==="jobTitle"?person[field]?.id??null:field==="id"||field==="code"||field==="fullName"?person[field]:person.filterValues?.[field]??null;
export const filterValueLabel=(person:TemplatePerson,field:TemplateFilterField,value:string)=>field==="department"||field==="position"||field==="jobTitle"?person[field]?.name??value:field==="status"?FILTER_STATUS_LABELS[value]??value:person.filterLabels?.[field]??value;
const iso=(d:Date)=>d.toISOString().slice(0,10);
const add=(day:string,n:number)=>iso(new Date(Date.parse(day)+n*86400000));
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&s>="1900-01-01"&&s<="2199-12-31"&&Number.isFinite(Date.parse(s))&&iso(new Date(s))===s;
export const templateFilterToday=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Ho_Chi_Minh",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
export function matchTemplateFilter(person:TemplatePerson,c:TemplateCondition,today=templateFilterToday()):boolean {
  const kind=filterDefinition(c.field)?.kind,value=filterValue(person,c.field),operator=c.operator;
  if(!kind||!filterOperators(c.field).some(op=>op.value===operator))return false;
  if(kind==="catalog")return c.ids.includes(value??"")===(operator==="in");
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
