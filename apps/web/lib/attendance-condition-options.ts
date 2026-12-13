import {DATE_OPERATORS} from "./assignment-plan";
import {filterDefinition,filterOperators} from "./attendance-template-filters";
import type {TemplateCondition} from "./attendance-template-types";

const dateSections:Record<string,string>={
  eq:"Ngày cụ thể",past:"So với hôm nay",previous_week:"Tuần",previous_month:"Tháng",previous_year:"Năm"
};
const shortLabels:Record<string,string>={today:"là",past:"trước",between:"thuộc khoảng",todayOffset:"bằng"};
export const dateConditionOptions=DATE_OPERATORS.flatMap(option=>
  option.value==="future"?[option,{value:"todayOffset",label:"bằng hôm nay"}]:[option]
).map(option=>({
  ...option,sectionLabel:dateSections[option.value],
  triggerLabel:option.label.startsWith("trong ")&&option.value!=="between"?"trong":shortLabels[option.value]
}));

export const offsetCaptions:Record<string,string>={
  past:"TRƯỚC NGÀY HIỆN TẠI",future:"SAU NGÀY HIỆN TẠI",todayOffset:"NGÀY HIỆN TẠI ( +/- số ngày )"
};

export const keywordConditionOptions=filterOperators("code").filter(o=>["contains","notContains"].includes(o.value));

export function conditionOptions(field:TemplateCondition["field"],selected:string){
  const all=filterOperators(field);
  const kind=filterDefinition(field)?.kind;
  const choices=kind==="date"?dateConditionOptions:kind==="text"?keywordConditionOptions:all;
  return keepSelectedOperator(choices,selected,all);
}

// Keep older saved operators readable without offering them in a new condition.
export function keepSelectedOperator(choices:{value:string;label:string}[],selected:string,all:{value:string;label:string}[]){
  const old=all.find(o=>o.value===selected);
  return old&&!choices.some(o=>o.value===selected)?[...choices,old]:choices;
}

// Reuse the server's calendar comparison without resolving today on the client.
// Field = today + n is equivalent to today = field - n.
export function normalizedDateOffset(c:TemplateCondition):TemplateCondition{
  if(!Object.hasOwn(offsetCaptions,c.operator))return c;
  const custom=c.field==="customField";
  const raw=c.ids[custom?1:0]??"";
  const reference=custom?"custom:"+c.ids[0]:c.field;
  // "Before n days ago" uses the opposite offset from "after n days from now".
  const before=c.operator==="past";
  const shift=before?"+" : "-";
  const sign=raw.startsWith("-")?(before?"-":"+"):shift;
  const operator=before?"gt":c.operator==="future"?"lt":"eq";
  return {field:"currentDate",operator,ids:[reference,sign,raw===""?"0":raw.replace(/^[+-]/,"")]};
}
